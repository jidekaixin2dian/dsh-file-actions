# Changelog

## 0.4.0 — 2026-12-29

### 中文

- 支持 DSH **0.4.0-rc.1**。`workspaceFiles` 的 `stat` / `list` / `readBytes` 改为接收 `WorkspaceLocation`（`{ path, hostId? }`）；插件通过宿主的 `typert` 描述符识别协议，把目标解析为绝对路径后调用，旧宿主继续传路径字符串。桌面文件服务键同时兼容 `remote:desktopFiles` 与旧的 `remote.desktopFiles`。
- 支持远程执行主机：从 `dsh-resource://file/session/...?host=<hostId>` 保留主机身份，读取、预览、下载、引用和宿主自己的菜单行都指向对应主机。远程目标会隐藏「打开」「在编辑器中打开」「打开方式」「在文件夹显示」等本机桌面动作，避免把远程路径交给本机。
- 远程主机限制更小的单次读取上限时，另存为、浏览器预览和缩略图自动缩小分块继续读取，不再整体失败。卸载或取消操作会中止进行中的读取和预览任务（含视频缩略图解码）。
- 资源地址解析遵循 DSH 的文件地址规则：`dsh-resource://file/absolute` 保留 UNC 前缀与 POSIX 根，非法编码不会被误解析。
- 菜单和引用预览的深浅主题背景、子菜单渐隐保持一致；关闭菜单或预览时清理待执行的动画帧和对象 URL。切换界面语言后，新打开的菜单立即生效；悬停预取不再读取布局位置并合并连续事件。
- 持续回归覆盖 DSH 0.2.2-rc.5、0.2.3-alpha.4、0.3.0-rc.1 和 0.4.0-rc.1；宿主套件按固定宿主源码验证 `WorkspaceLocation` 与真实目录列表。

### English

- Support DSH **0.4.0-rc.1**. `workspaceFiles` `stat` / `list` / `readBytes` now accept a `WorkspaceLocation` (`{ path, hostId? }`). The plugin detects the protocol from the Host's `typert` descriptor and resolves targets to absolute paths before calling; earlier Hosts keep plain path strings. The desktop files service key accepts `remote:desktopFiles` as well as the earlier `remote.desktopFiles`.
- Support remote execution hosts: a `dsh-resource://file/session/...?host=<hostId>` address keeps its host identity, and reads, previews, downloads, references and the Host's own menu rows target that host. Remote targets hide local desktop actions (open, open in editor, open with, reveal) so a remote path is never handed to the local desktop.
- When a remote host enforces a smaller per-read cap, Save as, browser preview and thumbnails shrink the chunk size and keep reading instead of failing. Unloading or cancelling aborts in-flight reads and preview work, including video thumbnail decoding.
- Resource address parsing follows DSH's file address rules: `dsh-resource://file/absolute` retains UNC prefixes and POSIX roots, and malformed encodings are no longer misread.
- Menu and reference preview backgrounds and submenu fades stay consistent across light and dark themes; closing a menu or preview clears pending animation frames and object URLs. Interface language switches apply to the next menu without a reload; hover prewarm avoids layout reads and coalesces consecutive events.
- Continuous checks cover DSH 0.2.2-rc.5, 0.2.3-alpha.4, 0.3.0-rc.1 and 0.4.0-rc.1; the host suite verifies `WorkspaceLocation` and a real directory listing against the pinned Host source.

## 0.3.0 — 2026-12-13

### 中文

- 修复 DSH 0.2.3-alpha.3 及更新版本上「打开文件」「在编辑器中打开」「打开方式」消失，打开与定位无效的问题。DSH 把原生文件操作移到了新接口，插件现在按当前宿主实际提供的接口调用，旧宿主不受影响。
- DSH 0.2.2 起，右键菜单并入 DSH 自己的操作：「在侧边栏打开」「在浮窗中打开」「使用默认应用打开」「在文件夹显示」「下载」「另存为…」，0.2.3-alpha.4 起还有「添加到对话」。与插件原有行含义相同的只保留一条，不再重复；「引用片段到输入框」插入的是引用行，与「添加到对话」不是一回事，两者并存。
- 带行号的引用选「在侧边栏打开」，侧栏直接停在引用的那一行。
- 默认应用正好是推荐编辑器时，不再出现两条打开同一应用的行。
- 菜单会先等 DSH 的行一小会儿（至多 120 毫秒），常规情况下打开即是完整菜单，不再先出一版再补上两行。DSH 较慢或查询失败时，插件自己的行照常先出；关闭菜单会取消未完成的查询。
- 持续回归覆盖 DSH 0.2.2-rc.5、0.2.3-alpha.4 和 0.3.0-rc.1。宿主套件改为读取宿主源码里声明的接口和菜单项，接口再次迁移会在发布前报错。

