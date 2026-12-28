import { test } from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { loadBundle, same, bundleSource, clientApi as api, zh, en } from './helpers/client-bundle.js'

const locationDescriptor = {
  parameters: [
    { name: 'workspaceFileScope' },
    { name: 'location', codec: { jsonSchema: { type: 'object' } } },
  ],
}

function typertService(descriptor = locationDescriptor) {
  return {
    remotes: {
      get(endpoint) {
        return endpoint === 'workspaceFiles/stat' ? descriptor : undefined
      },
    },
  }
}

function modernContext(files, snapshot = { byId: { s: { id: 's', cwd: '/repo' } } }) {
  return {
    remote: { workspaceFiles: files },
    sessions: { list: { getSnapshot: () => snapshot } },
    get: name => name === 'typert' ? typertService() : undefined,
  }
}

function recordFiles(overrides = {}) {
  const calls = []
  const files = {
    async stat(sessionId, target, signal) {
      calls.push(['stat', sessionId, target, signal])
      return overrides.stat ? overrides.stat(sessionId, target) : { ok: true, value: { absolutePath: '/repo/a.txt', bytes: 3, version: 'v1' } }
    },
    async list(sessionId, target, signal) {
      calls.push(['list', sessionId, target, signal])
      return overrides.list ? overrides.list(sessionId, target) : { ok: true, value: { path: '', entries: [], truncated: false } }
    },
    async readBytes(sessionId, target, options, signal) {
      calls.push(['readBytes', sessionId, target, options, signal])
      return overrides.readBytes ? overrides.readBytes(sessionId, target, options) : {
        ok: true, value: { data: new Uint8Array([1, 2, 3]), eof: true, offset: 0, absolutePath: '/repo/a.txt', version: 'v1', bytes: 3 },
      }
    },
  }
  return { calls, files }
}

test('WorkspaceLocation mode is detected from the Typert descriptor, never from wrapper arity', async () => {
  const { calls, files } = recordFiles()
  const modern = api.createBridge(modernContext(files))
  assert.equal(modern.usesWorkspaceLocation(), true)
  await modern.probe('s', 'a.txt', undefined, { hostId: 'exec-1', cwd: '/repo' })
  same(calls[0].slice(0, 3), ['stat', 's', { hostId: 'exec-1', path: '/repo/a.txt' }])
  assert.ok(calls[0][3] instanceof AbortSignal)

  // A codec that declares an object is enough even when the parameter name differs.
  const byCodec = api.createBridge({
    remote: { workspaceFiles: files },
    sessions: { list: { getSnapshot: () => ({ byId: {} }) } },
    get: name => name === 'typert' ? typertService({ parameters: [{ name: 'scope' }, { name: 'loc', codec: { jsonSchema: { type: 'object' } } }] }) : undefined,
  })
  assert.equal(byCodec.usesWorkspaceLocation(), true)

  calls.length = 0
  const legacy = api.createBridge({ remote: { workspaceFiles: files }, sessions: { list: { getSnapshot: () => ({ byId: {} }) } } })
  assert.equal(legacy.usesWorkspaceLocation(), false)
  await legacy.probe('s', 'a.txt')
  assert.equal(calls[0][2], 'a.txt')
})

