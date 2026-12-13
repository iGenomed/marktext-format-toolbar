# MarkText Formatting Toolbar

**English** · [简体中文](README.zh-CN.md)

A formatting toolbar for [MarkText](https://github.com/marktext/marktext) — the row of buttons that Obsidian users get from plugins, but built into MarkText's editor area.

![MarkText 0.24.0](https://img.shields.io/badge/MarkText-0.24.0-blue) ![Windows x64](https://img.shields.io/badge/platform-Windows%20x64-lightgrey) ![License MIT](https://img.shields.io/badge/license-MIT-green)

![The formatting toolbar above MarkText's editor](docs/screenshot.png)

## What it does

- 21 inline/block formatting buttons above the editor: bold, italic, underline, strikethrough, highlight, inline code, math, superscript, subscript, link, image, clear format, undo/redo, lists, quote, code block, table, horizontal rule
- Paragraph style dropdown (paragraph, H1–H6)
- Follows your MarkText theme (all 32 built-in themes) and UI language (all 14 locales)
- Toggle with `Ctrl+Shift+E`, rebindable in **Preferences → Keybindings**
- One-click uninstall restores the original `app.asar` byte for byte

## Install

1. Quit MarkText completely.
2. Download the latest `MarkText-FormatToolbar-*.zip` from [Releases](../../releases) and extract it.
3. Run `MarkTextToolbarSetup.exe`, confirm the detected path, click **Install**.
4. Start MarkText. The toolbar appears above the editor.

Requirements: MarkText **0.24.0** (official build), Windows 10/11 x64, .NET Framework 4.8 (preinstalled on Windows 10/11).

No admin rights, no network access, no system-wide changes. The installer only touches `resources/app.asar` and keeps a backup next to it.

## Uninstall

Run the same `MarkTextToolbarSetup.exe` and click **Uninstall**. `app.asar.mt-toolbar.bak` is copied back and removed.

## Compatibility

| MarkText | Toolbar | Status |
|---|---|---|
| 0.24.0 | 1.0.0 | Supported |

MarkText's auto-updater replaces `app.asar` and therefore removes the patch. Re-run the installer after an update. Other MarkText versions are rejected by the installer rather than patched blindly.

## Startup improvements (included)

The patch also changes two things in MarkText's main process:

| Change | Effect |
|---|---|
| Window shows on `ready-to-show` instead of `did-finish-load` | The window appears before the 6.8 MB renderer bundle finishes parsing, instead of a blank screen for several seconds. Perceived startup improves; time-to-first-paint of the UI drops |
| `electron-log` file transport switched to asynchronous (`transports.file.sync = false`) | Removes a synchronous disk write from the startup path |

Caveat: the first change is a perceived-speed fix, not a measured reduction of total launch time — the renderer still takes as long to become interactive. No rigorous before/after benchmark was run; the report is qualitative. Anything deeper (bundle size, eager loading of themes and locales) requires changes in the renderer architecture, which this patch deliberately does not touch.

## How it works

Electron loads the renderer from `resources/app.asar`. The installer rewrites that archive in place:
1. Reads the asar header (JSON index) and verifies the MarkText version.
2. Backs up the archive to `app.asar.mt-toolbar.bak` (once).
3. Replaces 84 files inside the archive (main bundle + renderer chunks, 14.80 MB) and drops 82 stale chunks; 14 locale files are written to `resources/static/locales/` instead, because that is where MarkText actually reads them from at runtime.
4. Recomputes per-file SHA-256 integrity blocks, so Electron's asar integrity validation still passes.
5. Writes the new archive atomically.

The patch script runs on MarkText's own Electron runtime (`ELECTRON_RUN_AS_NODE=1`), so nothing has to be installed alongside it.

## Build from source

```
# 1. Build MarkText with the toolbar patch applied
pnpm install
pnpm --filter marktext build:unpack

# 2. Generate the patch payload against your installed MarkText
node tools/build-patch.mjs \
  --asar "C:/Program Files/marktext/resources/app.asar" \
  --dist "packages/desktop" \
  --out "patch/payload" \
  --versions "0.24.0"

# 3. Compile the GUI installer (uses the csc.exe shipped with Windows)
installer\build.cmd

# 4. Assemble the release folder
node tools/make-release.mjs
```

## Notes and limitations

- The installer is not code-signed, so SmartScreen may warn on first run. Verify the SHA-256 published with each release.
- The toolbar is an addition to MarkText's own command layer; it does not fork the editor core (`muya`).
- Tested on Windows only. The patch script is platform-agnostic, but the installer is a Windows Forms application.

## License

MIT. MarkText itself is MIT-licensed by the MarkText authors; this project ships no MarkText code, only a patch against its distribution.

## Author

[iGenomed](https://github.com/iGenomed) · built in collaboration with 恒 (WorkBuddy AI)
