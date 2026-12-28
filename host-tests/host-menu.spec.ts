import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { expect, it } from 'vitest'
import { expect as browserExpect } from '@playwright/test'
import { HOST_MENU, menuFixture } from './fixtures/menu.ts'
import {
  contextMenuActions, hasUnifiedMenu, menuTimeoutIsGetter, remoteMethods,
  remoteServiceSeparator, workspaceFilesLocationMode,
} from './fixtures/host-contract.ts'

// This suite used to fake `remote.session` by hand, so it kept passing after the
// Host moved open, reveal and the application lookup to `desktopFiles` and
// deleted the old methods. The checks below read what the pinned Host really
// declares, so a moved or renamed interface fails here before it reaches users.
const project = process.env.DFA_PROJECT!
const bundle = fs.readFileSync(path.join(project, 'lib/client.js'), 'utf8')
const unified = hasUnifiedMenu()
const timeoutGetter = menuTimeoutIsGetter()
const declaredMenu = contextMenuActions()
const locationMode = workspaceFilesLocationMode()
const separator = remoteServiceSeparator()

function loadInternals() {
  let captured: any = null
  vm.runInNewContext(bundle, { window: { __ModuleLoader__: { load: (definition: any) => { captured = definition } } },
    URL, TextEncoder, TextDecoder, Uint8Array, ArrayBuffer, Blob, AbortController, AbortSignal, console,
    setTimeout, clearTimeout })
  return captured.factory().__internals
}

it('the pinned Host declares one carrier for native file operations, and it is the one the plugin calls', async () => {
  const remotes = remoteMethods()
  const modern = ['open', 'applications'].every(method => remotes.desktopFiles?.includes(method))
  const earlier = ['openWorkspacePath', 'workspacePathApplications'].every(method => remotes.session?.includes(method))
  expect(modern || earlier, 'the Host moved its native file operations again: update createBridge and this suite').toBe(true)

  // Verify the bridge's real runtime behavior against the exact carrier, service
  // key separator and workspaceFiles parameter shape the pinned Host declares.
  const { createBridge } = loadInternals()
  const seen: Array<{ carrier: string; arg: unknown }> = []
  const desktopKey = `remote${separator}desktopFiles`
  const desktopFiles = modern ? {
    open: async (request: unknown) => { seen.push({ carrier: `${desktopKey}.open`, arg: request }); return { ok: true, value: { opened: true } } },
    applications: async (request: unknown) => { seen.push({ carrier: `${desktopKey}.applications`, arg: request }); return { ok: true, value: [] } },
  } : undefined
  const session = earlier ? {
    openWorkspacePath: async (request: unknown) => { seen.push({ carrier: 'session.openWorkspacePath', arg: request }); return { ok: true, value: { opened: true } } },
    workspacePathApplications: async (request: unknown) => { seen.push({ carrier: 'session.workspacePathApplications', arg: request }); return { ok: true, value: [] } },
  } : {}
  const typert = locationMode ? {
    remotes: {
      get: (endpoint: string) => endpoint === 'workspaceFiles/stat'
        ? { parameters: [{ name: 'workspaceFileScope' }, { name: 'location', codec: { jsonSchema: { type: 'object' } } }] }
        : undefined,
    },
  } : undefined
  const bridge = createBridge({
    get: (name: string) => name === desktopKey ? desktopFiles : name === 'typert' ? typert : undefined,
    sessions: { list: { getSnapshot: () => ({ byId: { s1: { id: 's1', cwd: '/workspace' } } }) } },
    remote: {
      session,
      workspaceFiles: {
        stat: async (_id: string, target: unknown) => {
          seen.push({ carrier: 'workspaceFiles.stat', arg: target })
          return { ok: true, value: { absolutePath: '/workspace/a.txt', version: 'v1', bytes: 1 } }
        },
      },
    },
  })

  expect(await bridge.open('/workspace/a.txt')).toBe(true)
  expect((await bridge.applications('/workspace/a.txt')).state).toBe('ready')
  expect((await bridge.probe('s1', '/workspace/a.txt')).absolutePath).toBe('/workspace/a.txt')

  const expectedOpen = modern ? `${desktopKey}.open` : 'session.openWorkspacePath'
  const expectedApps = modern ? `${desktopKey}.applications` : 'session.workspacePathApplications'
  expect(seen).toEqual([
    { carrier: expectedOpen, arg: { path: '/workspace/a.txt' } },
    { carrier: expectedApps, arg: { path: '/workspace/a.txt' } },
    { carrier: 'workspaceFiles.stat', arg: locationMode ? { path: '/workspace/a.txt' } : '/workspace/a.txt' },
  ])
})