test('0.4.0 resolves relative paths against the target Session cwd and fails closed when it is unknown', async () => {
  const { calls, files } = recordFiles({
    stat: async (_sessionId, target) => target?.path === '/repo'
      ? { ok: false, error: { code: 'workspace-file/not-regular-file' } }
      : { ok: true, value: { absolutePath: '/repo/a.txt', bytes: 3, version: 'v1' } },
  })
  const bridge = api.createBridge(modernContext(files))
  await bridge.probe('s', '.', undefined, { cwd: '/repo' })
  same(calls[0][2], { path: '/repo' })
  same(calls[1][2], { path: '/repo' })

  calls.length = 0
  await bridge.probe('s', './sub', undefined, { cwd: '/repo' })
  same(calls[0][2], { path: '/repo/sub' })

  calls.length = 0
  await bridge.readBytes('s', 'a.txt', { hostId: 'exec-1', cwd: '/repo', range: { offset: 0, length: 4 } }, undefined)
  same(calls[0][2], { hostId: 'exec-1', path: '/repo/a.txt' })
  same(calls[0][3], { range: { offset: 0, length: 4 } })

  calls.length = 0
  await bridge.probe('s', 'a.txt', undefined, { cwd: 'C:\\repo' })
  same(calls[0][2], { path: 'C:\\repo\\a.txt' })

  calls.length = 0
  await bridge.probe('s', 'a.txt', undefined, { cwd: '\\\\server\\share\\repo' })
  same(calls[0][2], { path: '\\\\server\\share\\repo\\a.txt' })

  // No cwd is borrowed from another Session: a relative path fails cleanly.
  calls.length = 0
  const snapshot = { byId: { active: { id: 'active', cwd: '/active', retainedBy: { mainView: 1 } } } }
  const isolated = api.createBridge(modernContext(files, snapshot))
  same(await isolated.probe('gone', 'a.txt'), { error: 'probeFailed' })
  assert.equal(await isolated.list('gone', 'a.txt'), null)
  assert.equal(await isolated.readBytes('gone', 'a.txt'), null)
  assert.equal(calls.length, 0)
  // An absolute path needs no cwd and still carries the hostId.
  await isolated.probe('gone', '/remote/a.txt', undefined, { hostId: 'exec-1' })
  same(calls[0][2], { hostId: 'exec-1', path: '/remote/a.txt' })
})

test('readBytes reports a smaller remote too-large limit without changing its return shape', async () => {
  const limits = []
  const { files } = recordFiles({
    readBytes: async () => ({
      ok: false,
      error: { code: 'workspace-file/too-large', details: { path: '/repo/a.txt', limit: 1024 } },
    }),
  })
  const bridge = api.createBridge(modernContext(files))
  const result = await bridge.readBytes('s', '/repo/a.txt', {
    hostId: 'exec-1', range: { offset: 0, length: 2048 },
    onTooLargeLimit: limit => limits.push(limit),
  })
  assert.equal(result, null)
  same(limits, [1024])
})

test('pathFromHref and resourceHostFromHref follow the DSH file-address grammar', () => {
  assert.equal(api.pathFromHref('dsh-resource://file/absolute/home/a.md'), '/home/a.md')
  assert.equal(api.pathFromHref('dsh-resource://file/absolute//server/share/a.md'), '//server/share/a.md')
  assert.equal(api.pathFromHref('dsh-resource://file/absolute/C:/x/y.txt'), 'C:/x/y.txt')
  assert.equal(api.pathFromHref('dsh-resource://file/session/s1/a%23b.txt?host=exec-1#L2'), 'a#b.txt')
  assert.equal(api.resourceHostFromHref('dsh-resource://file/session/s1/a.txt?host=exec%2D1#L2'), 'exec-1')
})

test('hostId flows through nativeMenuTarget, the menu model and local dispatch guards', async () => {
  const target = {
    sessionId: 's1', absolutePath: 'C:\\remote\\repo\\app.ts', displayPath: 'app.ts',
    isDir: false, line: 42, hostId: 'exec-1',
  }
  same(api.nativeMenuTarget(target, {}), {
    kind: 'file', value: { sessionId: 's1', path: 'C:/remote/repo/app.ts', hostId: 'exec-1', line: 42 },
  })
  same(api.nativeMenuTarget({ ...target, isDir: true, line: undefined }, {}), {
    kind: 'directory', value: { sessionId: 's1', path: 'C:/remote/repo/app.ts', hostId: 'exec-1' },
  })
  same(api.nativeMenuTarget({ ...target, line: undefined }, { mediaUrl: 'http://h/api/file?path=x' }), {
    kind: 'image', value: { sessionId: 's1', url: 'http://h/api/file?path=x', name: 'app.ts', path: 'C:/remote/repo/app.ts', hostId: 'exec-1' },
  })

  const remote = api.buildMenuModel({
    absolutePath: '/remote/repo/note.md', displayPath: 'note.md', isDir: false,
    apps: [{ id: 'code', name: 'Visual Studio Code', default: true }], appsState: 'ready',
    hostId: 'exec-1', cwd: '/remote/repo', location: { line: 2 }, reference: 'note.md:2',
    draftAction: 'file', bytes: 10, t: en,
  })
  const ids = remote.sections.flat().map(item => item.id)
  for (const hidden of ['open', 'editor', 'openWith', 'reveal']) assert.equal(ids.includes(hidden), false, hidden)
  for (const kept of ['browser', 'referencePreview', 'addToDraft', 'copyPath', 'copyRelPath',
    'copyFileName', 'copyReference', 'copyLines', 'copyContents', 'saveAs']) {
    assert.equal(ids.includes(kept), true, kept)
  }
  // Host-provided rows still merge for a remote target.
  const merged = api.buildMenuModel({
    absolutePath: '/remote/repo/note.md', displayPath: 'note.md', isDir: false, apps: [], appsState: 'ready',
    hostId: 'exec-1', cwd: '/remote/repo', t: en,
    native: [{ id: 'open-in-app.file/open', label: 'Open in host app' }, { id: 'file-actions.file/download', label: 'Download' }],
  })
  const mergedIds = merged.sections.flat().map(item => item.id)
  assert.ok(mergedIds.includes('native:open-in-app.file/open'))
  assert.ok(mergedIds.includes('native:file-actions.file/download'))
  assert.equal(mergedIds.includes('reveal'), false)

  let opens = 0, reveals = 0
  const bridge = {
    open: async () => { opens += 1; return true },
    reveal: async () => { reveals += 1; return true },
  }
  const context = { bridge, t: en, sessionId: 's1' }
  await api.dispatch({ action: 'open' }, target, context)
  await api.dispatch({ action: 'reveal' }, target, context)
  assert.equal(opens, 0)
  assert.equal(reveals, 0)
})