### English

- Fix Open file, Open in editor and Open with disappearing, with open and reveal doing nothing, on DSH 0.2.3-alpha.3 and newer. The Host moved its native file operations to a new interface; the plugin now calls whichever interface the current Host provides, and earlier hosts are unaffected.
- On DSH 0.2.2 and newer, the menu includes the Host's own actions: Open in sidebar, Open in floating panel, Open in the default application, Show in folder, Download and Save as, plus Add to chat from 0.2.3-alpha.4. A Host row that means the same as a plugin row takes its place, so nothing appears twice. Quote excerpt in draft inserts the cited lines, which Add to chat does not, so both stay.
- Open in sidebar lands on the cited line when the reference has one.
- When the default application is also the suggested editor, the menu no longer shows two rows that open the same application.
- The menu waits briefly for DSH's rows (at most 120 ms), so it usually opens complete instead of gaining rows a moment later. When DSH is slow or its lookup fails, the plugin's own rows come first as before; closing the menu cancels a lookup in flight.
- Continuous checks cover DSH 0.2.2-rc.5, 0.2.3-alpha.4 and 0.3.0-rc.1. The host suite now reads the interfaces and menu actions the pinned Host declares, so the next move fails before a release.

## 0.2.0 — 2026-12-10

### 中文

- 右键带行号的文件引用，可把指定行、路径和行号加入当前输入框。也可以先「查看引用上下文」，确认后再加入草稿。草稿原有内容会保留。
- 在提供原生文件引用接口的宿主上，右键工作区文件可插入文件引用。DSH 0.2.3-alpha.4 支持这项操作。
- 右侧会话中的文件路径按该会话工作区解析。两个会话有同名文件时，右键会指向正确的文件。
- 项目和反馈入口移到设置页顶部。持续回归覆盖 DSH 0.2.2-rc.5 和 0.2.3-alpha.4，旧宿主可单独运行兼容检查。

### English

- Right-click a file reference with line numbers to quote the cited lines and their source in the active draft. The preview can insert the same quote after you review it. Existing draft text stays in place.
- Right-click a workspace file to insert a file reference on hosts with the native file insertion API. DSH 0.2.3-alpha.4 supports this action.
- File paths in a side conversation resolve in that conversation's workspace, including when the main conversation has a file with the same name.
- Project and feedback links are at the top of settings. Continuous checks cover DSH 0.2.2-rc.5 and 0.2.3-alpha.4. Legacy hosts have an on-demand workflow.

## 0.1.25 — 2026-12-02

### 中文

- 支持 DSH 0.2.3-alpha.3。在文档预览标题上右键，可以直接操作预览所属会话的文件。
- 相对引用由会话文件服务解析。切换工作目录后重新定位文件，文件的首选应用可以从相对引用保存。

### English

- Support DSH 0.2.3-alpha.3. Right-click a document preview title to open file actions in the session that owns the preview.
- Resolve relative references through the session file service. Resolve them again after a working-directory change and save preferred apps from relative references.

## 0.1.24 — 2026-11-21

### 中文

- 兼容验证扩展到 DSH **0.2.2-rc.5**（`9c2670d3`），CI 矩阵同步加入该版本；桌面与 Web 客户端行为保持兼容。
- 视频预览不再被图片的 8 MiB 上限拦掉：56 MB 的 1080p 成片照样出首帧。图片仍是一次
  8 MiB 读；能解码的容器（mp4/m4v/mov/webm/ogv，与浏览器预览同一张清单）按宿主 2 MiB
  的窗口分块读到 64 MiB，缓存里只留解码后的那一帧；mkv/avi 这类容器不再白读——`<video>`
  本来就给不出帧。
