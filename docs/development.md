# 开发与验证

先读 [代码地图](architecture.md) 定位职责，再按本页准备与验证。



需要 Node >=24、Git、pnpm：

```sh
npm ci --ignore-scripts
npm test
npm run setup:host
npm run test:host
npm run pack:check
```

默认宿主为 **0.2.2-rc.5**。CI 在 Windows 和 Linux 上同时验证默认宿主、**0.3.0-rc.1** 与 **0.4.0-rc.1**。可在 Actions 手动运行 **Legacy host compatibility**，或通过 `DFA_HOST_VERSION` 选择脚本已固定的旧宿主（含 `0.2.3-alpha.4`）。最低支持版本选择 `rc.2`（0.2.1-rc.2）。`DFA_HOST` 可复用同一 commit 的干净 checkout。Windows 使用无界面的 Edge，Linux 先运行 `npx --no-install playwright install --with-deps chromium`。

浏览器套件把实际 client bundle 与真实 WorkspaceFiles 接到合成文件引用上，检查会话身份、预览脚本隔离、真实 3 MiB 下载及卸载行为，并按固定宿主实际协议验证路径字符串与 `WorkspaceLocation`（`{ path, hostId? }`）两种传参。确定性夹具覆盖右键、首选应用、引用到草稿及过期请求。夹具里的 Remote 按固定宿主源码声明的接口生成（含 `remote:desktopFiles` 服务键与 `typert` 协议描述符），并入的宿主菜单行用宿主自己的 MenuRegistry 检查（host-menu.spec.ts）；宿主迁移接口时套件直接失败，而不是继续对着旧夹具通过。完整 Web 驱动见 [test-e2e](../test-e2e/README.md)。

一批修改走一个 PR。完整 CI 仅在面向 main 的 PR 和 main 提交运行；同一 PR 的新提交会取消过期检查，tag 不重复运行整套测试，Release 仍执行归档完整性校验。

自动合并是逐个 PR 明确开启的选项，不会因为贡献者的检查通过就自动合并。维护者审核后，可运行 `node scripts/enable-owner-auto-merge.mjs <PR编号>`，它只接受仓库所有者本人创建的同仓库、非草稿 PR，等待保护规则满足后 squash 合并。外部和 bot PR 保留人工审核及合并决定；辅助脚本不绕过四项必需检查，也不自动发布版本。


---

## English



Node >=24, Git and pnpm:

```sh
npm ci --ignore-scripts
npm test
npm run setup:host
npm run test:host
npm run pack:check
```

The default host is **0.2.2-rc.5**. CI covers it, **0.3.0-rc.1** and **0.4.0-rc.1** on Windows and Linux. Run **Legacy host compatibility** from Actions or select a pinned older host with `DFA_HOST_VERSION` (including `0.2.3-alpha.4`). Use `rc.2` for the minimum supported host (0.2.1-rc.2). `DFA_HOST` can reuse the matching clean checkout. Windows uses headless Edge. Linux needs `npx --no-install playwright install --with-deps chromium`.

The browser suite uses the actual client bundle and real WorkspaceFiles over synthetic references. It checks Session identity, sandboxed script isolation, a real 3 MiB download and unloading, and exercises both plain path strings and `WorkspaceLocation` (`{ path, hostId? }`) according to the pinned Host's actual protocol. Deterministic fixtures cover menu actions, application preferences, draft insertion and stale requests. The fixture's Remote is built from the interfaces the pinned Host declares (including the `remote:desktopFiles` service key and the `typert` protocol descriptor), and merged Host menu rows are checked against the Host's own MenuRegistry (host-menu.spec.ts), so a moved interface fails the suite instead of passing against a stale fixture. See [test-e2e](../test-e2e/README.md) for full-Web drivers.

Use one PR per change set. Full CI runs for PRs targeting main and pushes to main. New commits cancel obsolete checks for the same PR; tags do not repeat the full suite, while Releases retain archive integrity checks.

Auto-merge requires explicit opt-in for each PR; passing contributor checks never opts it in automatically. After review, the owner can run `node scripts/enable-owner-auto-merge.mjs <PR number>` for an owner-authored, same-repository, non-draft PR. External and bot PRs retain a manual maintainer decision. This helper preserves all four required checks and does not publish releases.


## npm 发布

仅在已获发布授权后操作。新 tag 必须位于 main，完整 CI 成功，GitHub Release 归档与 tag 一致；然后从相同 tag 调度 `npm-publish.yml` 并填入相同版本 tag，直接发布校验后的 GitHub 归档。首次创建 npm 包需要浏览器登录与 2FA；包建立后配置该仓库的 Trusted Publisher（仅 `npm-publish.yml`），后续发布不保存长期 token。更新检测与一键安装由市场/官方安装器完成，插件不另写自更新器。