it.skipIf(!unified)('every Host menu action for files, images, folders and links is one the plugin knows how to place', () => {
  // What the plugin routes, read from its own table rather than restated here.
  const routes: Record<string, unknown> = loadInternals().NATIVE_ROUTES
  let families = 0
  for (const [provider, { target, actions }] of Object.entries(declaredMenu)) {
    if (!['file', 'image', 'directory', 'url'].includes(target)) continue
    families += 1
    // The browser suite models each Host contribution by id; a renamed action must be noticed here.
    const modeled = HOST_MENU.find(contribution => contribution.id === provider)
    expect(modeled, `${provider} is new: model it in the fixture and place its rows`).toBeDefined()
    expect([...modeled!.actions.map(([id]) => id)].sort(), `${provider} actions drifted from the fixture`).toEqual([...actions].sort())
    for (const action of actions) {
      expect(routes[`${provider}/${action}`] ?? routes[action], `${provider}/${action} has no place in the menu`).toBeTruthy()
    }
  }
  expect(families).toBeGreaterThan(0)
})

const rows = (page: any) => page.evaluate(() => [...document.querySelectorAll('.dfa-menu:not(.dfa-sub) [data-dfa-item]')]
  .map((row: Element) => [row.getAttribute('data-dfa-item'), row.textContent.trim(), row.getAttribute('aria-disabled')]))
const ids = async (page: any) => (await rows(page)).map(([id]) => id)
const calls = (page: any, name: string) => page.evaluate((key: string) => (window as any).calls[key] ?? [], name)
const targetFor = async (page: any, provider: string) => (await calls(page, 'hostTargets')).filter((entry: any) => entry.id === provider).at(-1)
// How many Host providers answer for a file on this Host.
const fileProviders = HOST_MENU.filter(contribution => contribution.target === 'file' && declaredMenu[contribution.id]).map(contribution => contribution.id)
const file = 'open-in-app.file/'
const nativeFile = 'file-actions.file/'
// "Add to chat" is a Host row only from 0.2.3-alpha.4 on.
const ADD_TO_CHAT = declaredMenu['reference.file'] ? ['native:reference.file/addToChat'] : []

it.skipIf(!unified)('Host rows replace the plugin duplicates, and picking one runs the Host action for the same file', async () => {
  const fixture = await menuFixture({ native: true })
  const { page, errors } = fixture
  try {
    await page.locator('#note').click({ button: 'right' })
    await browserExpect(page.locator(`[data-dfa-item="native:${file}sidebar"]`)).toBeVisible()
    expect(await rows(page)).toEqual([
      [`native:${file}sidebar`, 'Open in sidebar', 'false'],
      [`native:${file}float`, 'Open in floating panel', 'false'],
      // The Host names the application that will open the file; the plugin row only said "Open file".
      [`native:${file}open`, 'Open in WPS PDF', 'false'],
      ['editor', 'Open in Visual Studio Code', 'false'],
      ['openWith', 'Open with', 'false'],
      [`native:${file}reveal`, 'Show in folder', 'false'],
      ...ADD_TO_CHAT.map(id => [id, 'Add to chat', 'false']),
      [`native:${file}copyPath`, 'Copy file path', 'false'],
      ['copyRelPath', 'Copy relative path', 'false'],
      ['copyFileName', 'Copy file name', 'false'],
      ['copyContents', 'Copy file contents', 'false'],
      [`native:${nativeFile}download`, 'Download', 'false'],
      [`native:${nativeFile}saveAs`, 'Save as…', 'false'],
      [`native:${nativeFile}copyImage`, 'Copy image', 'false'],
    ])
    expect(await page.locator(`[data-dfa-item="native:${file}open"] img`).getAttribute('src')).toBe('data:image/png;base64,AA==')
    // One row per meaning: none of the plugin rows the Host replaced is still in the menu.
    expect(await page.locator('[data-dfa-item="open"], [data-dfa-item="reveal"], [data-dfa-item="copyPath"], [data-dfa-item="saveAs"]').count()).toBe(0)

    // A Host row runs through the Host registry, with the verified file as its target.
    await page.locator(`[data-dfa-item="native:${file}open"]`).click()
    await browserExpect(page.locator('[data-dfa-menu]')).toHaveCount(0)
    expect(await calls(page, 'hostActions')).toEqual(['open-in-app.file/open'])
    expect(await targetFor(page, 'open-in-app.file')).toEqual({
      id: 'open-in-app.file', kind: 'file', value: { sessionId: 'active', path: '/workspace/note.txt' },
    })
    // Each provider that serves files was asked, and none was asked twice.
    expect((await calls(page, 'hostTargets')).map((entry: any) => entry.id)).toEqual(fileProviders)
    expect(await calls(page, 'opens')).toEqual([])
    expect(await page.evaluate(() => (window as any).hostNotices)).toEqual([{ text: 'host: open', success: true }])

    // The plugin's own rows still run their own actions beside the Host's, by keyboard too.
    await page.locator('#note').click({ button: 'right' })
    await browserExpect(page.locator(`[data-dfa-item="native:${file}sidebar"]`)).toBeVisible()
    for (let step = 0; step < 4; step += 1) await page.keyboard.press('ArrowDown')
    await browserExpect(page.locator('[data-dfa-item="editor"]')).toHaveAttribute('data-focus', 'true')
    await page.keyboard.press('Enter')
    await browserExpect.poll(() => calls(page, 'opens')).toEqual([{ path: '/workspace/note.txt', application: 'code' }])
    expect(await calls(page, 'hostActions')).toEqual(['open-in-app.file/open'])
    expect(errors).toEqual([])
  } finally { await fixture.dispose() }
})

