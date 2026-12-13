#!/usr/bin/env node
/**
 * MarkText 格式工具栏 · 补丁脚本
 *
 * 由 MarkText 自带的 Electron 运行时以 Node 模式执行（ELECTRON_RUN_AS_NODE=1），
 * 因此无需用户另装 Node。只依赖 Node 内置模块。
 *
 * 用法：
 *   patch.js status    --app <MarkText 安装目录>
 *   patch.js install   --app <MarkText 安装目录> --payload <载荷目录>
 *   patch.js uninstall --app <MarkText 安装目录>
 */
'use strict'

const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const MARKER_NAME = '.mt-format-toolbar.json'
const EXT_BACKUP_DIR = '.mt-toolbar-ext.bak'
const BACKUP_SUFFIX = '.mt-toolbar.bak'
const BLOCK_SIZE = 4194304
const CHUNK = 4 * 1024 * 1024

const out = (tag, msg) => process.stdout.write(`[${tag}] ${msg}\n`)
const info = (msg) => out('INFO', msg)
const ok = (msg) => out('OK', msg)
const warn = (msg) => out('WARN', msg)
function fail(msg) {
  out('ERR', msg)
  process.exitCode = 1
}

const align4 = (n) => (n + 3) & ~3

function parseArgs(argv) {
  const args = { _: [] }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a.startsWith('--')) {
      const key = a.slice(2)
      const next = argv[i + 1]
      if (next && !next.startsWith('--')) {
        args[key] = next
        i++
      } else {
        args[key] = true
      }
    } else {
      args._.push(a)
    }
  }
  return args
}

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex')

function integrityFor(buf) {
  const blocks = []
  for (let i = 0; i < buf.length; i += BLOCK_SIZE) {
    blocks.push(sha256(buf.subarray(i, Math.min(i + BLOCK_SIZE, buf.length))))
  }
  if (blocks.length === 0) blocks.push(sha256(Buffer.alloc(0)))
  return { algorithm: 'SHA256', hash: sha256(buf), blockSize: BLOCK_SIZE, blocks }
}

function readHeader(asarPath) {
  const fd = fs.openSync(asarPath, 'r')
  try {
    const head = Buffer.alloc(16)
    fs.readSync(fd, head, 0, 16, 0)
    const totalHeader = head.readUInt32LE(4)
    const jsonLen = head.readUInt32LE(12)
    const jsonBuf = Buffer.alloc(jsonLen)
    fs.readSync(fd, jsonBuf, 0, jsonLen, 16)
    return {
      json: JSON.parse(jsonBuf.toString('utf8')),
      dataStart: 8 + totalHeader,
      size: fs.statSync(asarPath).size
    }
  } finally {
    fs.closeSync(fd)
  }
}

function readEntry(asarPath, dataStart, node) {
  const fd = fs.openSync(asarPath, 'r')
  try {
    const buf = Buffer.alloc(node.size)
    fs.readSync(fd, buf, 0, node.size, dataStart + Number(node.offset))
    return buf
  } finally {
    fs.closeSync(fd)
  }
}

const splitPath = (rel) => rel.split('/').filter(Boolean)

function getNode(root, rel) {
  let node = root
  for (const part of splitPath(rel)) {
    if (!node.files || !node.files[part]) return null
    node = node.files[part]
  }
  return node
}

function ensureDir(root, parts) {
  let node = root
  for (const part of parts) {
    if (!node.files) node.files = {}
    if (!node.files[part]) node.files[part] = { files: {} }
    node = node.files[part]
    if (!node.files) node.files = {}
  }
  return node
}

function removeNode(root, rel) {
  const parts = splitPath(rel)
  const leaf = parts.pop()
  const parent = getNode(root, parts.join('/'))
  if (!parent || !parent.files || !parent.files[leaf]) return false
  delete parent.files[leaf]
  return true
}

function shiftOffsets(node, delta) {
  if (!node || typeof node !== 'object') return
  if (node.files) {
    for (const key of Object.keys(node.files)) shiftOffsets(node.files[key], delta)
    return
  }
  if (node.offset !== undefined && !node.unpacked && !node.link) {
    node.offset = String(Number(node.offset) + delta)
  }
}