test('readAllBytes aborts immediately, forwards hostId and signal, and adapts to a smaller remote limit', async () => {
  let calls = 0
  const aborted = new AbortController()
  aborted.abort()
  const stopped = await api.readAllBytes({
    readBytes: async () => { calls += 1; return null },
  }, 's', '/a.txt', { signal: aborted.signal })
  same(stopped, { kind: 'stopped' })
  assert.equal(calls, 0)

  const controller = new AbortController()
  const seen = []
  const result = await api.readAllBytes({
    readBytes: async (_sessionId, _path, options, signal) => {
      seen.push({ options, signal })
      return { data: new Uint8Array([1, 2]), eof: true, offset: 0, absolutePath: '/a.txt', version: 'v1', bytes: 2 }
    },
  }, 's', '/a.txt', { hostId: 'exec-1', signal: controller.signal })
  same(result, { kind: 'ok', bytes: new Uint8Array([1, 2]), version: 'v1' })
  assert.equal(seen[0].signal, controller.signal)
  assert.equal(seen[0].options.hostId, 'exec-1')

  const lengths = []
  const adaptive = await api.readAllBytes({
    readBytes: async (_sessionId, _path, options) => {
      lengths.push(options.range.length)
      if (options.range.length > 1024) {
        options.onTooLargeLimit(1024)
        return null
      }
      return { data: new Uint8Array(4), eof: true, offset: 0, absolutePath: '/a.txt', version: 'v1', bytes: 4 }
    },
  }, 's', '/a.txt', { chunks: true })
  same(lengths, [2 * 1024 * 1024, 1024])
  assert.equal(adaptive.kind, 'ok')
  assert.equal(adaptive.chunks.length, 1)
})

