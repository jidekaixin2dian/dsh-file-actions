import { test } from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { bundleSource as source, clientPlugin as mod, clientApi as api } from './helpers/client-bundle.js'

test('the bundle registers a client plugin', () => {
  assert.equal(mod.name, 'dsh-file-actions')
  assert.equal(typeof mod.apply, 'function')
  assert.equal(mod.inject.join(','), 'sessions,remote,remote.session,remote.workspaceFiles')
})

test('classic concatenation and repeated script loads preserve other plugins global bindings', () => {
  const registrations = []
  const context = vm.createContext({ window: { __ModuleLoader__: { load: row => registrations.push(row) } } })
  vm.runInContext('const factory = "unrelated plugin";', context)
  vm.runInContext(source + '\n' + source, context)
  vm.runInContext(source, context)
  assert.equal(registrations.length, 3)
  assert.equal(registrations.every(row => row.id === '@jidekaixin2dian/dsh-file-actions'), true)
  assert.equal(vm.runInContext('factory', context), 'unrelated plugin')
})

test('mobile gateway detection requires the exact authenticated meta marker', () => {
  const selector = 'meta[name="dsh-mobile-gateway"][content="authenticated"]'
  const page = nodes => ({
    querySelector(actual) {
      assert.equal(actual, selector)
      return nodes.find(node => node.tag === 'meta' && node.name === 'dsh-mobile-gateway' && node.content === 'authenticated') || null
    },
  })
  const marker = { tag: 'meta', name: 'dsh-mobile-gateway', content: 'authenticated' }
  assert.equal(api.isMobileGateway(page([marker])), true)
  assert.equal(api.isMobileGateway(page([{ tag: 'meta', name: 'viewport', content: 'width=device-width' }, marker])), true)
  for (const nodes of [
    [],
    [{ ...marker, tag: 'div' }],
    [{ ...marker, name: 'dsh-mobile' }],
    [{ ...marker, content: 'unauthenticated' }],
    [{ ...marker, content: 'Authenticated' }],
    [{ ...marker, content: 'authenticated ' }],
    [{ ...marker, content: undefined }],
  ]) assert.equal(api.isMobileGateway(page(nodes)), false, JSON.stringify(nodes))
  for (const missing of [undefined, null, {}]) assert.equal(api.isMobileGateway(missing), false)
})
