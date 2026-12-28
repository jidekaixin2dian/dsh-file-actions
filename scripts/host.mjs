import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
const hosts = {
  '0.4.0-rc.1': { tag: 'dsh-v0.4.0-rc.1', sha: 'a27af8b2726eccfcbdbffc1c79b5100248bb81bc', dir: '040-rc1' },
  '0.3.0-rc.1': { tag: 'dsh-v0.3.0-rc.1', sha: 'bb6cdc38265d7e445b9ae6e18ff025cc918a9b87', dir: '030-rc1' },
  '0.2.3-alpha.4': { tag: 'dsh-v0.2.3-alpha.4', sha: 'da0d9842537f4ce472691d53ad9467eaa5a0b0a8', dir: '023-alpha4' },
  '0.2.3-alpha.3': { tag: 'dsh-v0.2.3-alpha.3', sha: '841f76d3c51966375ebed9b25512ebce4ac02079', dir: '023-alpha3' },
  '0.2.3-alpha.2': { tag: 'dsh-v0.2.3-alpha.2', sha: '4b399c39a6d1479cd84ca591b4d7c88e24d38a96', dir: '023-alpha2' },
  'rc.2': { tag: 'dsh-v0.2.1-rc.2', sha: '687f282e8625c6b8d11ff58211a90524be2e4317', dir: 'rc2' },
  'rc.3': { tag: 'dsh-v0.2.1-rc.3', sha: '1f81c047fc48fa190a683e469daa699857e9afe8', dir: 'rc3' },
  'rc.4': { tag: 'dsh-v0.2.1-rc.4', sha: '504a01a9578abc2c6f1fb896b1dc322c9fe24f66', dir: 'rc4' },
  'rc.5': { tag: 'dsh-v0.2.1-rc.5', sha: 'b830ec950faba0a46dda564be3e2d854afed94f1', dir: 'rc5' },
  // The 0.2.2 line moved off the dsh-v0.2.1 tag prefix, so entries carry full
  // tags. alpha.3 and rc.1 pass the same suite here (the unified context menu and
  // settings.section.icon both land in the alpha line). Keep them selectable for manual regression.
  '0.2.2-alpha.3': { tag: 'dsh-v0.2.2-alpha.3', sha: '05b1cae8db6e674c5685101494d4eec24652424a', dir: '022-alpha3' },
  '0.2.2-rc.1': { tag: 'dsh-v0.2.2-rc.1', sha: '66491b05e3f05ad35bcdd4f6cd7ed26041d9e3db', dir: '022-rc1' },
  '0.2.2-rc.5': { tag: 'dsh-v0.2.2-rc.5', sha: '9c2670d3bce5275e0d1610272958121af87787bb', dir: '022-rc5' },
}
export const version = process.env.DFA_HOST_VERSION || '0.2.2-rc.5'
const selected = hosts[version]
if (!selected) throw new Error(`Unsupported fixed host: ${version}`)
export const sha = selected.sha
export const tag = selected.tag
export const directory = resolve(process.env.DFA_HOST || `work/hosts/${selected.dir}`)
export function run(program, args, cwd = process.cwd()) {
  const result = spawnSync(program, args, { cwd, stdio: 'inherit', env: { ...process.env, CI: 'true' } })
  if (result.status !== 0) throw new Error(`${program} failed (${result.status})`)
}
export function checkHost() {
  const result = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: directory, encoding: 'utf8' })
  // A missing checkout fails to spawn at all: report the setup step, not a
  // TypeError about reading properties of undefined.
  if (result.error || result.status || result.stdout?.trim() !== sha) {
    throw new Error('Run npm run setup:host for the pinned official source')
  }
  run('git', ['diff', '--exit-code'], directory)
  run('git', ['diff', '--cached', '--exit-code'], directory)
}