function buildHeader(baseJson, removals, files, oldDataLen, delta) {
  const header = JSON.parse(JSON.stringify(baseJson))
  for (const rel of removals) removeNode(header, rel)
  shiftOffsets(header, delta)
  let cursor = oldDataLen
  for (const f of files) {
    const parts = splitPath(f.rel)
    const leaf = parts.pop()
    const dir = ensureDir(header, parts)
    dir.files[leaf] = {
      size: f.buf.length,
      offset: String(cursor),
      integrity: integrityFor(f.buf)
    }
    cursor += f.buf.length
  }
  return header
}

function writeArchive(srcAsar, srcDataStart, header, outPath, appended) {
  const jsonStr = JSON.stringify(header)
  const jsonLen = Buffer.byteLength(jsonStr)
  const payloadSize = align4(4 + jsonLen)
  const totalHeader = 4 + payloadSize
  const pad = payloadSize - 4 - jsonLen

  const fd = fs.openSync(outPath, 'w')
  try {
    const head = Buffer.alloc(12)
    head.writeUInt32LE(4, 0)
    head.writeUInt32LE(totalHeader, 4)
    head.writeUInt32LE(payloadSize, 8)
    fs.writeSync(fd, head)

    const lenBuf = Buffer.alloc(4)
    lenBuf.writeUInt32LE(jsonLen, 0)
    fs.writeSync(fd, lenBuf)
    fs.writeSync(fd, Buffer.from(jsonStr, 'utf8'))
    if (pad > 0) fs.writeSync(fd, Buffer.alloc(pad))

    const srcFd = fs.openSync(srcAsar, 'r')
    try {
      const end = fs.fstatSync(srcFd).size
      const chunk = Buffer.alloc(CHUNK)
      let pos = srcDataStart
      while (pos < end) {
        const n = fs.readSync(srcFd, chunk, 0, Math.min(CHUNK, end - pos), pos)
        if (n <= 0) break
        fs.writeSync(fd, chunk, 0, n)
        pos += n
      }
    } finally {
      fs.closeSync(srcFd)
    }

    for (const entry of appended) fs.writeSync(fd, entry.buf)
  } finally {
    fs.closeSync(fd)
  }
}

function loadPayload(payloadDir) {
  const manifestPath = path.join(payloadDir, 'manifest.json')
  if (!fs.existsSync(manifestPath)) throw new Error(`缺少 manifest.json：${manifestPath}`)
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  const files = []
  for (const rel of manifest.files) {
    const abs = path.join(payloadDir, 'files', rel)
    if (!fs.existsSync(abs)) throw new Error(`载荷缺失文件：${rel}`)
    files.push({ rel, buf: fs.readFileSync(abs) })
  }
  const external = []
  for (const rel of manifest.external || []) {
    const abs = path.join(payloadDir, 'external', rel)
    if (!fs.existsSync(abs)) throw new Error(`载荷缺失外部文件：${rel}`)
    external.push({ rel, buf: fs.readFileSync(abs) })
  }
  return { manifest, files, external }
}

function appInfo(appDir) {
  const resources = path.join(appDir, 'resources')
  const asar = path.join(resources, 'app.asar')
  return {
    resources,
    asar,
    marker: path.join(resources, MARKER_NAME),
    backup: asar + BACKUP_SUFFIX,
    extBackup: path.join(resources, EXT_BACKUP_DIR)
  }
}

/** 写入 resources 下的外部文件（语言包等），首次写入前做备份。 */
function installExternal(resources, extBackup, external) {
  let written = 0
  for (const f of external) {
    const dest = path.join(resources, f.rel)
    const bak = path.join(extBackup, f.rel)
    if (fs.existsSync(dest) && !fs.existsSync(bak)) {
      fs.mkdirSync(path.dirname(bak), { recursive: true })
      fs.copyFileSync(dest, bak)
    }
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.writeFileSync(dest, f.buf)
    written++
  }
  return written
}

/** 还原外部文件。 */
function restoreExternal(extBackup) {
  if (!fs.existsSync(extBackup)) return 0
  let restored = 0
  const copyTree = (src, dest) => {
    fs.mkdirSync(dest, { recursive: true })
    for (const name of fs.readdirSync(src)) {
      const s = path.join(src, name)
      const d = path.join(dest, name)
      if (fs.statSync(s).isDirectory()) copyTree(s, d)
      else {
        fs.copyFileSync(s, d)
        restored++
      }
    }
  }
  copyTree(extBackup, path.dirname(extBackup))
  fs.rmSync(extBackup, { recursive: true, force: true })
  return restored
}