it.skipIf(!unified)('a reference with a line hands the line to the Host, so its sidebar can open at that line', async () => {
  const fixture = await menuFixture({ native: true })
  const { page } = fixture
  try {
    await page.locator('#reference').evaluate(el => { el.textContent = 'note.txt#L2-L3' })
    await page.locator('#reference').click({ button: 'right' })
    await browserExpect(page.locator(`[data-dfa-item="native:${file}sidebar"]`)).toBeVisible()
    expect(await ids(page)).toEqual([
      `native:${file}sidebar`, `native:${file}float`, `native:${file}open`, 'editor', 'openWith',
      'referencePreview', `native:${file}reveal`, ...ADD_TO_CHAT, `native:${file}copyPath`,
      'copyRelPath', 'copyFileName', 'copyReference', 'copyLines', 'copyContents',
      `native:${nativeFile}download`, `native:${nativeFile}saveAs`, `native:${nativeFile}copyImage`,
    ])
    await page.locator(`[data-dfa-item="native:${file}sidebar"]`).click()
    expect(await targetFor(page, 'open-in-app.file')).toEqual({
      id: 'open-in-app.file', kind: 'file', value: { sessionId: 'active', path: '/workspace/note.txt', line: 2 },
    })
  } finally { await fixture.dispose() }
})

it.skipIf(!unified)('a chat image resolves the Host image target with its own address', async () => {
  const fixture = await menuFixture({ native: true })
  const { page } = fixture
  try {
    await page.locator('#media-image').click({ button: 'right' })
    await browserExpect(page.locator('[data-dfa-item="native:file-actions.image/copy"]')).toHaveCount(1)
    expect(await ids(page)).toEqual([
      'open', 'editor', 'openWith', 'browser', 'native:open-in-app.image/reveal', 'copyPath', 'copyFileName',
      'native:file-actions.image/download', 'native:file-actions.image/saveAs', 'native:file-actions.image/copy',
    ])
    const address = await page.locator('#media-img').evaluate((image: HTMLImageElement) => image.src)
    await page.locator('[data-dfa-item="native:file-actions.image/copy"]').click()
    expect(await calls(page, 'hostActions')).toEqual(['file-actions.image/copy'])
    expect(await targetFor(page, 'file-actions.image')).toEqual({
      id: 'file-actions.image', kind: 'image',
      value: { sessionId: 'active', url: address, name: 'media-report.png', path: 'C:/workspace/media-report.png' },
    })
  } finally { await fixture.dispose() }
})