test('downloadBytes and fillBrowserWindow accept chunk arrays without flattening', async () => {
  const blobs = []
  const revoked = []
  const FakeURL = class extends URL {
    static createObjectURL(blob) { blobs.push(blob); return `blob:test-${blobs.length}` }
    static revokeObjectURL(url) { revoked.push(url) }
  }
  const isolated = loadBundle({
    URL: FakeURL,
    // downloadBytes keeps its object URL for a minute; do not hold the test process open.
    setTimeout: (fn, ms) => ms >= 5000 ? 0 : setTimeout(fn, ms),
  }).__internals
  isolated.downloadBytes([new Uint8Array([1, 2]), new Uint8Array([3])], 'a.bin', 'application/octet-stream')
  assert.equal(blobs[0].size, 3)
  assert.equal(blobs[0].type, 'application/octet-stream')

  function fakeWindow() {
    const listeners = {}
    const makeNode = () => ({
      style: {}, dataset: {},
      setAttribute() {}, removeAttribute() {},
      addEventListener(type, fn) { listeners[type] = fn },
      appendChild() {}, remove() {},
    })
    const frame = makeNode()
    const button = makeNode()
    button.remove = () => {}
    const body = { replaceChildren() {} }
    const win = {
      opener: {},
      document: {
        body,
        createElement(tag) { return tag === 'iframe' ? frame : tag === 'button' ? button : makeNode() },
      },
      addEventListener(type, fn) { listeners[`win:${type}`] = fn },
      close() {},
    }
    return { win, frame, button, listeners }
  }

  // Active HTML: srcdoc decodes the chunks, and the blob URL is created lazily.
  const active = fakeWindow()
  blobs.length = 0
  assert.equal(isolated.fillBrowserWindow(active.win,
    [new TextEncoder().encode('<p>a'), new TextEncoder().encode('b</p>')], 'text/html;charset=utf-8', en), true)
  assert.ok(active.frame.srcdoc.endsWith('<p>ab</p>'))
  assert.equal(blobs.length, 0)
  active.listeners.click()
  assert.equal(blobs.length, 1)
  assert.equal(blobs[0].size, 9)
  assert.equal(active.frame.src, 'blob:test-1')
  active.listeners['win:pagehide']()
  same(revoked, ['blob:test-1'])

  // Non-active content: one Blob from the parts, created immediately.
  const media = fakeWindow()
  blobs.length = 0
  assert.equal(isolated.fillBrowserWindow(media.win,
    [new Uint8Array([1, 2]), new Uint8Array([3, 4])], 'application/pdf', en), true)
  assert.equal(blobs.length, 1)
  assert.equal(blobs[0].size, 4)
  assert.equal(media.frame.src, 'blob:test-1')
})

function previewVideoEnvironment() {
  const state = {
    timers: new Set(), cleared: [], videos: [], aborts: 0,
  }
  const document = {
    querySelector: () => null,
    createElement(tag) {
      if (tag === 'canvas') {
        return { width: 0, height: 0, getContext: () => ({ drawImage() {} }), toDataURL: () => 'data:image/jpeg;base64,AA' }
      }
      const video = {
        muted: false, playsInline: false, preload: '', duration: 40, videoWidth: 320, videoHeight: 180,
        onloadeddata: null, onseeked: null, onerror: null,
        paused: 0, removed: 0, loaded: 0,
        pause() { this.paused += 1 },
        removeAttribute(name) { if (name === 'src') this.removed += 1 },
        load() { this.loaded += 1 },
        set src(value) {
          this._src = value
          state.videos.push(this)
          // Never decode: the test settles the poster through abort or timeout.
        },
        get src() { return this._src },
      }
      return video
    },
    body: { appendChild() {} },
  }
  const plugin = loadBundle({
    document,
    setTimeout: (fn, ms) => {
      const id = setTimeout(fn, ms)
      state.timers.add(id)
      return id
    },
    clearTimeout: (id) => {
      state.timers.delete(id)
      state.cleared.push(id)
      clearTimeout(id)
    },
  })
  return { ...state, api: plugin.__internals }
}

test('videoPoster clears its timeout and detaches the video on settle and abort', async () => {
  // Abort while decoding: timer cleared, handlers detached, decoder released.
  const aborted = previewVideoEnvironment()
  const controller = new AbortController()
  const cache = aborted.api.createPreviewCache({
    readBytes: async () => ({
      data: new Uint8Array([1, 2]), eof: true, offset: 0, absolutePath: '/v.mp4', version: 'v1', bytes: 2,
    }),
  }, () => true)
  const row = { closed: false, setThumbnail() {} }
  const loading = cache.load(row, 's', '/v.mp4', 2, 'v1', { signal: controller.signal })
  await new Promise(resolve => setTimeout(resolve, 10))
  assert.equal(aborted.videos.length, 1)
  controller.abort()
  await loading
  const video = aborted.videos[0]
  assert.equal(video.onloadeddata, null)
  assert.equal(video.onseeked, null)
  assert.equal(video.onerror, null)
  assert.equal(video.paused, 1)
  assert.equal(video.removed, 1)
  assert.equal(video.loaded, 1)
  assert.equal(aborted.timers.size, 0)
  assert.ok(aborted.cleared.length >= 1)
  cache.dispose()

  // Successful decode also clears the 4 s backstop and detaches the element.
  const settled = previewVideoEnvironment()
  const cache2 = settled.api.createPreviewCache({
    readBytes: async () => ({
      data: new Uint8Array([1, 2]), eof: true, offset: 0, absolutePath: '/v.mp4', version: 'v1', bytes: 2,
    }),
  }, () => true)
  const loading2 = cache2.load(row, 's', '/v.mp4', 2, 'v1')
  await new Promise(resolve => setTimeout(resolve, 10))
  const video2 = settled.videos[0]
  video2.onloadeddata()
  video2.onseeked()
  await loading2
  assert.equal(video2.onloadeddata, null)
  assert.equal(video2.onseeked, null)
  assert.equal(video2.onerror, null)
  assert.equal(video2.paused, 1)
  assert.equal(video2.removed, 1)
  assert.equal(video2.loaded, 1)
  assert.equal(settled.timers.size, 0)
  cache2.dispose()
})