- 换到别的文件时中止还在进行的视频读取，不再为一个已经关掉的菜单把整段视频读进内存。
- 没有可用缩略图时，预览块收成一行 34px 的灰字，不再画一块约 120px 的空面板；加载中仍
  保留占位，菜单不会在指针下突然长高。

### English

- Extend verified host compatibility to DSH **0.2.2-rc.5** (`9c2670d3`) and add it to the CI matrix; Desktop and Web client behavior remains compatible.
- A video preview no longer loses to the 8 MiB image cap: a 56 MB 1080p clip still yields its
  first frame. Images keep one 8 MiB read; a decodable container (mp4/m4v/mov/webm/ogv, the same
  list the browser preview trusts) is read in the Host's 2 MiB windows up to 64 MiB, and only the
  decoded frame stays cached. MKV/AVI containers are not read at all: `<video>` yields no frame
  from them, so pulling the whole clip would be pure waste.
- Moving to another file abandons the video read in flight instead of pulling a whole clip into
  memory for a menu that is already gone.
- With nothing to show, the preview block collapses to one 34px line instead of painting a
  ~120px empty panel; loading still reserves the frame so the menu never grows under the pointer.

## 0.1.23 — 2026-11-17

### 中文

- 菜单会话独立管理取消与关闭，替换菜单时结束旧操作，旧菜单的取消不会干扰新菜单。
- 应用关联与预览缓存各自管理失效和释放；卸载后丢弃迟到结果，避免重新激活旧界面或缓存工作。
- 明确引用候选、已核实文件目标与读取结果，拆分预览视图和测试夹具，保留现有菜单交互与零构建安装方式。

### English

- Give each menu session its own cancellation and close lifecycle. Replacing a menu ends its previous operation without letting an old cancellation affect the new menu.
- Give application and preview caches explicit invalidation and disposal ownership; discard late results after unload so old UI or cache work cannot resume.
- Make reference candidates, verified file targets and read results explicit, and separate preview views and test fixtures while preserving menu interactions and installation without a build step.

## 0.1.22 — 2026-11-15

- 深路径查找（散文里写成 `docs/x.md`，文件却在更深的目录）不再越界：目录列举与
  文件探测共用同一份 48 次调用、900ms 预算，上一层的子目录数量不会再被放大成整盘
  扫描。
- 同一次查找只在整层扫描完整时才采信：预算用尽、目录列举失败或宿主报错都判为
  「查找未完成，请重试」，既不打开可能错误的同名文件，也不把一次临时故障缓存成
  5 分钟的「找不到」。
- 关闭菜单、切换会话或卸载插件会中止正在进行的查找，`AbortSignal` 一路传到宿主的
  文件 I/O，排队中的路径不再继续 `stat`。
- 聊天里单独的 `预算.xlsx`、`slides.pptx`、`book.epub`、`setup.msix` 这类文件名重新
  可识别：识别与分类共用同一份扩展名清单，不再各维护一套。
- POSIX 路径中的反斜杠是合法文件名字符，不再被当成目录分隔符把
  `/tmp/repo\secret.txt` 认成工作区内的文件；`~/repo/a.txt` 也不再去掉开头的 `~`。
- 指定应用打开后的 1.8 秒提示改用当前菜单的会话与代际判断，不再引用作用域外的变量，
  在定时器里抛 `ReferenceError`。
- 提示条的对比度底色在每次显示时重取（菜单已关闭时仍然可读），连续提示只保留最后一帧
  动画；卸载会清掉提示条、玻璃效果标记和待触发的定时器，卸载之后才返回的动作也不会再
  画出一条新的提示条。
- 大图预览打开后按 Tab 焦点留在对话框内，不再跑到浏览器界面并顺带关掉整个菜单；
  指针打开菜单后第一次按 ↑ 直接选到最后一行。
- 开发文档中的宿主 pin 与 CI 覆盖范围更新为默认 rc.5，并覆盖
  rc.2/rc.3/rc.4/0.2.2-alpha.3/0.2.2-rc.1。
