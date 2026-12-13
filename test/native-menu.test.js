import { test } from 'node:test'
import assert from 'node:assert/strict'
import { same, clientApi as api, en } from './helpers/client-bundle.js'

// The bundle runs in its own realm, so its objects are compared by value.
const value = (actual, expected) => same(actual, expected)

// The rows a Host publishes for a chat file, shaped as its context-menu
// registry hands them to another renderer (DSH 0.2.2+).
const hostRows = (provider, actions) => actions.map(([id, label, extra]) => ({ id: `${provider}/${id}`, label, ...extra }))
const FILE_HOST = [
  ...hostRows('open-in-app.file', [['sidebar', 'Open in sidebar'], ['float', 'Open in floating panel'],
    ['reveal', 'Show in folder'], ['open', 'Open in WPS PDF'], ['copyPath', 'Copy file path']]),
  ...hostRows('file-actions.file', [['download', 'Download']]),
  ...hostRows('reference.file', [['addToChat', 'Add to chat']]),
]
const pdf = (extra) => api.buildMenuModel({
  absolutePath: '/repo/report.pdf', displayPath: 'report.pdf', apps: [], appsState: 'failed', t: en, ...extra,
})
const outline = (model) => [...model.sections].map(section => [...section].map(item => item.replaces ? `${item.replaces}←${item.label}` : item.native ? item.label : item.id))

// Taking the right-click used to hide the Host's own menu behind Shift. Its rows
// now stand in for the plugin rows that mean the same thing, so the menu keeps
// one row per meaning and the rest of the Host's rows stay reachable.
test('a Host row takes the place of the plugin row that means the same thing', () => {
  const merged = pdf({ draftAction: 'file', native: FILE_HOST })
  assert.deepEqual(outline(merged), [
    ['Open in sidebar', 'Open in floating panel', 'open←Open in WPS PDF'],
    ['browser', 'addToDraft←Add to chat', 'reveal←Show in folder'],
    ['copyPath←Copy file path', 'copyRelPath', 'copyFileName', 'saveAs←Download'],
  ])
  const [primary, navigate, transfer] = merged.sections
  assert.equal(primary[0].native, 'open-in-app.file/sidebar')
  assert.equal(primary[2].native, 'open-in-app.file/open')
  assert.equal(navigate[2].replaces, 'reveal')
  assert.equal(transfer[0].replaces, 'copyPath')
  assert.equal(transfer[3].replaces, 'saveAs')
})

test('without Host rows the menu is exactly what it was', () => {
  const before = pdf({ draftAction: 'file' })
  assert.deepEqual(outline(pdf({ draftAction: 'file', native: [] })), outline(before))
  assert.deepEqual(outline(pdf({ draftAction: 'file', native: undefined })), outline(before))
  // Every row still names a glyph that exists.
  for (const item of pdf({ native: FILE_HOST }).sections.flat()) assert.equal(typeof api.ICON_PATHS[item.icon], 'string')
})

test('several Host rows for one plugin row keep their Host order and pass the application icon through', () => {
  const both = [
    ...hostRows('file-actions.file', [['download', 'Download'], ['saveAs', 'Save as…']]),
    ...hostRows('open-in-app.file', [['open', 'Open in WPS PDF', { icon: { key: 'open-in-app.application', src: 'data:image/png;base64,AA==' } }]]),
  ]
  const merged = pdf({ native: both })
  assert.deepEqual(outline(merged), [
    ['open←Open in WPS PDF'],
    ['browser', 'reveal'],
    ['copyPath', 'copyRelPath', 'copyFileName', 'saveAs←Download', 'saveAs←Save as…'],
  ])
  assert.equal(merged.sections[0][0].iconData, 'data:image/png;base64,AA==')
  assert.equal(merged.sections[2][3].disabled, false)
})

test('a Host action this plugin does not know still shows instead of vanishing', () => {
  const unknown = [...FILE_HOST, { id: 'future.plugin/erase', label: 'Erase', danger: true }, { id: 'future.plugin/off', label: 'Off', disabled: true }]
  const merged = pdf({ native: unknown })
  const [...last] = merged.sections.at(-1)
  assert.deepEqual(last.map(item => [item.label, item.native]), [['Erase', 'future.plugin/erase'], ['Off', 'future.plugin/off']])
  assert.equal(last[0].danger, true)
  assert.equal(last[1].disabled, true)
  assert.equal(last[0].replaces, undefined)
})