function warmEnvironment() {
  const listeners = new Map()
  const add = (type, fn) => {
    if (!listeners.has(type)) listeners.set(type, [])
    listeners.get(type).push(fn)
  }
  const remove = (type, fn) => {
    const list = listeners.get(type)
    if (!list) return
    const index = list.indexOf(fn)
    if (index >= 0) list.splice(index, 1)
  }
  const node = () => ({
    dataset: {}, style: { setProperty() {}, removeProperty() {}, cssText: '' },
    className: '', textContent: '', setAttribute() {}, removeAttribute() {},
    appendChild() {}, remove() {}, addEventListener() {}, getAttribute() { return null },
  })
  const document = {
    head: { appendChild() {} },
    body: { appendChild() {}, querySelector() { return null } },
    documentElement: { setAttribute() {}, removeAttribute() {}, dataset: {} },
    querySelector() { return null },
    querySelectorAll() { return [] },
    createElement() { return node() },
    getElementById() { return null },
    addEventListener: add,
    removeEventListener: remove,
    activeElement: null,
  }
  const window = {
    __ModuleLoader__: { load(definition) { this.definition = definition } },
    addEventListener: add,
    removeEventListener: remove,
    matchMedia: () => ({ matches: false }),
  }
  const ctx = {
    remote: {}, sessions: {},
    get() { return undefined },
    effect(fn) { this.cleanup = fn() },
  }
  return { document, window, ctx, listeners }
}

test('pointerover warming skips getBoundingClientRect, deduplicates and coalesces', async () => {
  const env = warmEnvironment()
  let captured = null
  env.window.__ModuleLoader__ = { load(definition) { captured = definition } }
  vm.runInNewContext(bundleSource, {
    window: env.window, document: env.document, console, URL, TextEncoder, TextDecoder,
    Uint8Array, ArrayBuffer, Blob, AbortController, AbortSignal, navigator: { language: 'en-US' },
    setTimeout, clearTimeout,
    requestAnimationFrame: fn => setTimeout(fn, 0),
    cancelAnimationFrame: clearTimeout,
  }, { filename: 'client.js' })
  assert.ok(captured, 'bundle did not register itself with the module loader')
  const plugin = captured.factory()
  plugin.apply(env.ctx)
  const pointer = env.listeners.get('pointerover')[0]
  const focus = env.listeners.get('focusin')[0]
  assert.equal(typeof pointer, 'function')
  assert.equal(typeof focus, 'function')

  let rects = 0
  const guards = { a: 0, b: 0 }
  const makeTarget = name => ({
    closest(selector) {
      if (String(selector).startsWith('[data-dfa-menu]')) guards[name] += 1
      return null
    },
    getAttribute() { return null },
    textContent: '',
    getBoundingClientRect() { rects += 1; return { left: 1, top: 2, width: 3, height: 4 } },
  })
  const a = makeTarget('a')
  const b = makeTarget('b')
  pointer({ type: 'pointerover', target: a, clientX: 10, clientY: 20, shiftKey: false })
  await new Promise(resolve => setTimeout(resolve, 10))
  assert.equal(rects, 0, 'pointerover must not read a layout box')
  assert.equal(guards.a, 1)

  // A second consecutive event on the same target is one hover.
  pointer({ type: 'pointerover', target: b, clientX: 1, clientY: 1, shiftKey: false })
  await new Promise(resolve => setTimeout(resolve, 10))
  guards.a = 0
  pointer({ type: 'pointerover', target: a, clientX: 11, clientY: 21, shiftKey: false })
  pointer({ type: 'pointerover', target: a, clientX: 12, clientY: 22, shiftKey: false })
  await new Promise(resolve => setTimeout(resolve, 10))
  assert.equal(guards.a, 1)

  // A burst of different targets coalesces to the last one.
  guards.a = 0; guards.b = 0
  pointer({ type: 'pointerover', target: b, clientX: 1, clientY: 1, shiftKey: false })
  pointer({ type: 'pointerover', target: a, clientX: 2, clientY: 2, shiftKey: false })
  await new Promise(resolve => setTimeout(resolve, 10))
  assert.equal(guards.b, 0)
  assert.equal(guards.a, 1)

  // focusin is immediate and uses the element rectangle.
  focus({ type: 'focusin', target: a, shiftKey: false })
  assert.equal(rects, 1)
  env.ctx.cleanup()
})