it.skipIf(!unified)('a folder and a web link resolve their own Host target', async () => {
  const fixture = await menuFixture({ native: true, state: { exists: ['/workspace/note.txt'], dirs: { '/workspace/sub': [] } } })
  const { page } = fixture
  try {
    await page.locator('#sub').click({ button: 'right' })
    await browserExpect(page.locator('[data-dfa-item="native:open-in-app.directory/reveal"]')).toHaveText('Show in folder')
    expect(await rows(page)).toEqual([
      ['open', 'Open folder', 'false'],
      ['native:open-in-app.directory/reveal', 'Show in folder', 'false'],
      ['native:open-in-app.directory/copyPath', 'Copy directory path', 'false'],
      ['copyRelPath', 'Copy relative path', 'false'],
    ])
    await page.locator('[data-dfa-item="native:open-in-app.directory/reveal"]').click()
    expect(await calls(page, 'hostActions')).toEqual(['open-in-app.directory/reveal'])
    expect(await targetFor(page, 'open-in-app.directory')).toEqual({
      id: 'open-in-app.directory', kind: 'directory', value: { sessionId: 'active', path: '/workspace/sub' },
    })

    await page.locator('#link').click({ button: 'right' })
    await browserExpect(page.locator('[data-dfa-item="native:open-in-app.url/sidebar"]')).toBeVisible()
    expect(await rows(page)).toEqual([
      ['native:open-in-app.url/sidebar', 'Open in sidebar', 'false'],
      ['native:open-in-app.url/external', 'Open in default browser', 'false'],
      ['native:open-in-app.url/copy', 'Copy link', 'false'],
      ['copyLinkText', 'Copy link text', 'false'],
      ['copyMarkdown', 'Copy as Markdown', 'false'],
    ])
    await page.locator('[data-dfa-item="native:open-in-app.url/sidebar"]').click()
    expect(await calls(page, 'hostActions')).toEqual(['open-in-app.directory/reveal', 'open-in-app.url/sidebar'])
    expect(await targetFor(page, 'open-in-app.url')).toEqual({
      id: 'open-in-app.url', kind: 'url', value: { sessionId: 'active', url: 'https://example.com/docs' },
    })
  } finally { await fixture.dispose() }
})

it.skipIf(!unified)('the compact menu keeps Host rows only where they stand for a compact row', async () => {
  const fixture = await menuFixture({ native: true,
    storage: { 'dsh-file-actions.settings.v1': JSON.stringify({ menuMode: 'compact' }) } })
  const { page } = fixture
  try {
    await page.locator('#note').click({ button: 'right' })
    await browserExpect(page.locator(`[data-dfa-item="native:${nativeFile}download"]`)).toBeVisible()
    expect(await rows(page)).toEqual([
      [`native:${file}open`, 'Open in WPS PDF', 'false'], ['openWith', 'Open with', 'false'],
      [`native:${file}reveal`, 'Show in folder', 'false'],
      ...ADD_TO_CHAT.map(id => [id, 'Add to chat', 'false']),
      [`native:${file}copyPath`, 'Copy file path', 'false'], ['copyContents', 'Copy file contents', 'false'],
      [`native:${nativeFile}download`, 'Download', 'false'], [`native:${nativeFile}saveAs`, 'Save as…', 'false'],
    ])
  } finally { await fixture.dispose() }
})

it.skipIf(!unified)('a Host lookup that is late or fails never costs the plugin its own rows', async () => {
  const fixture = await menuFixture({ native: true, state: { delayHostMenu: true } })
  const { page, errors } = fixture
  try {
    // While the Host is still resolving, the menu is already usable on its own rows.
    await page.locator('#note').click({ button: 'right' })
    await browserExpect(page.locator('[data-dfa-item="reveal"]')).toHaveText('Reveal in File Explorer')
    await expect.poll(() => page.evaluate(() => typeof (window as any).releaseHostMenu)).toBe('function')
    await page.evaluate(() => { (window as any).state.hostMenuFailed = true; (window as any).releaseHostMenu() })
    await browserExpect(page.locator('[data-dfa-item="openWith"]')).toHaveAttribute('aria-disabled', 'false')
    await browserExpect.poll(() => page.evaluate(() => (window as any).hostNotices.length)).toBe(fileProviders.length)
    expect(await ids(page)).toEqual(['open', 'editor', 'openWith', 'reveal', 'copyPath', 'copyRelPath', 'copyFileName', 'copyContents', 'saveAs'])
    // The Host reports its own failure; the plugin adds none and opens nothing.
    expect(await page.evaluate(() => (window as any).toastLog)).toEqual([])
    expect(await calls(page, 'hostActions')).toEqual([])
    await page.keyboard.press('Escape')

    // A failed lookup is not carried into the next opening.
    await page.evaluate(() => { (window as any).state.hostMenuFailed = false; (window as any).state.delayHostMenu = false })
    await page.locator('#note').click({ button: 'right' })
    await browserExpect(page.locator(`[data-dfa-item="native:${file}sidebar"]`)).toBeVisible()
    expect(errors).toEqual([])
  } finally { await fixture.dispose() }
})

