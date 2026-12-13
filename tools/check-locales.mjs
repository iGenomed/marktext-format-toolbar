/**
 * 语言包一致性校验：14 个语言包的键集合必须完全相同。
 * 用途：防止新增界面文案时漏翻，导致运行时回退到英文（曾出现过该问题）。
 *
 * 用法：node tools/check-locales.mjs [locales 目录]
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dir = process.argv[2] || path.join(root, 'locales')

function flatten(obj, prefix = '', acc = []) {
  for (const key of Object.keys(obj)) {
    const value = obj[key]
    const full = prefix ? `${prefix}.${key}` : key
    if (value && typeof value === 'object' && !Array.isArray(value)) flatten(value, full, acc)
    else acc.push(full)
  }
  return acc
}

const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json') && !f.endsWith('.min.json'))
if (files.length === 0) {
  console.error(`未找到语言包：${dir}`)
  process.exit(1)
}

const sets = new Map()
for (const file of files) {
  const json = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'))
  sets.set(file, new Set(flatten(json)))
}

const base = sets.get('en.json') || sets.get(files[0])
const baseName = sets.has('en.json') ? 'en.json' : files[0]

let problems = 0
for (const [file, set] of sets) {
  if (file === baseName) continue
  const missing = [...base].filter((k) => !set.has(k))
  const extra = [...set].filter((k) => !base.has(k))
  if (missing.length || extra.length) {
    problems++
    console.log(`\n${file}  缺少 ${missing.length}  多出 ${extra.length}`)
    if (missing.length) console.log('  缺少:', missing.slice(0, 10).join(', '))
    if (extra.length) console.log('  多出:', extra.slice(0, 10).join(', '))
  }
}

console.log(`\n语言包 ${files.length} 个，基准 ${baseName}（${base.size} 个键）`)
if (problems) {
  console.log(`结果：${problems} 个语言包不一致`)
  process.exit(1)
}
console.log('结果：全部一致')