test('boundedText stops at the limit and candidateFromEvent ignores huge containers', () => {
  assert.equal(api.boundedText({ textContent: 'a.txt' }), 'a.txt')
  assert.equal(api.boundedText({ textContent: 'x'.repeat(600) }), '')
  const textNode = value => ({ nodeType: 3, nodeValue: value })
  const container = { nodeType: 1, childNodes: [textNode('a'.repeat(300)), textNode('b'.repeat(300))] }
  assert.equal(api.boundedText(container, 513), '')
  const small = { nodeType: 1, childNodes: [textNode('note'), textNode('.txt')] }
  assert.equal(api.boundedText(small, 513), 'note.txt')
})

test('legacy string protocol refuses a remote hostId instead of silently using the local filesystem', async () => {
  const { calls, files } = recordFiles()
  const legacy = api.createBridge({
    remote: { workspaceFiles: files },
    sessions: { list: { getSnapshot: () => ({ byId: {} }) } },
  })
  assert.equal(legacy.usesWorkspaceLocation(), false)
  same(await legacy.probe('s', '/remote/a.txt', undefined, { hostId: 'exec-1' }), { error: 'probeFailed' })
  assert.equal(await legacy.list('s', '/remote/a.txt', undefined, { hostId: 'exec-1' }), null)
  assert.equal(await legacy.readBytes('s', '/remote/a.txt', { hostId: 'exec-1' }), null)
  assert.equal(calls.length, 0)
  // Without a hostId the legacy string protocol still works.
  same(await legacy.probe('s', '/local/a.txt'), { isDir: false, absolutePath: '/repo/a.txt', bytes: 3, version: 'v1' })
  assert.equal(calls.length, 1)
  same(calls[0].slice(0, 3), ['stat', 's', '/local/a.txt'])
})

test('activeSession only returns a cwd for the requested host; a mismatch fails relative paths closed', async () => {
  const snapshot = {
    byId: { id: { id: 'id', cwd: '/local' } },
    projectionsBySession: { id: { values: { workingDirectoryHost: { id: 'exec-2', cwd: '/two' } } } },
  }
  const { calls, files } = recordFiles()
  const bridge = api.createBridge(modernContext(files, snapshot))
  assert.equal(bridge.activeSession('id', 'exec-2').cwd, '/two')
  const mismatched = bridge.activeSession('id', 'exec-1')
  assert.equal(mismatched.cwd, undefined)
  assert.equal(mismatched.localCwd, '/local')
  same(await bridge.probe('id', 'rel.txt', undefined, { hostId: 'exec-1' }), { error: 'probeFailed' })
  assert.equal(await bridge.list('id', 'rel.txt', undefined, { hostId: 'exec-1' }), null)
  assert.equal(await bridge.readBytes('id', 'rel.txt', { hostId: 'exec-1' }), null)
  assert.equal(calls.length, 0)
  // An absolute path needs no cwd and still reaches the requested host.
  await bridge.probe('id', '/remote/a.txt', undefined, { hostId: 'exec-1' })
  same(calls[0].slice(0, 3), ['stat', 'id', { hostId: 'exec-1', path: '/remote/a.txt' }])
})

