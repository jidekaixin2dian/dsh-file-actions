import fs from 'node:fs'
import path from 'node:path'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { chromium } from '@playwright/test'
import { listenSafe } from '../server.ts'
import {
  contextMenuActions, menuRegistryScript, menuTimeoutIsGetter, remoteMethods,
  remoteServiceSeparator, workspaceFilesLocationMode,
} from './host-contract.ts'

/** One modeled Host row: `[id, label, extra]`; `extra.children` nests the same shape. */
export type HostRow = [id: string, label: string, extra?: { icon?: unknown; danger?: boolean; children?: HostRow[] }]
export type HostContribution = { id: string; target: string; order: number; actions: HostRow[] }

/**
 * The Host's own rows for the four menu targets this plugin resolves, with the
 * ids and labels its packages declare. The contract spec checks this table
 * against the pinned Host's source, so a renamed action fails there first.
 */
export const HOST_MENU: HostContribution[] = [
  { id: 'open-in-app.file', target: 'file', order: 100, actions: [
    ['sidebar', 'Open in sidebar'], ['float', 'Open in floating panel'], ['reveal', 'Show in folder'],
    ['open', 'Open in WPS PDF', { icon: { key: 'open-in-app.application', src: 'data:image/png;base64,AA==' } }],
    ['copyPath', 'Copy file path'],
  ] },
  { id: 'file-actions.file', target: 'file', order: 200, actions: [['copyImage', 'Copy image'], ['download', 'Download'], ['saveAs', 'Save as…']] },
  { id: 'reference.file', target: 'file', order: 300, actions: [['addToChat', 'Add to chat']] },
  { id: 'file-actions.image', target: 'image', order: 100, actions: [['copy', 'Copy image'], ['download', 'Download'], ['saveAs', 'Save as…']] },
  { id: 'open-in-app.image', target: 'image', order: 200, actions: [['reveal', 'Show in folder']] },
  { id: 'open-in-app.directory', target: 'directory', order: 100, actions: [['reveal', 'Show in folder'], ['copyPath', 'Copy directory path']] },
  { id: 'open-in-app.url', target: 'url', order: 100, actions: [['sidebar', 'Open in sidebar'], ['external', 'Open in default browser'], ['copy', 'Copy link']] },
]

