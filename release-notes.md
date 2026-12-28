## 0.4.0

### 中文

文件右键菜单适配 DSH 0.4.0，支持远程工作区文件，并做了流畅度与内存优化。

- 适配 DSH **0.4.0-rc.1**，旧版本 DSH（0.2.1-rc.2 起）照常可用，不受影响。
- 支持远程工作区文件：右键远程主机上的文件时，预览、下载、复制内容、查看引用上下文、引用到草稿，以及 DSH 自己的菜单项都会正常指向远程文件；同时自动隐藏「打开」「打开方式」「在文件夹显示」这些只对本机有效的选项，避免把远程路径误交给本机桌面。
- 远程主机限制单次读取大小更小时，另存为、浏览器预览、缩略图和复制内容会自动改用更小的分块继续完成，不再直接报错失败。
- 流畅度与内存优化：
  - 鼠标滑过长对话页面时不再反复触发页面重排，也不再误读大段聊天正文，滚动和悬停更顺滑。
  - 大文件另存为和浏览器预览不再在内存里额外复制一份完整数据，峰值内存占用减半。
  - 关闭菜单、切换文件或卸载插件时，立刻中止还在进行的读取和视频封面解码，不再白占内存或后台残留定时器。
- 细节修复：修复部分文件路径（如网络共享路径或根目录路径）解析不完整的问题；切换界面语言后，新打开的右键菜单立即生效，不用刷新页面。

持续测试覆盖 DSH 0.2.2-rc.5、0.2.3-alpha.4、0.3.0-rc.1 和 0.4.0-rc.1。

安装：

```powershell
dsh plugin --profile desktop add https://github.com/jidekaixin2dian/dsh-file-actions/releases/latest/download/dsh-file-actions.tgz
```

### English

File Actions now supports DSH 0.4.0 and files in remote workspaces, with performance and memory improvements.

- Support DSH **0.4.0-rc.1**, while keeping compatibility with earlier DSH versions (from 0.2.1-rc.2).
- Support files on remote workspaces: previews, downloads, copying content, reference context, adding to draft, and DSH's own menu actions now target the remote host. Local-only desktop actions (Open, Open with, Show in folder) are hidden for remote files so remote paths are never sent to your local desktop.
- When a remote host allows smaller reads per request, Save as, browser preview, thumbnails, and copying text automatically switch to smaller chunks instead of failing.
- Performance and memory improvements:
  - Hovering across long conversations no longer triggers repeated layout checks or scans large blocks of message text.
  - Large file downloads and browser previews no longer make an extra full copy in memory, cutting peak memory use in half.
  - Closing the menu, switching files, or unloading the plugin immediately stops in-flight reads and video frame decoding so no background timers or media memory stay behind.
- Fixes: correctly parse shared network and root file paths; switching the interface language now applies to the next menu right away without reloading.

Automated checks cover DSH 0.2.2-rc.5, 0.2.3-alpha.4, 0.3.0-rc.1, and 0.4.0-rc.1.

Install:

```powershell
dsh plugin --profile desktop add https://github.com/jidekaixin2dian/dsh-file-actions/releases/latest/download/dsh-file-actions.tgz
```