test('remote Host copyPath and download replace plugin rows in the transfer section without duplicates', () => {
  const model = api.buildMenuModel({
    absolutePath: '/remote/repo/note.md', displayPath: 'note.md', isDir: false,
    apps: [], appsState: 'ready', hostId: 'exec-1', cwd: '/remote/repo',
    location: { line: 2 }, reference: 'note.md:2', draftAction: 'file', t: en,
    native: [
      { id: 'file-actions.file/copyPath', label: 'Copy path' },
      { id: 'file-actions.file/download', label: 'Download' },
    ],
  })
  const ids = model.sections.flat().map(item => item.id)
  assert.equal(ids.includes('copyPath'), false)
  assert.equal(ids.includes('saveAs'), false)
  assert.equal(ids.filter(id => id === 'native:file-actions.file/copyPath').length, 1)
  assert.equal(ids.filter(id => id === 'native:file-actions.file/download').length, 1)
  assert.equal(new Set(ids).size, ids.length)
  const transfer = model.sections.find(section => section.some(item => item.id === 'copyRelPath'))
  assert.ok(transfer.some(item => item.id === 'native:file-actions.file/copyPath'))
  assert.ok(transfer.some(item => item.id === 'native:file-actions.file/download'))
})

test('readTextTarget falls back to chunked reads under a smaller remote cap and keeps its gates', async () => {
  const content = new TextEncoder().encode('alpha\r\nbeta')
  const calls = []
  const bridgeFor = (bytes, options = {}) => ({
    async readBytes(_sessionId, _path, request) {
      calls.push(request)
      if (request.range.length > 4) {
        request.onTooLargeLimit?.(4)
        return null
      }
      if (options.abortOnFirstChunk && request.range.offset === 0) {
        options.abortOnFirstChunk.abort()
      }
      const offset = request.range.offset
      const data = bytes.slice(offset, Math.min(bytes.length, offset + request.range.length))
      return {
        data, eof: offset + data.length >= bytes.length, offset,
        absolutePath: '/remote/note.txt', version: options.version || 'v1', bytes: options.totalBytes ?? bytes.length,
      }
    },
  })
  const read = (bytes, target = {}, context = {}) => api.readTextTarget(
    { absolutePath: '/remote/note.txt', hostId: 'exec-1', version: 'v1', ...target },
    { bridge: bridgeFor(bytes, context.bridgeOptions), t: en, sessionId: 's', cwd: '/remote', ...context },
  )

  const result = await read(content)
  assert.equal(result.text, 'alpha\r\nbeta')
  assert.equal(result.version, 'v1')
  assert.equal(calls[0].range.length, api.MAX_COPY_BYTES)
  assert.equal(typeof calls[0].onTooLargeLimit, 'function')
  assert.equal(calls[0].hostId, 'exec-1')
  assert.equal(calls[0].cwd, '/remote')
  assert.deepEqual(calls.slice(1).map(call => call.range.length), [4, 4, 4])
  assert.deepEqual(calls.slice(1).map(call => call.range.offset), [0, 4, 8])
  assert.ok(calls.slice(1).every(call => call.hostId === 'exec-1' && call.cwd === '/remote'))

  calls.length = 0
  let changed = 0
  const stale = await read(content, { version: 'v0' }, { onFileChanged: () => { changed += 1 } })
  assert.equal(stale.error, en.fileChanged)
  assert.equal(changed, 1)

  const invalid = await read(new Uint8Array([0xff, 0xfe]))
  assert.equal(invalid.error, en.invalidEncoding)
  const binary = await read(new TextEncoder().encode('a\u0000b'))
  assert.equal(binary.error, en.binary)

  calls.length = 0
  const huge = await api.readTextTarget(
    { absolutePath: '/remote/note.txt', hostId: 'exec-1' },
    { bridge: bridgeFor(content, { totalBytes: api.MAX_COPY_BYTES + 1 }), t: en, sessionId: 's' },
  )
  assert.equal(huge.error, en.tooLarge)

  const controller = new AbortController()
  const cancelled = await read(content, {}, { signal: controller.signal, bridgeOptions: { abortOnFirstChunk: controller } })
  assert.equal(cancelled, null)
})