- The nested-path lookup that resolves a prose reference like `docs/x.md` can no longer
  run past its budget: directory expansion and file probes share one 48-call, 900 ms
  budget, so one wide directory level is not multiplied into a full-tree scan.
- A lookup result is trusted only after a level was scanned completely. An exhausted
  budget, a failed directory listing or a Host error now report "Search stopped early;
  try again" instead of opening a possibly wrong same-named file, and a transient
  failure is no longer cached as a five-minute miss.
- Closing the menu, switching sessions or unloading the plugin aborts the running
  lookup; the `AbortSignal` reaches the Host file I/O, so queued paths stop issuing
  `stat` calls.
- Bare filenames such as `预算.xlsx`, `slides.pptx`, `book.epub` or `setup.msix` are
  recognised in chat text again: detection and classification now share one extension
  inventory instead of keeping two lists.
- A backslash in a POSIX path is a legal filename character, so `/tmp/repo\secret.txt`
  is no longer treated as workspace content; a `~/repo/a.txt` reference keeps its `~`.
- The 1.8 s hint after opening a specific application now asks the current menu whether
  it is still live instead of referencing an out-of-scope variable and throwing a
  `ReferenceError` inside the timer.
- The toast re-reads its contrast floor on every show (it stays readable after the menu
  closed) and keeps a single fade-in frame; unloading removes the toast, the glass
  marker and pending timers, and an action that settles after unload can no longer
  paint a new toast.
- Tab keeps focus inside the full-size image dialog instead of leaving for the browser
  chrome and closing the whole menu, and the first ArrowUp on a pointer-opened menu
  selects the last row.
- The development notes now pin rc.5 as the default Host and list the CI coverage
  (rc.2/rc.3/rc.4/rc.5/0.2.2-alpha.3/0.2.2-rc.1).

## 0.1.21 — 2026-11-10

- 菜单、子菜单与提示条接入壁纸插件的玻璃效果：只在它的浮层玻璃门
  （`body[data-we-glass-floaters]`）打开时生效，模糊与透明度沿用它写出的
  `--we-floaters-*` 变量，底色仍用插件自己按主题算出的可读性底，深色主题实测
  8.0:1、浅色 14.9:1；设置页新增「玻璃效果」开关，系统开启「减少透明度」时自动
  退回不透明。
- Glass surfaces for the menu, submenu and toast, driven by the wallpaper plugin's
  floating-glass gate (`body[data-we-glass-floaters]`): its `--we-floaters-*` values
  supply blur and alpha while this plugin keeps its own theme-derived floor — 8.0:1
  measured in dark and 14.9:1 in light. A new "Glass effect" setting can switch it
  off, and system-level reduced transparency falls back to an opaque surface.
- 相对路径找不到时向下查找：散文里常写 `docs/x.md` 而文件在更深的子目录，现在会
  逐层（最多 3 层）并行探测，命中即停，最多 48 次 stat、900ms 预算，只接受唯一命中；
  命中缓存 60s、未命中 5 分钟，缓存上限 200 条。
- Resolve a relative reference that only exists deeper in the tree: walk up to three
  levels in parallel batches, stop at the first matching level, cap at 48 stats and a
  900 ms budget, and accept only a single match. Hits are cached for 60 s, misses for
  5 minutes, with a 200-entry ceiling.
- 指定应用打开没有真正拉起程序时给出提示：宿主在 shell 接受请求时就返回成功，因此
  点击后 1.8 秒若焦点仍在本页，提示「已请求打开；若没有窗口出现，可能是该应用启动
  失败或被系统拦截」，连续点击只保留最后一次。
- Say something when a specific-application open does not actually raise a window: the
  Host reports success as soon as the shell accepts the request, so 1.8 s after the
  click a still-focused page raises a hint instead of a silent no-op. Repeated clicks
  keep only the latest hint.
- 文件类型扩展：新增脚本、表格、幻灯片、矢量图、Notebook、数据库、电子书七类，
  各有独立图标与色相；补齐 wps/et/dps、msix/appx/scr/sys、vbs/reg/inf/psd1 等扩展名，
  修复 `.exe` 一直在用兜底图标的问题；「在浏览器中打开」只对 Chromium 真能解码的
  图片格式开放，避免打开一张破图。
