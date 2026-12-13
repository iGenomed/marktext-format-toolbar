# 源码改动

`marktext-format-toolbar.patch` 是对 MarkText 源码的全部改动，共 34 个文件、+734 / −57 行。

## 基线

| 项 | 值 |
|---|---|
| 上游仓库 | https://github.com/marktext/marktext |
| 基线 commit | `95961973c99ecb8ce2a41b6b7b295d7201c6f9b2` |
| 目标发行版 | MarkText 0.24.0（Windows x64） |

## 应用

```
git clone https://github.com/marktext/marktext.git
cd marktext
git checkout 95961973c99ecb8ce2a41b6b7b295d7201c6f9b2
git apply ../marktext-format-toolbar.patch
pnpm install
pnpm --filter marktext build:unpack
```

构建产物在 `packages/desktop/out`，之后用 `tools/build-patch.mjs` 与已安装的官方 `app.asar` 比对，生成补丁载荷。

## 改动清单

| 文件 | 作用 |
|---|---|
| `renderer/src/components/formatToolbar/index.vue` | 工具栏组件（新增，21 个按钮 + 段落下拉） |
| `renderer/src/components/editorWithTabs/index.vue` | 挂载工具栏 |
| `renderer/src/components/iconTooltip/index.vue` | 提示中显示快捷键 |
| `renderer/src/store/editor.ts` | 选区格式状态、字数 |
| `renderer/src/store/preferences.ts` | `formatToolbar` 偏好项 |
| `renderer/src/prefComponents/{registry.ts,general/index.vue}` | 设置界面开关 |
| `renderer/src/commands/{index.ts,descriptions.ts}` | 命令与描述（命令面板、快捷键列表） |
| `shared/preferences/schema.json`、`shared/types/preferences.ts` | 偏好项校验与类型 |
| `common/commands/constants.ts` | `view.toggle-format-toolbar` 命令 ID |
| `main/keyboard/keybindings{Windows,Darwin,Linux}.ts` | 默认键位 `Ctrl+Shift+E` |
| `main/menu/templates/view.ts`、`main/menu/actions/view.ts` | 菜单项与命令处理器 |
| `main/preferences/index.ts` | 切换偏好的 IPC |
| `main/windows/editor.ts` | 启动优化：`ready-to-show` 代替 `did-finish-load` |
| `main/index.ts` | 启动优化：关闭 electron-log 同步写 |
| `static/locales/*.json`（14 个） | 中英文案 |

## 注意

- 上游没有 `muya` 内核改动，工具栏只是命令层的可视化外壳。
- `static/locales/*.json` 改动后必须执行 `pnpm minify-locales`，否则运行时不生效——打包后语言包读的是 `resources/static/locales/*.min.json`。