it.skipIf(!unified)('closing the menu abandons a Host lookup that is still running', async () => {
  const fixture = await menuFixture({ native: true, state: { delayHostMenu: true } })
  const { page } = fixture
  try {
    await page.locator('#note').click({ button: 'right' })
    await expect.poll(() => page.evaluate(() => typeof (window as any).releaseHostMenu)).toBe('function')
    await page.keyboard.press('Escape')
    // The registry aborts the occurrence, and its signal reaches the provider.
    await browserExpect.poll(() => page.evaluate(() => (window as any).calls.hostAborted)).toBe(fileProviders.length)
    await page.evaluate(() => { (window as any).state.delayHostMenu = false; (window as any).releaseHostMenu() })
    await page.waitForTimeout(300)
    expect(await page.locator('[data-dfa-menu]').count()).toBe(0)
    // Nothing the closed menu asked for may surface in the next one.
    await page.locator('#note').click({ button: 'right' })
    await browserExpect(page.locator(`[data-dfa-item="native:${file}sidebar"]`)).toBeVisible()
    expect(await page.locator(`[data-dfa-item="native:${file}sidebar"]`).count()).toBe(1)
  } finally { await fixture.dispose() }
})

it.skipIf(!unified || !timeoutGetter)('a Host lookup the Host itself gives up on leaves only the plugin rows', async () => {
  const fixture = await menuFixture({ native: true, state: { delayHostMenu: true, menuTimeoutMs: 200 } })
  const { page, errors } = fixture
  try {
    await page.locator('#note').click({ button: 'right' })
    await browserExpect(page.locator('[data-dfa-item="reveal"]')).toHaveText('Reveal in File Explorer')
    // The registry times each provider out and reports it once per provider.
    await browserExpect.poll(() => page.evaluate(() => (window as any).hostNotices.length)).toBe(fileProviders.length)
    expect(await page.evaluate(() => (window as any).hostNotices.every((notice: any) => notice.failure === true))).toBe(true)
    await browserExpect(page.locator('[data-dfa-item="openWith"]')).toHaveAttribute('aria-disabled', 'false')
    const nativeIds = async () => (await ids(page)).filter(id => id?.startsWith('native:'))
    expect(await nativeIds()).toEqual([])
    expect(await page.evaluate(() => (window as any).toastLog)).toEqual([])
    // An answer that arrives after the Host gave up is dropped by the Host, not shown by the plugin.
    await page.evaluate(() => { (window as any).releaseHostMenu() })
    await page.waitForTimeout(250)
    expect(await nativeIds()).toEqual([])
    expect(errors).toEqual([])
  } finally { await fixture.dispose() }
})

