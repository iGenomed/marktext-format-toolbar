# 上游适配手册

MarkText 每次发版，本补丁都需要重新验证。本文件是标准作业流程，目标是**用 1–3 小时完成一次适配**，并在无法适配时**明确拒绝**而不是打坏用户的软件。

---

## 一、触发方式

| 触发源 | 动作 |
|---|---|
| 手动检查 | 每月一次看 https://github.com/marktext/marktext/releases |
| 自动检查 | GitHub Actions 定时任务，每周一 09:00 (UTC+8) 调 Releases API，发现新 tag 就开 issue |
| 用户反馈 | 安装器报「版本不匹配」，附当前版本号 |

---

## 二、适配流程

### 1. 拉取上游

```
git remote add upstream https://github.com/marktext/marktext.git
git fetch upstream --tags
git checkout <new-tag>
```

把 `marktext-format-toolbar.patch` 应用上去。冲突集中在 6 个文件，按顺序处理：

| 文件 | 改动 | 冲突可能性 |
|---|---|---|
| `renderer/src/components/formatToolbar/index.vue` | 新增，整文件 | 无 |
| `renderer/src/components/editorWithTabs/index.vue` | 挂载 2 行 | 中（模板结构易变） |
| `renderer/src/store/editor.ts` | 选区状态字段 | 中 |
| `main/keyboard/keybindings*.ts` | 3 行快捷键 | 低 |
| `main/menu/templates/view.ts` | 1 个菜单项 | 低 |
| `main/preferences/index.ts` | 1 个 IPC 监听 | 低 |

### 2. 构建

```
pnpm install
pnpm --filter marktext build:unpack
```

### 3. 五项断言（缺一不可）

| # | 断言 | 判定方法 |
|---|---|---|
| 1 | 语言包键集合一致 | `node tools/check-locales.mjs`，14 个语言包键数必须相等 |
| 2 | 主进程差异可控 | 与上游 `out/main/index.js` 比，只应有预期改动（`ready-to-show`、`log.sync`、菜单项、IPC） |
| 3 | preload 未变 | `md5 out/preload/index.js` 与上游一致 |
| 4 | 原生模块清单一致 | `app.asar.unpacked` 文件数、路径集合不变 |
| 5 | 载荷自检 | 安装到临时副本后，112（或当次数量）个文件哈希全部匹配，`remove` 列表全部消失 |

任何一项不通过，先修再发。

### 4. 生成载荷

```
node tools/build-patch.mjs \
  --asar "<官方安装目录>/resources/app.asar" \
  --dist "packages/desktop" \
  --out "patch/payload" \
  --versions "<新版本号>" \
  --toolbar "<工具栏版本号>"
```

`--versions` 支持逗号分隔，可一次声明多个兼容版本（例如 `0.24.0,0.24.1`）。

### 5. 冒烟测试（在临时副本上，不碰真实安装）

```
node patch/patch.js install --app <临时目录> --payload patch/payload
node patch/patch.js status  --app <临时目录>
node patch/patch.js uninstall --app <临时目录>
```

卸载后 `app.asar` 的 md5 必须与原始文件完全一致。这一条是回归底线。

### 6. 发布

```
installer\build.cmd
node tools/make-release.mjs
```

打 zip，命名 `MarkText-FormatToolbar-<工具栏版本>-mt<MarkText版本>.zip`，附 SHA-256，写 Release note 说明支持范围。

---

## 三、版本命名

```
工具栏版本.补丁版本  →  1.0.0
```

- 工具栏功能更新 → 次版本 +1（1.1.0）
- 仅适配新 MarkText、功能不变 → 补丁版本 +1（1.0.1）
- 破坏性变更（例如必须改内核） → 主版本 +1（2.0.0）

---

## 四、什么情况下应当放弃适配

以下任一情况出现，说明上游结构已变到补丁不可维护，应停止发布并把用户引向自研版本：

1. `editorWithTabs` 被重构，工具栏无处挂载
2. `bus.emit('format' | 'paragraph', ...)` 命令名或语义改变
3. asar 格式变更（Electron 大版本升级引入新的归档校验方式）
4. 上游自己实现了工具栏

---

## 五、当前基线

| 项 | 值 |
|---|---|
| MarkText | 0.24.0 |
| Electron | 45.0.0 |
| 补丁文件数 | 112 |
| 删除文件数 | 82 |
| 载荷体积 | 15.85 MB（zip 约 4–5 MB） |
| asar 头部 | 无顶层 `integrity`，文件级 SHA-256 / 4 MB 分块 |
| 安装耗时 | 约 3.4 秒（实测） |
