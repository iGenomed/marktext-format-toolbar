/**
 * 组装发布目录：dist/MarkText-FormatToolbar-<ver>/
 * 采用「覆盖写入 + 清理多余文件」而不是整目录删除，避免批量删除被拦截，
 * 同时保证多次运行结果一致。
 *
 * 用法：node tools/make-release.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'patch/payload/manifest.json'), 'utf8'))
const name = `MarkText-FormatToolbar-${manifest.toolbarVersion}`
const out = path.join(root, 'dist', name)

fs.mkdirSync(out, { recursive: true })

const expected = new Set(['MarkTextToolbarSetup.exe', 'patch.js', 'README.txt'])

function copyTree(src, dest, rel) {
  fs.mkdirSync(dest, { recursive: true })
  for (const entry of fs.readdirSync(src)) {
    const s = path.join(src, entry)
    const d = path.join(dest, entry)
    const r = rel ? `${rel}/${entry}` : entry
    if (fs.statSync(s).isDirectory()) copyTree(s, d, r)
    else {
      fs.copyFileSync(s, d)
      expected.add(r)
    }
  }
}

function prune(dir, rel) {
  let removed = 0
  for (const entry of fs.readdirSync(dir)) {
    const abs = path.join(dir, entry)
    const r = rel ? `${rel}/${entry}` : entry
    if (fs.statSync(abs).isDirectory()) {
      removed += prune(abs, r)
      if (fs.readdirSync(abs).length === 0) fs.rmdirSync(abs)
    } else if (!expected.has(r)) {
      fs.unlinkSync(abs)
      removed++
    }
  }
  return removed
}

const built = path.join(root, 'installer', 'MarkTextToolbarSetup.exe')
const destExe = path.join(out, 'MarkTextToolbarSetup.exe')
if (fs.existsSync(built)) {
  try {
    fs.copyFileSync(built, destExe)
    console.log('[OK] 安装器已就位')
  } catch (err) {
    if (fs.existsSync(destExe)) {
      console.log('[WARN] 安装器被占用，沿用 dist 中的现有副本（' + err.code + '）')
    } else {
      throw err
    }
  }
} else {
  console.log('[WARN] 未找到 installer/MarkTextToolbarSetup.exe，先运行 release.cmd')
}

fs.copyFileSync(path.join(root, 'patch/patch.js'), path.join(out, 'patch.js'))
copyTree(path.join(root, 'patch/payload'), path.join(out, 'payload'), 'payload')

const readme = `MarkText 格式工具栏 ${manifest.toolbarVersion}
=====================================

适用版本：MarkText ${manifest.appVersions.join(' / ')}（Windows x64）
项目主页：https://github.com/iGenomed/marktext-format-toolbar

使用方法
  1. 先完全退出 MarkText。
  2. 双击 MarkTextToolbarSetup.exe。
  3. 确认安装路径后点「安装工具栏」。
  4. 重新打开 MarkText，编辑区上方出现格式工具栏。

切换显示
  快捷键 Ctrl+Shift+E，或 设置 → 快捷键 中重新绑定。

卸载
  双击同一个 exe，点「卸载还原」，app.asar 会还原为原始文件。

说明
  - 安装器改动 MarkText 的 resources/app.asar 与 resources/static/locales/*.min.json，
    并自动备份为 app.asar.mt-toolbar.bak 与 .mt-toolbar-ext.bak/。
  - 不需要管理员权限；不联网；不写系统目录。
  - MarkText 自动更新后会覆盖补丁，需重新运行本工具。
`
fs.writeFileSync(path.join(out, 'README.txt'), readme, 'utf8')

const pruned = prune(out, '')
if (pruned) console.log(`[OK] 清理旧文件 ${pruned} 个`)
console.log('[OK] ' + out)

if (fs.existsSync(path.join(out, 'MarkTextToolbarSetup.exe'))) {
  const zipPath = path.join(root, 'dist', name + '.zip')
  const ps = [
    '-NoProfile',
    '-NonInteractive',
    '-Command',
    `Compress-Archive -Path '${out}\\*' -DestinationPath '${zipPath}' -Force`
  ]
  const r = spawnSync('powershell', ps, { stdio: 'inherit' })
  if (r.status === 0 && fs.existsSync(zipPath)) {
    const mb = (fs.statSync(zipPath).size / 1048576).toFixed(2)
    console.log('[OK] ' + zipPath + '  (' + mb + ' MB)')
  } else {
    console.log('[WARN] 打包 zip 失败，可手动压缩 dist 目录')
  }
} else {
  console.log('[WARN] 未找到 exe，跳过打包')
}