it.skipIf(!unified)('a Host row the plugin cannot place still shows, a disabled one cannot run, and a Host submenu is a plain list', async () => {
  const fixture = await menuFixture({ native: [
    { id: 'future.plugin', target: 'file', order: 900, actions: [
      ['erase', 'Erase from disk', { danger: true }], ['off', 'Off'],
      ['tools', 'Tools', { children: [['inspect', 'Inspect'], ['more', 'More', { children: [['audit', 'Audit']] }]] }],
    ] },
  ] })
  const { page } = fixture
  try {
    await page.locator('#note').click({ button: 'right' })
    await browserExpect(page.locator('[data-dfa-item="native:future.plugin/erase"]')).toBeVisible()
    expect((await rows(page)).slice(-3)).toEqual([
      ['native:future.plugin/erase', 'Erase from disk', 'false'],
      ['native:future.plugin/off', 'Off', 'false'],
      ['native:future.plugin/tools', 'Tools', 'false'],
    ])
    expect(await page.locator('[data-dfa-item="native:future.plugin/erase"]').getAttribute('data-danger')).toBe('true')
    // The plugin's own rows are untouched by rows it does not know.
    expect((await ids(page)).slice(0, 9)).toEqual(['open', 'editor', 'openWith', 'reveal', 'copyPath', 'copyRelPath', 'copyFileName', 'copyContents', 'saveAs'])

    await page.locator('[data-dfa-item="native:future.plugin/tools"]').hover()
    await browserExpect(page.locator('[data-dfa-menu="submenu"] [data-dfa-item="native:future.plugin/tools/inspect"]')).toBeVisible()
    // Not an application picker: no "Open with" header, no pin hint, no star.
    expect(await page.locator('.dfa-subhead, .dfa-pin').count()).toBe(0)
    expect(await page.locator('[data-dfa-menu="submenu"] .dfa-foot').count()).toBe(0)
    // A deeper level is flattened into the same list rather than lost.
    await page.locator('[data-dfa-menu="submenu"] [data-dfa-item="native:future.plugin/tools/more/audit"]').click()
    expect(await calls(page, 'hostActions')).toEqual(['future.plugin/tools/more/audit'])

    // The Host decides when a row can run; the plugin only obeys.
    await page.evaluate(() => { (window as any).state.hostMenuDisabled = true })
    await page.locator('#note').click({ button: 'right' })
    await browserExpect(page.locator('[data-dfa-item="native:future.plugin/erase"]')).toHaveAttribute('aria-disabled', 'true')
    // Clicked anyway, the way a user can click a greyed-out row.
    await page.locator('[data-dfa-item="native:future.plugin/erase"]').click({ force: true })
    await page.keyboard.press('Enter')
    expect(await calls(page, 'hostActions')).toEqual(['future.plugin/tools/more/audit'])
    expect(await page.locator('[data-dfa-menu]').count()).toBe(1)
  } finally { await fixture.dispose() }
})

it.skipIf(!unified || !ADD_TO_CHAT.length)('a Host row for an action the plugin left out follows the plugin rule: shown when it can run, omitted when it cannot', async () => {
  const fixture = await menuFixture({ native: true })
  const { page } = fixture
  try {
    // A file that belongs to another Session has no draft to add to, so the plugin shows no draft row.
    await page.locator('#preview [data-textpreview-path]').click({ button: 'right' })
    await browserExpect(page.locator('[data-dfa-item="native:reference.file/addToChat"]')).toHaveText('Add to chat')
    expect(await ids(page)).toEqual([
      `native:${file}sidebar`, `native:${file}float`, `native:${file}open`, 'editor', 'openWith', `native:${file}reveal`,
      ...ADD_TO_CHAT, `native:${file}copyPath`, 'copyRelPath', 'copyFileName', 'copyContents',
      `native:${nativeFile}download`, `native:${nativeFile}saveAs`, `native:${nativeFile}copyImage`,
    ])
    await page.keyboard.press('Escape')
    await page.evaluate(() => { (window as any).state.hostMenuDisabled = true })
    await page.locator('#preview [data-textpreview-path]').click({ button: 'right' })
    await browserExpect(page.locator(`[data-dfa-item="native:${file}open"]`)).toHaveAttribute('aria-disabled', 'true')
    // Unavailable, and the plugin's own rule for an action without a draft is to leave it out.
    await browserExpect(page.locator('[data-dfa-item="native:reference.file/addToChat"]')).toHaveCount(0)
  } finally { await fixture.dispose() }
})

