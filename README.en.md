# File Actions · 文件与链接操作

**Copy code with its source. Keep working from delivered files.**

[中文](README.md) · [npm · 0.4.0](https://www.npmjs.com/package/@jidekaixin2dian/dsh-file-actions/v/0.4.0) · [Marketplace](https://awesome-dsh-plugin.com/p/jidekaixin2dian/dsh-file-actions/) · [Download](https://github.com/jidekaixin2dian/dsh-file-actions/releases/latest) · [Changelog](CHANGELOG.md)

File Actions adds file and link actions to DeepSeek Harness (DSH) conversations. Right-click a code reference, delivery card or image to continue from what the agent has shown you.

| Your next step | File Actions |
|---|---|
| Understand a code reference | Read surrounding lines with the referenced range highlighted |
| Share the exact excerpt | Copy code together with its source path and line range |
| Continue editing a delivered file | Search associated applications and save a preference per file type |
| Check an image or video | Preview a thumbnail, enlarge images or open a browser preview |

## Read the context, keep the source

Right-click a reference such as `src/app.ts:42:7` or `notes.md#L42-L48` to preview its context. Copy the excerpt with its source, or copy just the referenced lines.

Choose **Quote excerpt in draft** in the menu or preview to add the same lines and their source to the current draft. You can still copy excerpts larger than 16 KiB.

A reference with line numbers can also be opened with **Open in sidebar**, which lands on the cited line, or with **Open in floating panel**, which keeps the file beside the conversation. DSH provides both from 0.2.2.

![Reference context and copying an excerpt with its source](assets/preview-reference.png)

## Keep working from delivered files

Open a file's conversation reference or changed-file card menu to choose an application, reveal the file, or copy its path, name or text. Save a preferred application for each file type.

On DSH 0.2.2 and newer the menu also carries DSH's own actions: Open in sidebar, Open in default application, Show in folder, Download and Save as, plus Add to chat from 0.2.3-alpha.4. A row that means the same as one of the plugin's is kept once, as DSH's row. Quote excerpt in draft inserts the cited lines, which Add to chat does not, so both stay.

![File menu with associated applications and preferences](assets/preview-apps.png)

## Preview images and videos

See available thumbnails in the menu, enlarge images, or open a browser preview. Video thumbnails use a frame decoded by the browser; you can also save a local copy.

![Image preview and file actions](assets/preview-media.png)

## Adjust the menu to your workflow

Choose the full or compact menu, set the number of surrounding context lines, and manage application preferences. Open the menu with `Shift+F10`, then navigate with arrows and Enter.

![File Actions settings](assets/preview-settings.png)

## Install and update

Requires **DSH >=0.2.1-rc.2 and Node >=24**. CI verifies DSH 0.2.2-rc.5, 0.2.3-alpha.4, 0.3.0-rc.1 and 0.4.0-rc.1.

Search for **dsh-file-actions** in the marketplace and verify author **jidekaixin2dian**. Existing users can check updates under installed plugins. Catalog and registry mirrors may take time to refresh.

Desktop users install, update and remove plugins through the in-app marketplace, restarting when prompted. Web/CLI users can stop the corresponding session and run this command for the `web` profile; repeat it to update:

```powershell
dsh plugin --profile web add @jidekaixin2dian/dsh-file-actions --registry=https://registry.npmjs.org
```

Restart the corresponding session. Downloadable archives are available in [Releases](https://github.com/jidekaixin2dian/dsh-file-actions/releases/latest). A plain `npm install` does not register the plugin with DSH.

<details>
<summary>Alternative Web/CLI installation and removal</summary>

```powershell
dsh plugin --profile web add https://github.com/jidekaixin2dian/dsh-file-actions/releases/latest/download/dsh-file-actions.tgz
```

Remove, then restart the corresponding session:

```powershell
dsh plugin --profile web remove @jidekaixin2dian/dsh-file-actions
```

</details>

## Use

1. Right-click a file reference, delivery card or file tree. Explicit references open directly; guessed text paths are verified first.
2. Search **Open with** and star an application to remember it for that file type. OS defaults stay unchanged.
3. Enlarge image thumbnails or view supported documents, audio and video in the browser.
4. For text references such as `src/app.ts:42:7` or `notes.md#L42-L48`, choose **Copy referenced lines** to copy that line or range. Locations beyond the current file show an error instead of copying the whole file.
5. Choose **View reference context** for a read-only view with line numbers, highlighted referenced lines and nearby context. **Copy excerpt with source** includes the relative path, line range and referenced text, without the surrounding context. Preview display is bounded for long lines and large selections; copying retains the complete referenced lines. Reading outside the workspace requires confirmation before any content is read.

Referenced-line copying and context preview appear only when the reference retains its line numbers. If the host renders a link as a button exposing only its path, hidden line information cannot be recovered.

Keyboard: `Shift+F10` opens the menu, `↑ ↓` move, `→` enters a submenu, `Enter` runs and `Esc` closes. `Shift+right-click` gives the page's own handler priority.

The marketplace checks versions and installs after your click; it does not silently upgrade in the background. Restart DSH when requested.

## Settings

Open **File Actions** in the DSH settings sidebar (**文件操作** in Chinese); the page retains the full bilingual name:

- **Menu display**: full by default; compact mode keeps common open, reveal, reference preview, copy and save actions.
- **Reference context**: 4, 8 or 16 lines before and after, with 8 as the default. This does not change which referenced lines are copied.
- **Preferred applications**: view and remove individual preferences or clear them all. Set new preferences from a file's **Open with** menu.
- **Application cache**: clear after installing or removing applications. The next file menu queries again; preferences are retained.

Changes take effect immediately and persist in this browser or Desktop client. Resetting menu and preview defaults retains preferred applications. Preferences do not change system defaults or sync automatically to other clients.

Open the GitHub project or report an issue using the links at the top of settings.

## Boundaries

- File operations use official DSH APIs and path authorization. Application lists depend on system associations; the plugin does not repair registry entries.
- Copying contents or referenced lines requires **valid UTF-8 and a file no larger than 2 MiB**. Referenced lines are copied in full, retaining internal line endings; column numbers do not trim the text. Copies outside the workspace require explicit confirmation; unavailable confirmation cancels the read.
- Save and browser previews read up to **64 MiB** and stop on inconsistent chunks. This is not an atomic filesystem snapshot.
- On a remote execution host from DSH 0.4.0, reads, previews and Host menu rows keep working; local desktop rows (open, editor, open with, reveal) are hidden so a remote path is never handed to the local desktop.
- HTML / SVG previews block scripts and external resources by default. Enable scripts and networking only for a trusted file; the preview remains isolated from DSH. Relative assets may not work. Clicking a document link is an explicit navigation.
- Rows such as Open in sidebar and Download are DSH's own actions: DSH runs them, reports the result and decides whether they are available. Open in default application is greyed out when DSH finds no default application for the file type, and Show in folder when the client cannot reach the local desktop.
- Editor actions do not jump to line/column positions; a reference with line numbers can be located with **Open in sidebar**. Save uses browser download behavior. The plugin needs the graphical / Web UI.

<details>
<summary>FAQ</summary>

**Are Open in sidebar and Download from the plugin?** They are DSH's own actions. From DSH 0.2.2 the plugin places them in the same menu as its own rows, one row per meaning; DSH runs them and reports the result.

**Why the native menu?** Plain text, editable fields and unverified guessed paths retain it. Failed explicit references show a reason and retry action.

**Where is Open with?** Empty or failed queries hide those rows; right-click again to retry. Broken associations need a system or host fix.

**No preview window?** Check whether the browser blocked a popup.

</details>

## Downloads

| GitHub archives | npm | Combined |
|---:|---:|---:|
| [1,353](https://api.github.com/repos/jidekaixin2dian/dsh-file-actions/releases?per_page=100) | [5,911](https://api.npmjs.org/downloads/point/2026-10-23:2026-12-12/@jidekaixin2dian%2Fdsh-file-actions) | **7,264 requests** |

Snapshot: 2026-12-13; npm data through 2026-12-12. GitHub counts installation archives; npm covers every published version. Includes repeat installs and automation, not unique users.

[Development and verification](https://github.com/jidekaixin2dian/dsh-file-actions/blob/main/docs/development.md) · [Security](SECURITY.md) · [Issues](https://github.com/jidekaixin2dian/dsh-file-actions/issues)

MIT · Independent community plugin, not affiliated with DeepSeek.
