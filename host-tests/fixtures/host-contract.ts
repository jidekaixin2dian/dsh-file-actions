/** What the pinned Host really declares, read from its own source tree. */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

type TypeScript = typeof import('typescript')

const host = process.cwd()
const ts: TypeScript = createRequire(path.join(host, 'package.json'))('typescript')

function sources(dir: string, out: string[] = []): string[] {
  let entries: fs.Dirent[]
  try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return out }
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) { if (entry.name !== 'node_modules') sources(full, out) }
    else if (/\.[cm]?tsx?$/.test(entry.name) && !/\.(host|client)\.(spec|test)\./.test(entry.name)) out.push(full)
  }
  return out
}

function stringProperty(object: ts.ObjectLiteralExpression, name: string): string | undefined {
  for (const property of object.properties) {
    if (!ts.isPropertyAssignment(property) || property.name.getText(object.getSourceFile()).replace(/['"]/gu, '') !== name) continue
    return ts.isStringLiteral(property.initializer) ? property.initializer.text : undefined
  }
  return undefined
}

function find(node: ts.Node, test: (node: ts.Node) => boolean): ts.Node | undefined {
  if (test(node)) return node
  return ts.forEachChild(node, child => find(child, test))
}

/** Decorator call expressions of a member, e.g. `@Remote('open')` or a bare `@Remote`. */
function decoratorCalls(node: ts.Node): readonly ts.Expression[] {
  // TypeScript 6 answers from `getDecorators`; releases that folded decorators into `getModifiers`.
  const api = ts as unknown as { getDecorators?: (node: ts.Node) => readonly ts.Decorator[] | undefined }
  const list = api.getDecorators?.(node) ?? [...(ts.getModifiers(node) ?? [])].filter(modifier => ts.isDecorator(modifier))
  return list.map(decorator => decorator.expression)
}

/**
 * Wire method names of every Remote namespace the pinned Host declares:
 * `{ session: [...], desktopFiles: [...] }`. A namespace the Host does not
 * declare is simply absent, exactly as it is absent from the real client.
 */
export function remoteMethods(): Readonly<Record<string, readonly string[]>> {
  const result: Record<string, string[]> = {}
  for (const file of sources(path.join(host, 'packages/api'))) {
    const text = fs.readFileSync(file, 'utf8')
    if (!text.includes('TypertRemoteService')) continue
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
    const visit = (node: ts.Node) => {
      if (ts.isClassDeclaration(node) && node.heritageClauses?.some(clause =>
        clause.types.some(type => type.expression.getText(source) === 'TypertRemoteService'))) {
        const constructor = node.members.find(ts.isConstructorDeclaration)
        const call = constructor && find(constructor, child => ts.isCallExpression(child)
          && child.expression.kind === ts.SyntaxKind.SuperKeyword) as ts.CallExpression | undefined
        // `super(ctx, 'desktopFiles')`, or `super(ctx, 'sessionController', { namespace: 'session' })`.
        const options = call?.arguments.find(ts.isObjectLiteralExpression)
        const name = (options && stringProperty(options, 'namespace'))
          ?? (call?.arguments[1] && ts.isStringLiteral(call.arguments[1]) ? call.arguments[1].text : undefined)
        if (name) {
          for (const member of node.members) {
            if (!ts.isMethodDeclaration(member) || !member.name) continue
            // `@Remote('wireName')` and a bare `@Remote` (the method name is the wire name) are both in use.
            const remote = decoratorCalls(member).find(expression => (ts.isCallExpression(expression)
              ? expression.expression.getText(source) : expression.getText(source)) === 'Remote')
            if (!remote) continue
            const wire = ts.isCallExpression(remote) ? remote.arguments[0] : undefined
            ;(result[name] ??= []).push(wire && ts.isStringLiteral(wire) ? wire.text : member.name.getText(source))
          }
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
  }
  return result
}

/** Whether the pinned Host ships the unified context menu (DSH 0.2.2+). */
export function hasUnifiedMenu(): boolean {
  return fs.existsSync(menuRegistryFile())
}

/**
 * Whether the pinned registry reads its timeout through a getter on every
 * opening (0.2.3-alpha.4+). The earlier registry takes one number for good.
 */
export function menuTimeoutIsGetter(): boolean {
  const file = menuRegistryFile()
  return fs.existsSync(file) && /timeoutMs: \(\) => number/u.test(fs.readFileSync(file, 'utf8'))
}

/**
 * Whether the pinned Host's `workspaceFiles.stat` takes a `WorkspaceLocation`
 * object as its second parameter (DSH 0.4.0+) instead of a plain path string.
 */
export function workspaceFilesLocationMode(): boolean {
  const file = path.join(host, 'packages/api/workspace-files/src/index.ts')
  if (!fs.existsSync(file)) return false
  const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
  let location = false
  const visit = (node: ts.Node) => {
    if (location) return
    if (ts.isClassDeclaration(node) && node.name?.text === 'WorkspaceFiles') {
      const stat = node.members.find(member => ts.isMethodDeclaration(member)
        && member.name?.getText(source) === 'stat') as ts.MethodDeclaration | undefined
      const param = stat?.parameters[1]
      if (param) {
        const name = param.name.getText(source)
        const type = param.type?.getText(source) ?? ''
        location = name === 'location' || /\bWorkspaceLocation\b/u.test(type)
      }
      return
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return location
}

/**
 * The service-key separator the pinned Host's gateway uses for Remote
 * namespaces: `remote:<namespace>` from 0.4.0, `remote.<namespace>` before.
 */
export function remoteServiceSeparator(): ':' | '.' {
  const file = path.join(host, 'packages/api/gateway/src/client/index.ts')
  if (!fs.existsSync(file)) return '.'
  return /`remote:\$\{[^}]+\}`/u.test(fs.readFileSync(file, 'utf8')) ? ':' : '.'
}

function menuRegistryFile(): string {
  return path.join(host, 'packages/client/ui-context-menu/src/client/registry.ts')
}

/**
 * The pinned Host's own menu registry as a classic browser script defining
 * `window.HostMenuRegistry`, or null on a Host without the unified menu. The
 * registry is React-free; its one runtime import, the observable snapshot
 * store, is replaced by an equivalent store because the page cannot load Host
 * modules.
 */
export function menuRegistryScript(): string | null {
  const file = menuRegistryFile()
  if (!fs.existsSync(file)) return null
  const lines = fs.readFileSync(file, 'utf8').split('\n').map(line => line.replace(/\r$/u, ''))
  const imports = lines.filter(line => /^import /u.test(line))
  const store = imports.filter(line => /^import \{ createSnapshotStore \} from '@deepseek-ai\/dsh-client-store'$/u.test(line))
  // Any other runtime import would leave the registry incomplete without failing loudly.
  if (store.length !== 1 || imports.some(line => line !== store[0] && !/^import type /u.test(line))) {
    throw new Error('menu registry imports changed: update the fixture that serves it to the page')
  }
  const source = lines.filter(line => !imports.includes(line)).join('\n')
    // The page loads it as a classic script: no module marker may survive.
    .replace(/^export (?=(?:class|function|const|let|var)\b)/gmu, '')
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } })
  if (/\b(?:export|exports|import)\b[^'"]*$/u.test(outputText)) throw new Error('menu registry still carries a module marker after transpiling')
  return `(() => {
    const createSnapshotStore = (initial) => { let current = initial; const listeners = new Set(); return {
      getSnapshot: () => current, subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
      set(value) { current = value; for (const listener of [...listeners]) listener() } } }
    ${outputText}
    window.HostMenuRegistry = MenuRegistry
  })()`
}

/**
 * Action ids the pinned Host's own packages contribute to the context-menu
 * targets this plugin resolves: `{ 'open-in-app.file': { target, actions } }`.
 */
export function contextMenuActions(): Readonly<Record<string, { target: string; actions: readonly string[] }>> {
  const result: Record<string, { target: string; actions: string[] }> = {}
  const root = path.join(host, 'packages/client')
  for (const file of sources(root)) {
    if (!/[\\/]src[\\/]client[\\/]context-menu[^/\\]*\.tsx?$/u.test(file)) continue
    const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
    const text = (node: ts.Node) => node.getText(source).replace(/['"]/gu, '')
    // An action is an object with an `id` and a `label`, wherever a conditional spread places it.
    const actionId = (node: ts.Node): string | undefined => ts.isObjectLiteralExpression(node) && stringProperty(node, 'id')
      && node.properties.some(property => ts.isPropertyAssignment(property) && text(property.name) === 'label')
      ? stringProperty(node, 'id') : undefined
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node) && node.expression.getText(source).endsWith('.contextMenus.register')
        && node.arguments[0] && ts.isObjectLiteralExpression(node.arguments[0])) {
        const contribution = node.arguments[0]
        const id = stringProperty(contribution, 'id'), target = stringProperty(contribution, 'target')
        if (id && target) {
          const actions = new Set<string>()
          const collect = (child: ts.Node) => {
            const found = actionId(child)
            if (found) actions.add(found)
            ts.forEachChild(child, collect)
          }
          collect(contribution)
          // Rows a contribution builds through a helper (`fileMenu(target, path)`) belong to it as well.
          const referenced = new Set<string>()
          const names = (child: ts.Node) => { if (ts.isIdentifier(child)) referenced.add(child.getText(source)); ts.forEachChild(child, names) }
          names(contribution)
          // Up to the nearest function with a statement block: the one that declares the helpers.
          let scope: ts.Node | undefined = node.parent
          while (scope && !(ts.isFunctionDeclaration(scope) || ts.isArrowFunction(scope)
            || ts.isFunctionExpression(scope) || ts.isMethodDeclaration(scope)) ) scope = scope.parent
          while (scope && !(scope.body && ts.isBlock(scope.body))) scope = scope.parent
          const body = scope?.body
          if (body && ts.isBlock(body)) {
            for (const statement of body.statements) {
              const helpers = ts.isVariableStatement(statement)
                ? statement.declarationList.declarations.filter(declaration => ts.isIdentifier(declaration.name)
                  && referenced.has(declaration.name.getText(source))).map(declaration => declaration.initializer)
                : ts.isFunctionDeclaration(statement) && statement.name && referenced.has(statement.name.getText(source)) ? [statement] : []
              for (const helper of helpers) if (helper) collect(helper)
            }
          }
          result[id] = { target, actions: [...actions] }
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
  }
  return result
}