test('an image thumbnail falls back to chunked reads when the remote host reports a smaller cap', async () => {
  const blobs = []
  const FakeURL = class extends URL {
    static createObjectURL(blob) { blobs.push(blob); return `blob:test-${blobs.length}` }
    static revokeObjectURL() {}
  }
  const isolated = loadBundle({ URL: FakeURL }).__internals
  const bytes = new Uint8Array([1, 2, 3, 4, 5, 6])
  const calls = []
  const bridge = {
    async readBytes(_sessionId, _path, options) {
      calls.push(options)
      if (!options.range) {
        options.onTooLargeLimit?.(4)
        return null
      }
      const offset = options.range.offset
      const data = bytes.slice(offset, Math.min(bytes.length, offset + options.range.length))
      return {
        data, eof: offset + data.length >= bytes.length, offset,
        absolutePath: '/remote/pic.png', version: 'v1', bytes: bytes.length,
      }
    },
  }
  const cache = isolated.createPreviewCache(bridge, () => true)
  const row = { closed: false, seen: [], setThumbnail(url, path) { this.seen.push({ url, path }) } }
  try {
    await cache.load(row, 's', '/remote/pic.png', bytes.length, 'v1', { hostId: 'exec-1', cwd: '/remote' })
  } finally { cache.dispose() }
  assert.equal(typeof calls[0].onTooLargeLimit, 'function')
  assert.equal(calls[0].hostId, 'exec-1')
  assert.equal(calls[0].cwd, '/remote')
  assert.deepEqual(calls.slice(1).map(call => call.range.length), [4, 4])
  assert.deepEqual(calls.slice(1).map(call => call.range.offset), [0, 4])
  assert.equal(row.seen.length, 1)
  assert.match(row.seen[0].url, /^blob:test-/)
  assert.equal(blobs.length, 1)
  assert.equal(blobs[0].size, 6)
  assert.equal(blobs[0].type, 'image/png')
})

test('boundedText never reads the textContent getter of an element with childNodes', () => {
  let reads = 0
  const textNode = value => ({ nodeType: 3, nodeValue: value })
  const element = { nodeType: 1, childNodes: [textNode('note'), textNode('.txt')] }
  Object.defineProperty(element, 'textContent', {
    get() { reads += 1; throw new Error('textContent getter was read') },
  })
  assert.equal(api.boundedText(element, 513), 'note.txt')
  const empty = { nodeType: 1, childNodes: [] }
  Object.defineProperty(empty, 'textContent', {
    get() { reads += 1; throw new Error('textContent getter was read') },
  })
  assert.equal(api.boundedText(empty, 513), '')
  assert.equal(reads, 0)
  assert.equal(api.boundedText({ textContent: 'a.txt' }), 'a.txt')
})

function referencePreviewEnvironment() {
  const makeNode = (tag) => ({
    tagName: String(tag).toUpperCase(),
    style: { setProperty() {} },
    dataset: {},
    className: '',
    attributes: {},
    children: [],
    listeners: {},
    textContent: '',
    setAttribute(name, value) { this.attributes[name] = String(value) },
    appendChild(child) { this.children.push(child); return child },
    addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn) },
    remove() {},
    querySelectorAll() { return [] },
    querySelector() { return null },
    replaceChildren() { this.children = [] },
    focus() {},
    scrollIntoView() {},
  })
  const document = {
    createElement: tag => makeNode(tag),
    createTextNode: text => ({ textContent: text }),
    body: { appendChild() {} },
    querySelector: () => null,
    querySelectorAll: () => [],
  }
  const plugin = loadBundle({
    document,
    getComputedStyle: () => ({ color: 'rgb(0, 0, 0)', backgroundColor: 'rgba(0,0,0,1)' }),
  })
  return { api: plugin.__internals, document }
}

test('createReferencePreview omits the doomed local Open button for a remote target', () => {
  const { api: isolated, document } = referencePreviewEnvironment()
  const root = document.createElement('div')
  const buttonsFor = (target) => {
    const view = isolated.createReferencePreview(target, {
      t: en, root, context: { addQuote: async () => true },
      onClose() {}, isCurrent: () => true,
    })
    const buttons = []
    const walk = (node) => {
      if (!node || typeof node !== 'object') return
      if (node.tagName === 'BUTTON') buttons.push(node.textContent)
      for (const child of node.children || []) walk(child)
    }
    walk(view.element)
    view.dispose()
    return buttons
  }
  const local = buttonsFor({ absolutePath: '/repo/note.txt', displayPath: 'note.txt', line: 2 })
  assert.ok(local.includes(en.open))
  assert.ok(local.includes(en.copySource))
  assert.ok(local.includes(en.quoteDraft))
  const remote = buttonsFor({ absolutePath: '/remote/note.txt', displayPath: 'note.txt', line: 2, hostId: 'exec-1' })
  assert.equal(remote.includes(en.open), false)
  assert.ok(remote.includes(en.copySource))
  assert.ok(remote.includes(en.quoteDraft))
})