// The plugin omits "add to draft" when the draft cannot take it. A Host row
// that stands for an omitted row follows the same rule: shown when it can run,
// omitted when the Host itself reports it unavailable.
test('a Host row whose counterpart the plugin omitted follows the row it stands for', () => {
  const available = hostRows('reference.file', [['addToChat', 'Add to chat']])
  assert.deepEqual(outline(pdf({ native: available }))[1], ['browser', 'reveal', 'addToDraft←Add to chat'])
  assert.deepEqual(outline(pdf({ native: available.map(row => ({ ...row, disabled: true })) }))[1], ['browser', 'reveal'])
})

test('the compact menu keeps a Host row only where it stands for a compact row', () => {
  const merged = pdf({ draftAction: 'file', menuMode: 'compact', native: [
    ...FILE_HOST, ...hostRows('file-actions.image', [['copyImage', 'Copy image']]),
  ] })
  assert.deepEqual(outline(merged), [
    ['open←Open in WPS PDF'],
    ['addToDraft←Add to chat', 'reveal←Show in folder'],
    ['copyPath←Copy file path', 'saveAs←Download'],
  ])
})

// The Host's "Add to chat" inserts the file. That is what the plugin's "Add file
// reference to draft" does, but not its "Quote excerpt in draft", which inserts
// the cited lines: for a quoted excerpt the Host's row follows the plugin's.
test('"Add to chat" stands in for the file reference row and never for the quoted excerpt row', () => {
  const chat = hostRows('reference.file', [['addToChat', 'Add to chat']])
  assert.deepEqual(outline(pdf({ draftAction: 'file', native: chat }))[1], ['browser', 'addToDraft←Add to chat', 'reveal'])
  assert.deepEqual(outline(pdf({ draftAction: 'quote', native: chat }))[1],
    ['browser', 'addToDraft', 'addToDraft←Add to chat', 'reveal'])
  const [quote, addChat] = pdf({ draftAction: 'quote', native: chat }).sections[1].slice(1)
  assert.equal(quote.label, en.quoteDraft)
  assert.equal(addChat.native, 'reference.file/addToChat')
  // Both are draft actions, so the compact menu keeps both, in that order.
  assert.deepEqual(outline(pdf({ draftAction: 'quote', menuMode: 'compact', native: chat }))[1],
    ['addToDraft', 'addToDraft←Add to chat', 'reveal'])
  // A Host row that cannot run is left out beside the plugin row, as it would be alone.
  assert.deepEqual(outline(pdf({ draftAction: 'quote', native: chat.map(row => ({ ...row, disabled: true })) }))[1],
    ['browser', 'addToDraft', 'reveal'])
})

test('a Host submenu is one level of plain rows; deeper levels are flattened, never dropped', () => {
  const merged = pdf({ native: hostRows('future.plugin', [['tools', 'Tools', { children: [
    { id: 'future.plugin/tools/inspect', label: 'Inspect' },
    { id: 'future.plugin/tools/more', label: 'More', children: [{ id: 'future.plugin/tools/more/audit', label: 'Audit' }] },
  ] }]]) })
  const [tools] = [...merged.sections.at(-1)]
  assert.deepEqual([...tools.children].map(item => item.label), ['Inspect', 'Audit'])
  assert.equal(tools.children[0].native, 'future.plugin/tools/inspect')
  assert.equal(typeof api.ICON_PATHS[tools.children[0].icon], 'string')
})

test('a web link gains the Host sidebar row and keeps one open and one copy row', () => {
  const native = hostRows('open-in-app.url', [['sidebar', 'Open in sidebar'], ['external', 'Open in default browser'], ['copy', 'Copy link address']])
  const merged = api.buildLinkMenuModel({ url: 'https://example.com/docs', text: 'Docs', t: en, native })
  assert.deepEqual(outline(merged), [
    ['Open in sidebar', 'openLink←Open in default browser'],
    ['copyLink←Copy link address', 'copyLinkText', 'copyMarkdown'],
  ])
})

// The Host's file target names a line, which is how its sidebar opens a
// reference at the line the agent cited.
test('the Host menu target names the file, its line, an image, a folder or a link', () => {
  const file = { sessionId: 's1', absolutePath: 'C:\\repo\\src\\app.ts', isDir: false, line: 42, endLine: 42, column: 7 }
  value(api.nativeMenuTarget(file, {}), { kind: 'file', value: { sessionId: 's1', path: 'C:/repo/src/app.ts', line: 42 } })
  value(api.nativeMenuTarget({ ...file, line: undefined }, {}), { kind: 'file', value: { sessionId: 's1', path: 'C:/repo/src/app.ts' } })
  // A line past the end of the file is not a location to open at.
  value(api.nativeMenuTarget({ ...file, line: 0 }, {}), { kind: 'file', value: { sessionId: 's1', path: 'C:/repo/src/app.ts' } })
  value(api.nativeMenuTarget({ ...file, isDir: true, line: undefined }, {}),
    { kind: 'directory', value: { sessionId: 's1', path: 'C:/repo/src/app.ts' } })
  value(api.nativeMenuTarget({ ...file, line: undefined }, { mediaUrl: 'http://h/api/file?path=x' }),
    { kind: 'image', value: { sessionId: 's1', url: 'http://h/api/file?path=x', name: 'app.ts', path: 'C:/repo/src/app.ts' } })
  value(api.nativeMenuTarget({ sessionId: 's1', link: 'https://example.com' }, {}),
    { kind: 'url', value: { sessionId: 's1', url: 'https://example.com' } })
  assert.equal(api.nativeMenuTarget({ ...file, sessionId: undefined }, {}), null)
})