export async function menuFixture(initial: { state?: Record<string, unknown>; apps?: Array<{ id: string; name: string }>; settings?: boolean; storage?: Record<string, string>
  /** Mount the Host's own context-menu service with `HOST_MENU`, unless a table is given. */
  native?: boolean | HostContribution[] } = {}) {
  const client = fs.readFileSync(path.join(process.env.DFA_PROJECT!, 'lib/client.js'), 'utf8')
  // Native file operations and menu rows exist only where the pinned Host
  // declares them, so the page cannot answer something the product's Host lacks.
  const remotes = remoteMethods()
  const remoteShape = { session: remotes.session ?? [], desktopFiles: remotes.desktopFiles ?? null }
  const locationMode = workspaceFilesLocationMode()
  const separator = remoteServiceSeparator()
  const remoteServiceName = `remote${separator}desktopFiles`
  const declaredMenu = contextMenuActions()
  const native = !initial.native ? null : initial.native === true
    // The modeled table covers several Host lines; each Host mounts its own share of it.
    ? HOST_MENU.filter(contribution => declaredMenu[contribution.id]).map(contribution => ({ ...contribution,
      actions: contribution.actions.filter(([id]) => declaredMenu[contribution.id]!.actions.includes(id)) }))
    : initial.native
  const hostMenu = native ? menuRegistryScript() : null
  if (native && !hostMenu) throw new Error('This pinned Host has no unified context menu')
  let settingsBoot = ''
  if (initial.settings) {
    const build = createRequire(fs.realpathSync(path.join(process.cwd(), 'node_modules/tsx/package.json')))('esbuild').buildSync
    const rendererRequire = createRequire(path.join(process.cwd(), 'packages/client/ui-renderer/package.json'))
    settingsBoot = build({ stdin: { contents: `
      import React from ${JSON.stringify(rendererRequire.resolve('react'))};
      import {createRoot} from ${JSON.stringify(rendererRequire.resolve('react-dom/client'))};
      window.React = React; window.settingsSections = [];
      window.slotDeclared = new Set(['settings.section']);
      const root = createRoot(document.getElementById('settings'));
      window.slots = { inject(_name, fn) {return fn()}, register(meta, Component) {
        if (!window.slotDeclared.has(meta.name)) throw new Error('slot "' + meta.name + '" is not declared');
        if (meta.name === 'settings.section.icon') {
          const button = document.querySelector('#settings-nav button[data-section-id="' + meta.id + '"]');
          if (!button) return () => {};
          const host = document.createElement('span');
          button.prepend(host);
          const iconRoot = createRoot(host);
          iconRoot.render(React.createElement(Component, { size: 16, active: false }));
          return () => {iconRoot.render(null); host.remove()};
        }
        window.settingsSections.push(meta);
        const button = document.createElement('button');
        button.dataset.sectionId = meta.id;
        button.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" /></svg><span></span>';
        button.querySelector('span').textContent = typeof meta.label === 'function' ? meta.label() : meta.label;
        document.getElementById('settings-nav').appendChild(button);
        root.render(React.createElement(Component));
        return () => {button.remove();root.render(null); window.settingsSections = window.settingsSections.filter(item => item !== meta)};
      }};
    `, resolveDir: process.cwd() }, bundle: true, write: false, format: 'iife', platform: 'browser', logLevel: 'silent' }).outputFiles[0].text
  }

  const server = createServer((req, res) => {
    if (req.url === '/client.js') { res.setHeader('content-type', 'text/javascript'); res.end(client); return }
    if (req.url === '/icon.svg') { res.setHeader('content-type', 'image/svg+xml'); res.end(fs.readFileSync(path.join(process.env.DFA_PROJECT!, 'icon.svg'))); return }
    if (req.url === '/poster.mp4') { res.setHeader('content-type', 'video/mp4'); res.end(fs.readFileSync(path.join(process.env.DFA_PROJECT!, 'host-tests/fixtures/poster.mp4'))); return }
    res.setHeader('content-type', 'text/html; charset=utf-8')
    res.end(`<!doctype html><html lang="en" style="font-size:16px;color-scheme:dark"><head><meta charset="utf-8">
      <style>body{font:16px system-ui;background:#181818;color:#eee;padding:28px}button,code,a{margin:8px}
      .controls{display:flex;flex-wrap:wrap;max-width:500px}</style></head><body>
      <div class="controls"><button id="note" data-file-actions-path="note.txt">note.txt</button>
      <button id="image" data-file-actions-path="image.svg">image.svg</button>
      <button id="image2" data-file-actions-path="image2.svg">image2.svg</button>
      <button id="missing" data-file-actions-path="missing.txt">missing.txt</button>
      <code id="guess" tabindex="0">guess.txt</code><code id="nested" tabindex="0">docs/HANDOFF.md</code><span id="prose">missing-prose.txt</span>
      <span id="plain" tabindex="0">plain.txt</span>
      <code id="reference" tabindex="0">note.txt</code>
      <pre><code id="fenced">fenced-only.txt</code></pre>
      <a id="link" href="https://example.com/docs">Documentation</a>
      <div id="preview" data-textpreview-url="dsh-resource://file/session/other/notes.txt"><span data-textpreview-path>notes.txt</span></div>
      <button id="sub" data-file-actions-path="./sub">sub</button>
      <div id="tree-row" class="row" role="button" title="C:/workspace/note.txt">note.txt</div>
      <div id="changed-card" data-changed-files data-single="true"><button id="changed-header" aria-describedby="changed-desc" aria-label="查看 note.txt 的改动"><span>已编辑 note.txt</span></button><span id="changed-desc" hidden>C:/workspace/changed-report.md</span></div>
      <div id="changed-multi" data-changed-files><button id="changed-row" aria-describedby="changed-row-desc" aria-label="查看 data.csv 的改动"><span>data.csv</span></button><span id="changed-row-desc" hidden>C:/workspace/changed-data.csv</span></div>
      <div id="changed-preview" data-changes-hover-preview><span data-changes-preview-path>C:/workspace/changed-report.md</span></div>
      <button id="media-image" type="button"><img id="media-img" src="/api/file?path=C%3A%5Cworkspace%5Cmedia-report.png" alt="media-report.png"></button></div>
      ${initial.settings ? '<section role="dialog" aria-label="Settings fixture"><nav id="settings-nav"><button id="other-section"><svg width="16" height="16"><circle cx="8" cy="8" r="6" /></svg><span>Other settings</span></button></nav><div id="settings"></div></section>' : '<div id="settings"></div>'}<script>${settingsBoot.replaceAll('</script', '<\/script')}</script>
      <script>window.__ModuleLoader__={load(def){window.plugin=def.factory(name=>{if(name==='react')return window.React;throw Error(name)})}};</script>
      ${hostMenu ? `<script>${hostMenu}</script>` : ''}
      <script src="/client.js"></script><script>
      window.state={missing:true,apps:'ready',delayApps:false,delayThumb:false};
      window.calls={opens:[],apps:0,stats:0,paths:[]}; window.lastPrevented=null;
      // Native file operations exist only where the pinned Host declares them
      // (remoteShape). A call to a method the Host removed is a TypeError here,
      // exactly as it is in the product.
      const remoteShape=${JSON.stringify(remoteShape)};
      const declared=(methods,names)=>Object.fromEntries(names.filter(name=>name in methods).map(name=>[name,methods[name]]));
      const openNative=async request=>{calls.opens.push(request);return {ok:true,value:{opened:true}}};
      const queryApplications=async request=>{calls.apps++;(calls.appsPaths??=[]).push(request&&request.path);if(state.delayApps)await new Promise(r=>window.releaseApps=r);
        return state.apps==='failed'?{ok:false,error:{code:'gateway/internal'}}:{ok:true,value:state.apps==='empty'?[]:apps}};
      const desktopFiles=remoteShape.desktopFiles?declared({open:openNative,applications:queryApplications,
        canOpen:async()=>({ok:true,value:state.desktop!==false})},remoteShape.desktopFiles):undefined;
      ${native ? `
      if(!window.HostMenuRegistry)throw new Error('the Host menu registry script did not load');
      // The Host's context-menu service over its real registry. Each modeled row
      // records the target it was resolved for and, when chosen, that it ran.
      const hostNotices=window.hostNotices=[];
      const registry=new window.HostMenuRegistry(text=>hostNotices.push({text,failure:true}),${menuTimeoutIsGetter() ? '() => state.menuTimeoutMs' : 'undefined'});
      window.hostMenu={register:input=>registry.register(input),resolve:target=>registry.resolve(target),
        notify:(text,success)=>hostNotices.push({text,success})};
      const hostRow=([id,label,extra],path)=>({id,label,...(extra||{}),disabled:state.hostMenuDisabled===true,
        ...(extra&&extra.children?{children:extra.children.map(child=>hostRow(child,path+'/'+id))}:{}),
        run:()=>{(calls.hostActions??=[]).push(path+'/'+id);hostMenu.notify('host: '+id,true)}});
      for(const contribution of ${JSON.stringify(native)}) hostMenu.register({
        id:contribution.id,target:contribution.target,order:contribution.order,
        resolve:async(value,signal)=>{
          signal?.addEventListener('abort',()=>{calls.hostAborted=(calls.hostAborted||0)+1},{once:true});
          (calls.hostTargets??=[]).push({id:contribution.id,kind:contribution.target,value});
          // Releasing answers every provider still waiting, as one Host answer would.
          if(state.delayHostMenu)await new Promise(release=>{(window.hostMenuWaiters??=[]).push(release);
            window.releaseHostMenu=()=>window.hostMenuWaiters.splice(0).forEach(fn=>fn())});
          if(state.hostMenuFailed)throw new Error('host provider failed');
          return contribution.actions.map(action=>hostRow(action,contribution.id));
        }});` : ''}
      // Success toasts hide after 1.8s; a runner stall can outlive that window,
      // so record every toast text as it appears and assert against the log.
      window.toastLog=[];
      new MutationObserver(()=>{const el=document.querySelector('.dfa-toast');const text=el&&el.textContent;if(text&&!window.toastLog.includes(text))window.toastLog.push(text)}).observe(document.body,{childList:true,subtree:true,characterData:true});
      document.addEventListener('contextmenu',e=>window.lastPrevented=e.defaultPrevented);
      window.apps=[{id:'player',name:'Media Player'},{id:'code',name:'Visual Studio Code'},
        {id:'notepad',name:'Notepad',default:true},...Array.from({length:7},(_,i)=>({id:'other'+i,name:'Other '+i}))];
      Object.assign(window.state, ${JSON.stringify(initial.state || {})});
      if (${JSON.stringify(Boolean(initial.apps))}) window.apps=${JSON.stringify(initial.apps || [])};
      if(!sessionStorage.getItem('dfa-fixture-seeded')){for(const [key,value] of Object.entries(${JSON.stringify(initial.storage || {})}))localStorage.setItem(key,value);sessionStorage.setItem('dfa-fixture-seeded','1')}
      window.uiLanguage="en";
      const draftInput = {
        state: { getSnapshot: () => ({ phase: state.draftPhase || 'plain' }) },
        actions: { captureInsertion: () => ({ start: 4, end: 8, draftRev: state.draftRev || 1 }) },
        insertQuote: (text, summary) => { (calls.quotes ??= []).push({ text, summary }); return true },
        addReferences: refs => { (calls.references ??= []).push(...refs); return true },
        focus: () => { calls.draftFocused = true },
      };
      const draftScope = { get: key => key === 'conversation' ? { input: { for: () => draftInput } } : undefined };
      const locationMode=${JSON.stringify(locationMode)};
      const remoteServiceName=${JSON.stringify(remoteServiceName)};
      const typert=${locationMode ? "{remotes:{get:ep=>ep==='workspaceFiles/stat'?{parameters:[{name:'workspaceFileScope'},{name:'location',codec:{jsonSchema:{type:'object'}}}]}:undefined}}" : 'undefined'};
      const isAbsolutePath=p=>typeof p==='string'&&(p.startsWith('/')||p.charCodeAt(0)===92||(/^[A-Za-z]:/.test(p)&&(p[2]==='/'||p.charCodeAt(2)===92)));
      const validLocation=arg=>locationMode
        ?Boolean(arg)&&typeof arg==='object'&&!Array.isArray(arg)&&typeof arg.path==='string'&&isAbsolutePath(arg.path)&&(arg.hostId===undefined||(typeof arg.hostId==='string'&&arg.hostId.length>0))
        :typeof arg==='string';
      const noteRequest=(id,arg)=>{(calls.requests??=[]).push(locationMode?{id,...arg}:{id,path:arg})};
      window.fixtureRoot=id=>{
        const snapshot=ctx.sessions.list.getSnapshot();
        const values=snapshot.projectionsBySession?.[id]?.values;
        const host=values?.workingDirectoryHost;
        if(host&&typeof host==='object'&&typeof host.cwd==='string'&&host.cwd)return host.cwd;
        return values?.workingDirectory||snapshot.byId[id]?.cwd||'/workspace';
      };
      window.fixturePath=(id,path)=>/^[A-Za-z]:/u.test(path)||path.startsWith('/')||path.charCodeAt(0)===92
        ?path:fixtureRoot(id)+'/'+(path.startsWith('./')?path.slice(2):path);
      window.fixtureInputPath=arg=>typeof arg==='string'?arg:(arg&&typeof arg==='object'&&typeof arg.path==='string'?arg.path:'');
      window.ctx={get(name){
        if(name==='slots')return window.slots;
        if(name==='typert')return typert;
        if(name==='contextMenus')return window.hostMenu;
        if(name===remoteServiceName)return desktopFiles;
        return undefined;
      },effect(fn){window.cleanup=fn()},sessions:{
        scope:id=>state.draft&&id==='active'?draftScope:undefined,list:{getSnapshot:()=>({byId:{
        active:{id:'active',cwd:'/workspace',retainedBy:{mainView:state.switchToOther?0:1}},
        other:{id:'other',cwd:'/other',retainedBy:{mainView:state.switchToOther?1:0}}},
        projectionsBySession:{active:{values:{workingDirectory:state.workingDirectory,workingDirectoryHost:state.workingDirectoryHost}}}})}},remote:{
        session:declared({openWorkspacePath:openNative,workspacePathApplications:queryApplications},remoteShape.session),
        ...(desktopFiles?{desktopFiles}:{}),
        workspaceFiles:{stat:async(id,arg)=>{
          calls.stats++;
          if(!validLocation(arg))return {ok:false,error:{code:'gateway/bad-request'}};
          noteRequest(id,arg);
          const raw=fixtureInputPath(arg);
          const path=locationMode?raw:fixturePath(id,raw);
          calls.paths.push(path);
          if(state.exists!==undefined){const live=Array.isArray(state.exists)?state.exists:[state.exists];if(!live.includes(path))return {ok:false,error:{code:'workspace-file/not-found'}}}
          if((path.endsWith('missing.txt')&&state.missing)||path.endsWith('missing-prose.txt'))
            return {ok:false,error:{code:'workspace-file/not-found'}};
          return {ok:true,value:{absolutePath:path,bytes:32,version:'v1'}}},
          list:async(id,arg,signal)=>{
            if(!validLocation(arg))return {ok:false,error:{code:'gateway/bad-request'}};
            noteRequest(id,arg);
            const raw=fixtureInputPath(arg);
            const root=fixtureRoot(id);
            const path=locationMode?raw:(raw==='.'?root:fixturePath(id,raw));
            calls.lists=(calls.lists||0)+1;
            if(state.failListOnce&&path==='/workspace'){state.failListOnce=false;return {ok:false,error:{code:'gateway/internal'}}}
            if(state.delayList&&path==='/workspace')await new Promise((resolve,reject)=>{
              window.releaseList=resolve;
              signal?.addEventListener('abort',()=>{state.listAborted=true;reject(new Error('aborted'))},{once:true});
            });
            return state.dirs&&state.dirs[path]
              ?{ok:true,value:{path:path===root?'':path.slice(root.length+1),entries:state.dirs[path],truncated:false}}
              :{ok:false,error:{code:'workspace-file/not-found'}}},
          readBytes:async(id,arg,options,signal)=>{
            if(!validLocation(arg))return {ok:false,error:{code:'gateway/bad-request'}};
            noteRequest(id,arg);
            const raw=fixtureInputPath(arg);
            const path=locationMode?raw:fixturePath(id,raw);
            if(state.draft&&path.endsWith('note.txt')){
              if(state.delayRead)await new Promise(resolve=>{
                window.releaseRead=resolve;
                signal?.addEventListener('abort',()=>{state.readAborted=true;resolve()},{once:true});
              });
              return {ok:true,value:{data:new TextEncoder().encode('alpha\\r\\nbeta\\r\\ngamma'),eof:true,version:'v1'}};
            }
            if(state.delayThumb)await new Promise(r=>{const w=window;w.thumbWaiters??=[];
              w.thumbWaiters.push(r);w.releaseThumb=()=>{w.thumbWaiters.splice(0).forEach(fn=>fn())}});
            const marker=path.includes('image2')?'#00ff00':'#ff0000';
            const svg='<svg xmlns="http://www.w3.org/2000/svg" width="40" height="24"><rect width="40" height="24" fill="'+marker+'"/></svg>';
            return {ok:true,value:{data:new TextEncoder().encode(svg),eof:true}}}
        }}};if(window.slots)ctx.locale={language:{getSnapshot:()=>window.uiLanguage}};plugin.apply(ctx);
      // Test hook: whichever native carrier the Host declares reports a failed open.
      window.failOpens=()=>{const fail=async request=>{calls.opens.push(request);return {ok:false}};
        if(ctx.remote.session.openWorkspacePath)ctx.remote.session.openWorkspacePath=fail;
        if(ctx.remote.desktopFiles)ctx.remote.desktopFiles.open=fail};
      </script></body></html>`)
  })
  await listenSafe(server)
  const browser = await chromium.launch(process.platform === 'win32' ? { channel: 'msedge', headless: true } : { headless: true })
  const page = await browser.newPage({ locale: 'en-US', viewport: { width: 1100, height: 850 } })
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  // Park away from fixture controls before navigation: Chromium may emit a
  // pointerover during the first paint, which would warm a supposedly cold case.
  await page.mouse.move(1090, 840)
  try { await page.goto(`http://127.0.0.1:${(server.address() as any).port}/`) }
  catch (error) { await browser.close(); await new Promise<void>(resolve => server.close(() => resolve())); throw error }
  return { page, errors, async dispose() { await browser.close(); await new Promise<void>(resolve => server.close(() => resolve())) } }
}