- More file kinds: scripts, spreadsheets, slides, vector graphics, notebooks,
  databases and e-books now each have their own glyph and hue; extensions such as
  wps/et/dps, msix/appx/scr/sys and vbs/reg/inf/psd1 are recognised, `.exe` no longer
  falls back to the generic glyph, and "Open in browser" is limited to the image
  formats Chromium can actually decode.
## 0.1.20 — 2026-11-06

- 修复右键「已编辑 …」文件变更卡片无反应：卡片每行的已解析路径由宿主写在
  `aria-describedby` 指向的隐藏节点里，直接读取即可，不解析本地化按钮文案；
  悬停差异预览则读 `data-changes-preview-path`。
- Fix the dead right-click on "edited …" changed-file cards: each row's
  resolved path is published by the host in the hidden `aria-describedby`
  target, so read that instead of parsing localized labels; the hover diff
  preview exposes `data-changes-preview-path`.
- 修复右键指向图片的 Markdown 链接无反应：宿主把图片渲染成自带预览按钮而非
  `<a href>`，现从内部 `<img>` 的 `/api/file?path=…` 文件路由 URL 解析出绝对
  路径（issue #16、#17）。
- Fix the dead right-click on Markdown links pointing at images: the host
  renders them as its own preview button rather than `<a href>`; the absolute
  path is now recovered from the inner `<img>`'s `/api/file?path=…` file-route
  URL (issues #16, #17).

- 设置页导航图标迁移到官方 `settings.section.icon` 槽位（DSH 0.2.2 新增，按分区 id
  匹配），插件卸载后还原默认图标；未声明该槽位的宿主（rc.2–rc.5）自动回退到原有
  DOM 装饰方式，行为不变。
- Migrate the settings navigation icon to the official `settings.section.icon`
  slot (new in DSH 0.2.2, matched by section id) with clean unregistration;
  hosts that do not declare the slot (rc.2–rc.5) keep the previous DOM
  decoration fallback unchanged.
- 兼容验证扩展到 DSH 0.2.2-alpha.3 与 0.2.2-rc.1：0.2.2 系列引入统一右键菜单等
  客户端变化，43 项宿主套件在两档宿主全部通过，右键菜单共存无冲突；rc.5 仍是
  默认固定宿主，保留 rc.2–rc.4 回归。
- Extend verified host coverage to DSH 0.2.2-alpha.3 and 0.2.2-rc.1. The 0.2.2
  line introduces a unified context menu and other client changes; the 43-item
  host suite passes on both hosts with the right-click behavior coexisting, and
  rc.5 stays the default pinned host with rc.2–rc.4 retained.
- 「在浏览器中打开」的非活动内容窗口收紧 sandbox：媒体、图片与纯文本不再授予
  `allow-scripts`，仅内置 PDF 查看器保留脚本上下文；opaque origin 不变。
- Tighten the browser-preview sandbox for non-active content: media, images and
  plain text no longer get `allow-scripts`; only the built-in PDF viewer keeps a
  scripting context. The opaque origin is unchanged.
- 宿主套件加固：全局测试超时与重量级 runtime 用例超时上调，toast 断言改为对
  事件记录轮询——Windows CI runner 停顿不再被误判为失败；断言语义不变。
- Harden the host suite: longer global and heavy-runtime-test budgets, and toast
  assertions that poll a recorded log, so stalled Windows CI runners no longer
  read as failures; assertions are unchanged.

## 0.1.19 — 2026-10-31

- 设置页新增中英文「项目与反馈」区域，可打开 File Actions GitHub 项目或新建反馈。
- Add bilingual project and issue links to the settings page.
- 设置下拉框改为统一圆角选项面板：选中勾、悬停高亮、箭头旋转与双向开合动画；支持键盘选择、Esc/外部点击收起、屏幕边缘避让和减少动画偏好。
- Style settings dropdown panels and animate opening and closing, with keyboard navigation, dismissal, viewport positioning and reduced-motion support.
- 优化设置页分组、紧凑行布局与亮暗/窄屏适配；侧栏缩短为「文件操作 / File Actions」，保留详情中英文全名，新增文件与指针图标。
- Refine settings layout and theme support, shorten the sidebar label, and add a file-and-pointer icon while retaining the full bilingual detail name.
- 新增原生设置侧栏入口：首选应用查看/取消/清除、完整/精简菜单、引用前后文范围，以及关联应用缓存清理；沿用原有首选应用数据，默认行为保持不变。
- 设置按当前客户端保存，存储失败保留旧值并提示；缓存清理隔离尚未完成的旧查询，卸载时注销入口。菜单与页面内容保留原生 DOM，仅使用宿主 React 作为设置槽的挂载适配，不新增运行时依赖。

- 新增「查看引用上下文」：只读行号预览、高亮引用行与有限前后文；沿用 UTF-8、2 MiB、工作区外明确确认，关闭、切换目标或会话后忽略迟到结果。
- 新增「复制片段及来源」：复制相对路径、行段与原始引用正文；保留内部换行，动态 Markdown 围栏保护代码内容，复制前核对文件版本。
- 中英文详情名称同时保留中文与英文，更新简介；默认兼容验证宿主升级至 DSH rc.5，并保留 rc.2 / rc.3 / rc.4。行列跳转暂缓，rc.5 官方接口仍无位置字段。
- Add read-only reference context and source-attributed excerpt copying. Preserve the existing file access gates and reject stale reads; verify DSH rc.5 while retaining earlier host coverage.

## 0.1.18 — 2026-10-30

- 新增「复制引用行」：带行号的文本引用可复制对应整行或行段；保留原始内部换行，沿用 UTF-8、2 MiB 与工作区外确认限制；超出文件范围时拒绝复制。
- 修复应用搜索框的光标按键与输入法确认、后台关联更新丢失搜索状态、键盘重复打开遗留菜单、绝对引用缺少相对路径复制，以及点击大图连带关闭菜单。
- Add **Copy referenced lines**, with the existing text-copy limits and explicit errors for invalid locations. Preserve application search state during validation and fix keyboard editing, duplicate menus, relative paths and preview dismissal.

## 0.1.17 — 2026-10-28

- 发布与更新维护：明确 npm 安装、GitHub 来源迁移、市场检测与重启步骤；保留既有运行时行为。
- 固定并验证 DSH 0.2.1-rc.4，同时保留较旧宿主回归。


## 0.1.16 — 2026-10-26

- 重整中英文 README：安装更新优先，保留兼容与权限边界，开发说明移入独立文档。
- Refresh Chinese/English documentation and installation guidance; runtime behavior is unchanged.
- 明确市场与 npm 更新入口，指定公开截图，收起首页维护流程。


## 0.1.15 — 2026-10-25

- 审查修复：工作区外复制在确认不可用或异常时拒绝读取；无效 UTF-8 不再静默替换后报告成功；分块下载核对版本、路径、偏移和大小，读取期间变化会中止。
- HTML/SVG 默认静态预览，关闭脚本与外部资源；可信内容可显式启用脚本与联网，同时保留 opaque-origin sandbox。
- 修复 Blob 缩略图缓存按 URL 长度计费的问题，改按实际字节控制 16 MiB 预算；修复应用筛选后的悬停/键盘索引，补齐相对行号引用、点文件、Dockerfile 和 UNC 链接识别。
- 持久化关联缓存先展示、后台校验；失效关联不再继续启动，打开失败清缓存但不重放动作。
- 声明最低宿主 `engines.dsh >=0.2.1-rc.2`；默认宿主 pin 更新到 rc.3，保留 rc.2 验证；CI 两系统均测这两个版本。浏览器 fixture 使用安全端口范围，避免随机命中 Chromium 禁用端口。
- npm 发布要求从同一版本 tag 调度，tag 已合入 main 且四项 Validation 检查成功；调度 ref/SHA 与源码一致，校验并直接发布同一份 GitHub Release 归档。

- 行内代码视为显式引用：聊天里蓝色文件名冷右键（不先悬停）就能打开菜单；`pre` 代码块内仍按猜测处理。
- 关联应用查询失败时不再渲染「应用查询失败，点击重试」死行，也不再留永远灰着的编辑器占位。宿主枚举应用时只要碰到一个坏掉的系统关联就会整批抛错（典型是卸载残留的 ProgID，如没有 `shell\open\command` 的 `XIUXIU`），此时菜单只保留能用的动作，下一次右键自动重试；查询进行中仍保留占位行，避免下方行跳动。
- 关联应用查询提速：悬停即预取、按扩展名做 in-flight 去重、成功结果缓存 10 分钟（空结果 15 秒）、超时 8 秒改为 6 秒。
- 菜单跟随滚动按行位移精确平移，不再因重新计算落点触发边缘夹紧而漂移。
- 类型与图标补齐到 20 类（code / data / subtitle / font / design / model / disk / exec / video / audio 等），24 格图标按类着色。
- 视频读首帧做预览缩略图（取片长 10%，封顶 3 秒，限 8 MB）。
- 「首选应用」的星标从 `★/☆` 文字字形换成同套 24 格矢量图标：未选空心、选中实心蓝，字重与行内其它图标一致（文字字形会跟着页面字体变粗变细）。
- 「打开方式」子菜单首次打开时顶部圆角被粘性表头盖成直角（滚动后顶部遮罩淡出表头才显得圆）；菜单改为把子元素裁剪进圆角盒，首开即圆角。
- 浮窗跟随与尺寸：滚动时菜单按行位移滑行，子菜单不再被关掉而是跟着自己那一行走（偏移用 `offsetLeft/offsetTop` 捕获，入场动画期间也不会漂 2–6px，滚动跟走用 rAF 合并）；定位距指针 2px，两边按余量取较宽的一侧并把高度封顶到该侧余量（菜单 `min(余量, 74vh, 520px)`，子菜单 `min(余量, 56vh, 400px)`）——装不下时在面板内部滚动，不再夹紧回来盖住指针所在行；宽度改为内容自适应并收在 15–26em（子菜单 17–23em）；缩略图 `clamp(76px,15vh,118px)`；入场改为 110ms 缩放淡入。
- 预览不再和文件名行叠在一起：缩略图改成独立的圆角块（`overflow:hidden` + 绝对定位 `object-fit:contain`）。视频首帧 188px 曾溢出 137px 的容器、压在文件名与大小上；`max-height:100%` 在网格里没约束住它。图片与视频走同一套。
- 视觉对齐统一到一条左轴线（菜单边缘内 13px）：预览块、类型图标、行图标、分隔线、页脚分隔线、子菜单表头与搜索框左右缘全部对齐；头部分隔线不再比其它分隔线长。
- 预览可点击看大图：点缩略图弹出遮罩层（Esc / 点图关闭），先于菜单响应 Esc，菜单不关；视频标注为「首帧」并指引用「在浏览器中播放」看完整视频。
- 键盘：Tab / Shift+Tab 在菜单内逐行移动（焦点不再跑出菜单）；大图打开时由遮罩层独占 Esc/Enter/空格。
- 关联应用结果持久化到 localStorage（24 小时、上限 512 KB、按最近使用优先，图标过大自动降级为纯列表）：实测首次枚举 **1820 ms** → 同页再次 **13 ms** → 刷新后 **15 ms**；读入时校验条目，避免脏数据渲染成空行。
- 「另存为…」与「在浏览器中打开」改为分块读取：宿主单次读有 2 MB 上限，超过就报「读取失败」——4.9 MB 的 `成片.mp4` 因此只能失败。实测修复后完整下载 5,087,432 字节；总读取上限 64 MB，超出提示「文件过大」。
- 预览带来源路径守卫：迟到的解码结果只会画到它所属的文件上，切换文件不会再看到上一个文件的图。
- 体积与开销：删除无引用的图标与文案、把「主菜单/子菜单」两套定位逻辑合并为 `fitPanel()`（同时统一了边距与封顶规则）；缩略图缓存从「最多 12 个」改为**按字节封顶 16 MB**（原先最坏可驻留约 96 MB 的对象 URL）。静置开销实测：500 次指针事件 10 ms → 9 ms（约 18 µs/次），滚动跟随偏移不变。
- 字典去重：ZH/EN 的 `kinds` 删除重复的 `video` / `audio`，新增「字典不允许重复键」静态测试。

## 0.1.14 — 2026-10-24

- 图标整套重画（24 格、统一描边）。
- Shift+右键从「让位」改为「页面先处理，无人处理则回退」，不再出现按了没反应。

## 0.1.13 — 2026-10-24

- 渠道对齐：0.1.12 的 GitHub Release 资产早于安全修复（tag 停在 `6aa0b38`），而 npm 0.1.12 已包含修复；自 0.1.13 起两个渠道从同一提交构建。代码与 0.1.12（npm）一致，仅升版本号。
- 发布链：npm 改用 Trusted Publishing（OIDC，无 token、无 OTP），`npm publish --provenance` 附带 SLSA 来源证明。

## 0.1.12 — 2026-10-24

- 「复制文件内容」作用于会话工作区之外的文件时先弹确认框，说明该文件不属于本对话；拒绝则不读取任何字节。工作区内的复制行为不变。缓解聊天文本被注入绝对路径后的诱导复制。
- 移除菜单调试用的 `window.__dfaDebug` 全局对象；错误路径保留 `console.warn`。
- 新增 `npm-publish.yml`：手动触发的 npm 发布 workflow，先跑测试再 `npm publish --provenance`（OIDC 来源证明），action 按 SHA 固定。

## 0.1.11 — 2026-10-24

- 新增 npm 分发渠道，包名保留 `@jidekaixin2dian/dsh-file-actions`，GitHub Release 安装方式继续可用。
- 明确公开发布到官方 npm registry；中英文文档补充 DSH 安装、固定版本与仅下载命令。
- 插件功能与 0.1.10 相同，无新增运行时依赖或构建步骤。

## 0.1.10 — 2026-10-23

- 移除其他产品对标表述；中文显示名改为「文件与链接操作」，保留包名与英文名 File Actions。
- 明确文件引用显示探测状态与可重试错误；猜测路径先验证再接管右键，Shift+右键保留原生菜单。
- 按文件类型保存首选应用；关联列表优先排列首选、系统默认和编辑器，保留全部应用。
- 区分应用查询中、空结果和失败重试，预留菜单行，异步缩略图不再重绘操作区域。
- 字号跟随页面根字号，窄视口约束菜单宽度；修复搜索无结果时键盘仍可能执行隐藏应用的问题。

## 0.1.9

- 插件面板显示中文名与中文简介（`locale/zh.json`、`locale/en.json` 的 `meta.title` / `meta.description`），卡片和详情不再回落到英文 package.json 描述。

## 0.1.8

- 菜单与提示条加一层按主题计算的可读性底：液态玻璃/壁纸主题下文字不再被背景冲淡，玻璃感保留。

## 0.1.7

- 蓝色引用统一：GitHub 等网页链接也走同一个菜单，给「打开链接 / 复制链接 / 复制链接文字」。
- 修掉与 Toolgate 同时安装时的启动报错：两个浏览器 bundle 都在顶层声明 `const factory`，DSH 合并加载时冲突；现在各自隔离作用域，并补了重复加载的回归测试。
- 一并包含 0.1.6 的未发布修复：HTML/SVG 预览改用独立来源的 sandbox 帧、资源地址优先于子元素提示、切换点击时取消过期菜单、缩略图缓存按会话/路径/版本、可复现的真实宿主与浏览器检查。

## 0.1.6

- HTML/SVG 预览与 DSH 页面隔离（sandbox 帧，保留脚本执行），清空 popup opener。
- 保留 POSIX 根与资源地址的 Session 身份；资源地址优先于子元素 title；POSIX 路径区分大小写。
- 取消过期菜单、卸载时回收缩略图 URL、缩略图按会话/路径/版本缓存并拒绝不完整数据。
- 增加可复现的真实宿主/浏览器 CI 与归档安装检查；可选全 Web 工具改用官方 CLI 与自有进程校验。

## 0.1.5

资源链接、带装饰的文件名、字幕与媒体分类。

## 0.1.4

`dsh-resource://` 链接、字幕、视频与音频类型。

## 0.1.3

「打开方式」搜索、滚动渐隐、图片缩略图、市场预览图。

## 0.1.2

菜单视觉重做：文件身份头部、键盘提示、子菜单表头。

## 0.1.1

自审修复：复制上限、焦点与滚动、无扩展名文件。

## 0.1.0

首个版本。