test('Host action ids are read per encoded segment', () => {
  assert.equal(api.nativeActionId('open-in-app.file/open'), 'open')
  assert.equal(api.nativeActionId('open-in-app.file/tools/inspect'), 'inspect')
  assert.equal(api.nativeActionId('my%20plugin/re%2Fveal'), 're/veal')
  assert.equal(api.nativeActionId(''), '')
})

// `copy` is "Copy link" from the link provider and "Copy image" from the image
// provider; the provider decides which row it stands for.
test('an action id two Host providers share is routed by the provider that declares it', () => {
  assert.equal(api.nativeRoute('open-in-app.url/copy').replaces, 'copyLink')
  assert.equal(api.nativeRoute('file-actions.image/copy').icon, 'image')
  assert.equal(api.nativeRoute('any.other/copy').replaces, 'copyLink')
  assert.equal(api.nativeRoute('future.plugin/erase'), null)
  assert.equal(api.nativeRoute(''), null)

  const image = hostRows('file-actions.image', [['copy', 'Copy image'], ['download', 'Download']])
  const merged = api.buildMenuModel({ absolutePath: '/repo/shot.png', displayPath: 'shot.png', apps: [], appsState: 'failed', t: en, native: image })
  assert.deepEqual(outline(merged), [
    ['open'],
    ['browser', 'reveal'],
    ['copyPath', 'copyRelPath', 'copyFileName', 'saveAs←Download', 'Copy image'],
  ])
})

// The Host's row names the default application, and so does the plugin's editor
// shortcut: when both name the same application, one row is enough.
test('the editor row steps aside when the Host row already names that application', () => {
  const code = { id: 'code', name: 'Visual Studio Code' }, wps = { id: 'wps', name: 'WPS PDF', default: true }
  const named = hostRows('open-in-app.file', [['open', 'Open in Visual Studio Code']])
  assert.deepEqual(outline(pdf({ apps: [{ ...code, default: true }], appsState: 'ready', native: named }))[0],
    ['open←Open in Visual Studio Code', 'openWith'])
  // A Host row that cannot run leaves the plugin's row to open the file.
  assert.deepEqual(outline(pdf({ apps: [{ ...code, default: true }], appsState: 'ready', native: named.map(row => ({ ...row, disabled: true })) }))[0],
    ['open←Open in Visual Studio Code', 'editor', 'openWith'])
  // Another default application, or no Host rows: the shortcut stays.
  assert.deepEqual(outline(pdf({ apps: [code, wps], appsState: 'ready', native: named }))[0], ['open←Open in Visual Studio Code', 'editor', 'openWith'])
  assert.deepEqual(outline(pdf({ apps: [{ ...code, default: true }], appsState: 'ready' }))[0], ['open', 'editor', 'openWith'])
})

function hostContext({ desktop, session, menus } = {}) {
  const services = { 'remote.desktopFiles': desktop, contextMenus: menus }
  // The Session Remote always exists; only its native file methods come and go.
  return { remote: { session: session || {}, workspaceFiles: {} }, sessions: {}, get: name => services[name] }
}

