const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const root = 'd:/source_code/plushify'

function walk(dir) {
  const out = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full))
    else out.push(full)
  }
  return out
}
const hash = (f) => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex')

function compare(srcDir, dstDir, label, skip = []) {
  if (!fs.existsSync(srcDir)) { console.log(`${label}: SOURCE MISSING`); return }
  const src = walk(srcDir)
  const dst = walk(dstDir)
  const rel = (base) => (f) => path.relative(base, f).replace(/\\/g, '/')
  const srcMap = new Map(src.map((f) => [rel(srcDir)(f), f]))
  const dstMap = new Map(dst.map((f) => [rel(dstDir)(f), f]))
  const missing = []
  const differing = []
  for (const [r, f] of srcMap) {
    if (skip.some((s) => r.includes(s))) continue
    if (!dstMap.has(r)) { missing.push(r); continue }
    if (hash(f) !== hash(dstMap.get(r))) differing.push(r)
  }
  console.log(`${label}: src=${srcMap.size} dst=${dstMap.size} missing=${missing.length} differing=${differing.length}`)
  if (missing.length) console.log('  missing: ' + missing.slice(0, 10).join(', '))
  if (differing.length) console.log('  differ : ' + differing.slice(0, 10).join(', '))
}

compare(root + '/app/src/features/lab', root + '/archive/nesting-2026-11-07/lab', 'lab')
compare(root + '/nesting', root + '/archive/nesting-2026-11-07/nesting', 'nesting')
