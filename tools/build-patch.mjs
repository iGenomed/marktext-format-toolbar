/**
 * 生成补丁载荷：比对官方 app.asar 与本地构建产物，产出 payload/files + manifest.json
 *
 * 用法：node tools/build-patch.mjs --asar "<官方 app.asar>" --dist "<packages/desktop>" --out "<payload 目录>"
 */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

const argv = process.argv.slice(2)
const arg = (k) => {
  const i = argv.indexOf(`--${k}`)
  return i >= 0 ? argv[i + 1] : undefined
}

const asarPath = arg('asar')
const distDir = arg('dist')
const outDir = arg('out')
const appVersions = (arg('versions') || '0.24.0').split(',')
const toolbarVersion = arg('toolbar') || '1.0.0'

if (!asarPath || !distDir || !outDir) {
  console.error('缺少参数：--asar --dist --out')
  process.exit(1)
}

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex')
const align4 = (n) => (n + 3) & ~3

function readHeader(p) {
  const fd = fs.openSync(p, 'r')
  try {
    const head = Buffer.alloc(16)
    fs.readSync(fd, head, 0, 16, 0)
    const totalHeader = head.readUInt32LE(4)
    const jsonLen = head.readUInt32LE(12)
    const jsonBuf = Buffer.alloc(jsonLen)
    fs.readSync(fd, jsonBuf, 0, jsonLen, 16)
    return { json: JSON.parse(jsonBuf.toString('utf8')), dataStart: 8 + totalHeader }
  } finally {
    fs.closeSync(fd)
  }
}

function walkFiles(root, rel = '') {
  const out = []
  const abs = path.join(root, rel)
  if (!fs.existsSync(abs)) return out
  for (const name of fs.readdirSync(abs)) {
    const r = rel ? `${rel}/${name}` : name
    const st = fs.statSync(path.join(root, r))
    if (st.isDirectory()) out.push(...walkFiles(root, r))
    else out.push(r)
  }
  return out
}

function flattenAsar(node, prefix = '', acc = new Map()) {
  if (node.files) {
    for (const [name, child] of Object.entries(node.files)) {
      flattenAsar(child, prefix ? `${prefix}/${name}` : name, acc)
    }
  } else if (node.offset !== undefined && !node.unpacked && !node.link) {
    acc.set(prefix, { size: node.size, hash: node.integrity?.hash })
  }
  return acc
}

const header = readHeader(asarPath)
const asarFiles = flattenAsar(header.json)

// 打进 asar 的部分
const SCOPE = ['out']
// 放在 resources 下的外部文件：打包后 staticPath = resourcesPath/static，
// 运行时语言包读的是 asar 外面这一份，必须单独替换。
const EXTERNAL = ['static/locales']

const inScope = (rel) => SCOPE.some((s) => rel === s || rel.startsWith(`${s}/`))

const diskFiles = []
for (const scope of SCOPE) diskFiles.push(...walkFiles(distDir, scope))

const externalFiles = []
for (const scope of EXTERNAL) {
  for (const rel of walkFiles(distDir, scope)) {
    if (rel.endsWith('.min.json')) externalFiles.push(rel)
  }
}

const files = []
const remove = []
let bytes = 0

for (const rel of diskFiles) {
  const buf = fs.readFileSync(path.join(distDir, rel))
  const hash = sha256(buf)
  const prev = asarFiles.get(rel)
  if (!prev || prev.hash !== hash || prev.size !== buf.length) {
    files.push(rel)
    bytes += buf.length
  }
}

const diskSet = new Set(diskFiles)
for (const rel of asarFiles.keys()) {
  if (inScope(rel) && !diskSet.has(rel)) remove.push(rel)
}

const payloadFilesDir = path.join(outDir, 'files')
fs.rmSync(outDir, { recursive: true, force: true })
for (const rel of files) {
  const dest = path.join(payloadFilesDir, rel)
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.copyFileSync(path.join(distDir, rel), dest)
}

let extBytes = 0
for (const rel of externalFiles) {
  const dest = path.join(outDir, 'external', rel)
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.copyFileSync(path.join(distDir, rel), dest)
  extBytes += fs.statSync(dest).size
}

const manifest = {
  toolbarVersion,
  appVersions,
  generatedAt: new Date().toISOString(),
  sourceAsar: path.basename(asarPath),
  fileCount: files.length,
  byteCount: bytes,
  files,
  remove,
  external: externalFiles,
  externalByteCount: extBytes
}
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2))

const mb = (n) => (n / 1048576).toFixed(2)
console.log(`asar 内变更 ${files.length} 个，${mb(bytes)} MB`)
console.log(`移除旧文件 ${remove.length} 个`)
console.log(`外部文件 ${externalFiles.length} 个，${mb(extBytes)} MB`)
console.log(`载荷目录：${outDir}`)