it.skipIf(!unified || !ADD_TO_CHAT.length)('a quoted excerpt and the Host\'s Add to chat are different actions, so a reference with lines keeps both rows', async () => {
  const fixture = await menuFixture({ native: true, state: { draft: true } })
  const { page, errors } = fixture
  try {
    // The Host's row inserts the file; the plugin's inserts the cited lines. One cannot stand in for the other.
    await page.locator('#reference').evaluate(el => { el.textContent = 'note.txt#L2-L3' })
    await page.locator('#reference').click({ button: 'right' })
    await browserExpect(page.locator(`[data-dfa-item="native:${file}sidebar"]`)).toBeVisible()
    expect((await rows(page)).filter(([id]) => id === 'addToDraft' || id === 'native:reference.file/addToChat')).toEqual([
      ['addToDraft', 'Quote excerpt in draft', 'false'], ['native:reference.file/addToChat', 'Add to chat', 'false'],
    ])
    expect((await ids(page)).slice(3, 9)).toEqual(['editor', 'openWith', 'referencePreview', 'addToDraft',
      'native:reference.file/addToChat', `native:${file}reveal`])
    await page.locator('[data-dfa-item="addToDraft"]').click()
    await expect.poll(() => page.evaluate(() => (window as any).calls.quotes)).toMatchObject([
      { text: ['/workspace/note.txt#L2-L3', '', '```', 'beta\r\ngamma', '```'].join('\n'),
        summary: { title: 'note.txt', body: 'beta\r\ngamma' } },
    ])
    expect(await calls(page, 'hostActions')).toEqual([])

    // A file without a line range has only the file action, which the Host's row stands for.
    await page.locator('#note').click({ button: 'right' })
    await browserExpect(page.locator(`[data-dfa-item="native:reference.file/addToChat"]`)).toHaveText('Add to chat')
    expect(await page.locator('[data-dfa-item="addToDraft"]').count()).toBe(0)
    await page.locator('[data-dfa-item="native:reference.file/addToChat"]').click()
    expect(await calls(page, 'hostActions')).toEqual(['reference.file/addToChat'])
    expect(await page.evaluate(() => (window as any).calls.quotes.length)).toBe(1)
    expect(errors).toEqual([])
  } finally { await fixture.dispose() }
})

it.skipIf(!unified)('the plugin does not name an application twice when the Host row already names it', async () => {
  const fixture = await menuFixture({ native: true, apps: [{ id: 'code', name: 'Visual Studio Code', default: true }] })
  const { page } = fixture
  try {
    // The Host's row opens the default application, and that is also the editor the plugin would name.
    await page.locator('#note').click({ button: 'right' })
    await browserExpect(page.locator(`[data-dfa-item="native:${file}sidebar"]`)).toBeVisible()
    expect((await rows(page)).slice(0, 4)).toEqual([
      [`native:${file}sidebar`, 'Open in sidebar', 'false'],
      [`native:${file}float`, 'Open in floating panel', 'false'],
      [`native:${file}open`, 'Open in WPS PDF', 'false'],
      ['openWith', 'Open with', 'false'],
    ])
    // A Host row that cannot run leaves the plugin's own row to open the file.
    await page.keyboard.press('Escape')
    await page.evaluate(() => { (window as any).state.hostMenuDisabled = true })
    await page.locator('#note').click({ button: 'right' })
    await browserExpect(page.locator('[data-dfa-item="editor"]')).toHaveText('Open in Visual Studio Code')
    expect((await ids(page)).slice(0, 4)).toEqual([`native:${file}sidebar`, `native:${file}float`, `native:${file}open`, 'editor'])
  } finally { await fixture.dispose() }
})

it.skipIf(!unified || !locationMode)('a remote execution host keeps its hostId and hides local desktop rows', async () => {
  const fixture = await menuFixture({
    native: true,
    state: { workingDirectoryHost: { id: 'exec-1', cwd: '/remote/repo' } },
  })
  const { page, errors } = fixture
  try {
    await page.locator('#note').click({ button: 'right' })
    await browserExpect(page.locator(`[data-dfa-item="native:${file}sidebar"]`)).toBeVisible()
    expect(await calls(page, 'requests')).toContainEqual({
      id: 'active', hostId: 'exec-1', path: '/remote/repo/note.txt',
    })
    expect(await targetFor(page, 'open-in-app.file')).toEqual({
      id: 'open-in-app.file', kind: 'file',
      value: { sessionId: 'active', path: '/remote/repo/note.txt', hostId: 'exec-1' },
    })
    // A remote path never gets local desktop rows, while the Host's rows still merge.
    expect(await page.locator('[data-dfa-item="open"], [data-dfa-item="editor"], [data-dfa-item="openWith"], [data-dfa-item="reveal"]').count()).toBe(0)
    expect(await page.locator(`[data-dfa-item="native:${file}open"]`).count()).toBe(1)
    expect(await calls(page, 'apps')).toBe(0)
    expect(errors).toEqual([])
  } finally { await fixture.dispose() }
})
