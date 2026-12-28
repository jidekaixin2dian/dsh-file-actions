## 0.4.0

### 中文

文件右键菜单适配 DSH 0.4.0，并支持远程执行主机上的工作区文件。

- 适配 DSH 0.4.0-rc.1：`workspaceFiles` 改用 `WorkspaceLocation`（`{ path, hostId? }`），插件按宿主 `typert` 描述符自动识别，旧宿主继续使用路径字符串；桌面文件服务键兼容 `remote:desktopFiles` 与 `remote.desktopFiles`。
- 支持远程执行主机：读取、预览、下载、引用以及宿主菜单行都会带上或保留主机身份；远程目标隐藏「打开」「在编辑器中打开」「打开方式」「在文件夹显示」等本机桌面动作。
- 远程主机限制更小的单次读取上限时，另存为、浏览器预览和缩略图自动缩小分块继续读取；卸载或取消会中止进行中的读取和预览任务。
- 修复资源地址解析（UNC 前缀、POSIX 根、非法编码），并改进菜单主题底色、子菜单渐隐、语言切换和悬停预取。

回归矩阵覆盖 DSH 0.2.2-rc.5、0.2.3-alpha.4、0.3.0-rc.1 与 0.4.0-rc.1。

安装：

```powershell
dsh plugin --profile desktop add https://github.com/jidekaixin2dian/dsh-file-actions/releases/latest/download/dsh-file-actions.tgz
```

### English

File Actions adapts to DSH 0.4.0 and supports workspace files on remote execution hosts.

- DSH 0.4.0-rc.1 support: `workspaceFiles` now uses `WorkspaceLocation` (`{ path, hostId? }`); the plugin detects it from the Host's `typert` descriptor, while earlier Hosts keep plain path strings. The desktop files service key accepts `remote:desktopFiles` as well as `remote.desktopFiles`.
- Remote execution host support: reads, previews, downloads, references and Host menu rows carry or preserve the host identity; remote targets hide local desktop actions such as open, open with and reveal.
- When a remote host enforces a smaller per-read cap, Save as, browser preview and thumbnails shrink the chunk size and keep reading; unloading or cancelling aborts in-flight reads and preview work.
- Fix resource address parsing (UNC prefixes, POSIX roots, malformed encodings), and improve menu theme backgrounds, submenu fades, language switching and hover prewarm.

The regression matrix covers DSH 0.2.2-rc.5, 0.2.3-alpha.4, 0.3.0-rc.1 and 0.4.0-rc.1.

Install:

```powershell
dsh plugin --profile desktop add https://github.com/jidekaixin2dian/dsh-file-actions/releases/latest/download/dsh-file-actions.tgz
```
