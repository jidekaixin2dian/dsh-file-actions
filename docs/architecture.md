# File Actions 代码地图

客户端保持一个经典 IIFE 脚本 `lib/client.js`，无需构建。宿主半 `lib/index.js` 只声明身份；打开文件和读取内容继续通过宿主 Remote。DSH 0.4.0 起 Remote 服务键改用冒号分隔，`workspaceFiles` 的路径参数也从字符串改为 `WorkspaceLocation`（`{ path, hostId? }`）；插件按宿主 `typert` 描述符适配，旧宿主保持原样。

```text
candidateFromEvent → locate / probe → VerifiedFileTarget
  → buildMenuModel + 宿主菜单行 → FileMenu → dispatch → Remote / WorkspaceFiles
```

| 单元 | 拥有的职责与状态 |
|---|---|
| 引用解析 / requiresVerification | DOM 载体优先级、路径/行号候选；猜测文本先核实再接管右键 |
| createBridge | 宿主信封与能力缺失的适配；打开、定位和应用查询按方法存在与否选择 `desktopFiles`（兼容 `remote:desktopFiles` 与 `remote.desktopFiles` 服务键）或 `session`；通过 `ctx.get('typert')` 描述符识别 `WorkspaceLocation` 协议，把目标解析成带 `hostId` 的绝对路径位置，旧宿主继续传路径字符串；不渲染菜单 |
| createMenuSession | 当前菜单、请求代际、选中会话与查找取消；旧操作不能影响新菜单 |
| createApplicationCache | 关联应用预取、请求去重、存储、失效和保存计时器 |
| createPreviewCache | 缩略图读取、解码、字节预算与 URL 回收 |
| withNativeActions / NATIVE_ROUTES | 把宿主统一右键菜单（`contextMenus.resolve`）的行并入插件菜单：按动作 id 归位并替换含义相同的插件行，不认识的行留在末尾；含义随场景变化的行（引用片段）保留，宿主行跟随其后；只展示，不执行 |
| nativeMenuTarget | 把核实后的文件目标翻译成宿主菜单目标（file / image / directory / url），引用行号随目标交给侧栏 |
| FileMenu | 菜单、应用子菜单、定位和输入；将预览交给独立视图 |
| createReferencePreview / createLightbox | 各自的 DOM、键盘和销毁；关闭后把焦点交回菜单 |
| dispatch / readTextTarget / readAllBytes | 用户动作、读取确认与版本检查；分块读取用明确 kind 分支；转发 `hostId` 并适配远程更小的读取上限；远程执行主机隐藏打开、编辑器、打开方式与定位等本机桌面动作 |
| draftTarget / addToDraft | 只读当前主视图的 Session 输入框能力和绑定。文件用宿主原生引用，片段复用核实读取并校验草稿选区及版本 |
| start | 连接上述单元、设置控制器与页面事件，在卸载时销毁各拥有者 |

ReferenceCandidate 描述载体中的信息（含资源地址里的 `hostId`），VerifiedFileTarget 携带核实后的 Session、执行主机 `hostId`、绝对路径和版本。查找结果区分 found、missing、ambiguous、incomplete、cancelled；分块读取区分 ok、changed、too-large、failed。宿主服务返回的原始数据不作为菜单状态传播。

单测按引用、动作、菜单模型、设置与展示分组，共用 `test/helpers/client-bundle.js`。浏览器的确定性 Remote 夹具在 `host-tests/fixtures/menu.ts`，按固定宿主源码声明的接口生成（`fixtures/host-contract.ts`）；真实 WorkspaceFiles 用例在 runtime.spec.ts，并入的宿主行在 host-menu.spec.ts 里用宿主自己的 MenuRegistry 检查。验证命令见 [开发与验证](development.md)。