// DSH 0.2.3-alpha.3 moved open, reveal and application lookup from the Session
// Remote to `desktopFiles` and deleted the old methods. A bridge that only
// knew `session` showed no "Open with" row on those Hosts and failed every open.
test('native file operations follow the Host generation that provides them', async () => {
  const calls = []
  const record = name => async (...args) => {
    calls.push([name, ...args])
    return { ok: true, value: /applications$/i.test(name) ? [{ id: 'wps', name: 'WPS PDF' }] : { opened: true } }
  }
  const session = { openWorkspacePath: record('session.openWorkspacePath'), workspacePathApplications: record('session.workspacePathApplications') }
  const desktopFiles = { open: record('desktopFiles.open'), applications: record('desktopFiles.applications') }

  const current = api.createBridge(hostContext({ desktop: desktopFiles, session }))
  assert.equal(await current.open('/repo/report.pdf'), true)
  assert.equal(await current.open('/repo/report.pdf', 'wps'), true)
  assert.equal(await current.reveal('/repo/report.pdf'), true)
  value(await current.applications('/repo/report.pdf'), { state: 'ready', apps: [{ id: 'wps', name: 'WPS PDF' }] })
  assert.deepEqual(calls.slice(0, 3).map(call => JSON.parse(JSON.stringify(call))), [
    ['desktopFiles.open', { path: '/repo/report.pdf' }],
    ['desktopFiles.open', { path: '/repo/report.pdf', application: 'wps' }],
    ['desktopFiles.open', { path: '/repo/report.pdf', action: 'reveal' }],
  ])
  // The slow association query carries a signal, so a timeout aborts it Host-side too.
  assert.deepEqual(JSON.parse(JSON.stringify(calls[3].slice(0, 2))), ['desktopFiles.applications', { path: '/repo/report.pdf' }])
  assert.ok(calls[3][2] instanceof AbortSignal)

  calls.length = 0
  const earlier = api.createBridge(hostContext({ session }))
  await earlier.open('/repo/report.pdf')
  await earlier.open('/repo/report.pdf', 'wps')
  await earlier.reveal('/repo/report.pdf')
  value(await earlier.applications('/repo/report.pdf'), { state: 'ready', apps: [{ id: 'wps', name: 'WPS PDF' }] })
  assert.deepEqual(calls.map(call => JSON.parse(JSON.stringify(call))), [
    ['session.openWorkspacePath', { path: '/repo/report.pdf' }],
    ['session.openWorkspacePath', { path: '/repo/report.pdf', application: 'wps' }],
    ['session.openWorkspacePath', { path: '/repo/report.pdf', action: 'reveal' }],
    ['session.workspacePathApplications', { path: '/repo/report.pdf' }],
  ])

  // A Host with neither carrier keeps its menu and reports the failure.
  const neither = api.createBridge(hostContext({ session: {} }))
  assert.equal(await neither.open('/repo/report.pdf'), false)
  assert.equal(await neither.reveal('/repo/report.pdf'), false)
  value(await neither.applications('/repo/report.pdf'), { state: 'failed', apps: [] })
  // Each operation follows the carrier that declares it: a partial namespace
  // serves what it has and falls back for the rest.
  calls.length = 0
  const partial = api.createBridge(hostContext({ session, desktop: { open: record('desktopFiles.open') } }))
  await partial.open('/repo/report.pdf')
  value(await partial.applications('/repo/report.pdf'), { state: 'ready', apps: [{ id: 'wps', name: 'WPS PDF' }] })
  assert.deepEqual(calls.map(call => call[0]), ['desktopFiles.open', 'session.workspacePathApplications'])
  // A failed Host answer is a failed lookup, never an empty list that gets cached as one.
  const failing = api.createBridge(hostContext({ desktop: {
    open: async () => ({ ok: false, error: { code: 'gateway/internal' } }),
    applications: async () => ({ ok: false, error: { code: 'gateway/internal' } }),
  } }))
  assert.equal(await failing.open('/repo/report.pdf'), false)
  value(await failing.applications('/repo/report.pdf'), { state: 'failed', apps: [] })
})

test('the optional Host services are read without being declared and never throw', async () => {
  const thrower = { get: () => { throw new Error('cannot get property without inject') } }
  assert.equal(api.createBridge(thrower).contextMenus(), null)
  assert.equal(await api.createBridge(thrower).open('/repo/a.txt'), false)
  // No `ctx.get` at all (the unit Host, or a loader without the accessor).
  const bare = api.createBridge({ remote: {}, sessions: {} })
  assert.equal(bare.contextMenus(), null)
  value(await bare.applications('/repo/a.txt'), { state: 'failed', apps: [] })

  const menus = { resolve: () => {} }
  assert.equal(api.createBridge(hostContext({ menus })).contextMenus(), menus)
  assert.equal(api.createBridge(hostContext({ menus: {} })).contextMenus(), null)
  assert.equal(api.createBridge(hostContext({ desktop: { canOpen: () => {} } })).contextMenus(), null)
  value(await api.createBridge(hostContext({ desktop: { canOpen: () => {} } })).applications('/repo/a.txt'), { state: 'failed', apps: [] })
})

// The menu shows the Host's rows in its first paint when they are ready in time,
// and never waits longer than this for them.
test('waiting for the Host rows ends whether the Host answers, fails or stays silent', async () => {
  assert.equal(typeof api.HOST_MENU_FIRST_PAINT_MS, 'number')
  await api.settleWithin(null, 5000)
  await api.settleWithin(Promise.resolve(), 5000)
  await api.settleWithin(Promise.reject(new Error('host provider failed')), 5000)
  await api.settleWithin(new Promise(() => {}), 20)
})
