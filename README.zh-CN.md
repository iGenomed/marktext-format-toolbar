# MarkText 格式工具栏

[English](README.md) · **简体中文**

给 [MarkText](https://github.com/marktext/marktext) 加一行格式工具栏——相当于 Obsidian 里靠插件实现的效果，直接长在 MarkText 的编辑区上方。

![MarkText 0.24.0](https://img.shields.io/badge/MarkText-0.24.0-blue) ![Windows x64](https://img.shields.io/badge/platform-Windows%20x64-lightgrey) ![License MIT](https://img.shields.io/badge/license-MIT-green)

![MarkText 编辑区上方的格式工具栏](docs/screenshot.png)

## 功能

- 编辑区上方 21 个行内与块级格式按钮：粗体、斜体、下划线、删除线、高亮、行内代码、行内公式、上标、下标、链接、图片、清除格式、撤销、重做、列表、引用、代码块、表格、分隔线
- 段落样式下拉（正文、标题 1–6）
- 跟随 MarkText 主题（32 套内置主题）与界面语言（14 个语言包）
- `Ctrl+Shift+E` 开关，可在 **设置 → 快捷键** 中重新绑定
- 一键卸载，`app.asar` 逐字节还原为原版

## 安装

1. 完全退出 MarkText。
2. 从 [Releases](../../releases) 下载最新的 `MarkText-FormatToolbar-*.zip` 并解压。
3. 双击 `MarkTextToolbarSetup.exe`，确认检测到的路径，点「安装工具栏」。
4. 打开 MarkText，工具栏出现在编辑区上方。

环境要求：MarkText **0.24.0**（官方正式版）、Windows 10/11 x64、.NET Framework 4.8（Win10/11 系统自带）。

不需要管理员权限、不联网、不写系统目录。安装器只改动 `resources/app.asar`，并在同目录留下备份。

## 卸载

双击同一个 `MarkTextToolbarSetup.exe`，点「卸载还原」。备份文件 `app.asar.mt-toolbar.bak` 会被写回并删除。

## 版本兼容

| MarkText | 工具栏 | 状态 |
|---|---|---|
| 0.24.0 | 1.0.0 | 已支持 |

MarkText 的自动更新会覆盖 `app.asar`，补丁随之失效，更新后重新运行安装器即可。其他版本会被安装器直接拒绝，不会盲目打补丁。

## 附带的启动优化

补丁同时改了主进程的两处：

| 改动 | 效果 |
|---|---|
| 窗口在 `ready-to-show` 时显示，不再等 `did-finish-load` | 窗口先出来，不必等 6.8 MB 渲染包解析完，避免数秒白屏。改善的是**感知速度**，不是可交互时间 |
| `electron-log` 文件传输改为异步（`transports.file.sync = false`） | 从启动路径上去掉一次同步磁盘写入 |

需要说清楚：第一项是感知优化，渲染层真正可交互的时间没变。也没有做严格的计时对比，以上是定性结论。再往下提速（包体、主题与语言包的预加载）必须动渲染层结构，本补丁有意不碰。

## 实现原理

Electron 从 `resources/app.asar` 加载渲染层。安装器就地重写该归档：

1. 读取 asar 头部（JSON 索引），校验 MarkText 版本。
2. 备份归档为 `app.asar.mt-toolbar.bak`（仅首次）。
3. 替换归档内 84 个文件（主进程 bundle + 渲染 chunk，14.80 MB），删除 82 个过期 chunk；14 个语言包写到 `resources/static/locales/`，因为 MarkText 运行时实际从那里读取。
4. 重算每个文件的 SHA-256 完整性块，保证 Electron 的 asar 完整性校验依然通过。
5. 原子写入新归档。

补丁脚本运行在 MarkText 自带的 Electron 运行时上（`ELECTRON_RUN_AS_NODE=1`），用户无需另装 Node。

## 从源码构建

```
# 1. 应用工具栏补丁后构建 MarkText
pnpm install
pnpm --filter marktext build:unpack

# 2. 针对已安装的 MarkText 生成补丁载荷
node tools/build-patch.mjs \
  --asar "C:/Program Files/marktext/resources/app.asar" \
  --dist "packages/desktop" \
  --out "patch/payload" \
  --versions "0.24.0"

# 3. 编译 GUI 安装器（使用 Windows 自带的 csc.exe）
installer\build.cmd

# 4. 组装发布目录
node tools/make-release.mjs
```

## 已知限制

- 安装器未做代码签名，首次运行可能触发 SmartScreen 提示。请核对每次发布附带的 SHA-256。
- 工具栏接在 MarkText 自己的命令层上，没有改动编辑器内核（`muya`）。
- 仅在 Windows 上验证。补丁脚本与平台无关，但安装器是 Windows Forms 程序。

## 许可

MIT。MarkText 本身由 MarkText 作者以 MIT 协议发布；本项目不包含 MarkText 代码，仅对其发行包打补丁。

## 作者

[iGenomed](https://github.com/iGenomed) · 与 恒（WorkBuddy AI）协作完成