function readAppVersion(asarPath) {
  const head = readHeader(asarPath)
  const node = getNode(head.json, 'package.json')
  if (!node || node.offset === undefined) return null
  return JSON.parse(readEntry(asarPath, head.dataStart, node).toString('utf8')).version
}

function cmdStatus(args) {
  if (!args.app) return fail('缺少 --app 参数')
  const { asar, marker } = appInfo(args.app)
  if (!fs.existsSync(asar)) return fail(`未找到 app.asar：${asar}`)
  const version = readAppVersion(asar)
  const patched = fs.existsSync(marker)
  ok(`MarkText ${version} · ${patched ? '已安装工具栏补丁' : '未安装工具栏补丁'}`)
  out('DONE', JSON.stringify({ version, patched, asar }))
}

function cmdInstall(args) {
  if (!args.app || !args.payload) return fail('缺少 --app 或 --payload 参数')
  const { asar, marker, backup, resources, extBackup } = appInfo(args.app)
  if (!fs.existsSync(asar)) return fail(`未找到 app.asar：${asar}`)

  const { manifest, files, external } = loadPayload(args.payload)
  const version = readAppVersion(asar)
  info(`检测到 MarkText ${version}`)

  const allowed = manifest.appVersions || []
  if (!allowed.includes(version)) {
    return fail(`版本不匹配：当前 ${version}，本补丁支持 ${allowed.join(' / ')}。请等待适配版本发布。`)
  }

  if (fs.existsSync(marker) && fs.existsSync(backup)) {
    warn('已安装过补丁，先还原原始文件再重新应用')
    fs.copyFileSync(backup, asar)
  }

  const before = readHeader(asar)
  const oldDataLen = before.size - before.dataStart

  let delta = 0
  let header = null
  for (let i = 0; i < 8; i++) {
    header = buildHeader(before.json, manifest.remove || [], files, oldDataLen, delta)
    const jsonLen = Buffer.byteLength(JSON.stringify(header))
    const next = 12 + align4(4 + jsonLen) - before.dataStart
    if (next === delta) break
    delta = next
  }

  const tmp = asar + '.new'
  writeArchive(asar, before.dataStart, header, tmp, files)

  if (!fs.existsSync(backup)) {
    info('备份原始 app.asar …')
    fs.copyFileSync(asar, backup)
    ok(`已备份 ${path.basename(backup)}`)
  }
  fs.copyFileSync(tmp, asar)
  fs.unlinkSync(tmp)

  fs.writeFileSync(
    marker,
    JSON.stringify(
      {
        toolbarVersion: manifest.toolbarVersion,
        appVersion: version,
        installedAt: new Date().toISOString(),
        fileCount: files.length
      },
      null,
      2
    )
  )

  ok(`已写入 ${files.length} 个文件`)

  const extCount = installExternal(resources, extBackup, external)
  if (extCount) ok(`已更新 ${extCount} 个外部资源文件（语言包）`)

  out('DONE', JSON.stringify({ ok: true, appVersion: version, files: files.length, external: extCount }))
}

function cmdUninstall(args) {
  if (!args.app) return fail('缺少 --app 参数')
  const { asar, marker, backup, extBackup } = appInfo(args.app)
  const restoredExt = restoreExternal(extBackup)
  if (restoredExt) ok(`已还原 ${restoredExt} 个外部资源文件`)
  if (!fs.existsSync(backup)) {
    warn('未找到备份文件，当前可能未安装补丁')
    if (fs.existsSync(marker)) fs.unlinkSync(marker)
    return out('DONE', JSON.stringify({ ok: true, restored: false }))
  }
  info('还原原始 app.asar …')
  fs.copyFileSync(backup, asar)
  fs.unlinkSync(backup)
  if (fs.existsSync(marker)) fs.unlinkSync(marker)
  ok('已还原为原版 MarkText')
  out('DONE', JSON.stringify({ ok: true, restored: true }))
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  const cmd = args._[0]
  if (cmd === 'status') return cmdStatus(args)
  if (cmd === 'install') return cmdInstall(args)
  if (cmd === 'uninstall') return cmdUninstall(args)
  return fail(`未知命令：${cmd || '(空)'}`)
}

main()
