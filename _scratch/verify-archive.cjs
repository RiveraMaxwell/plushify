const fs = require('node:fs')
const path = require('node:path')
const root = 'd:/source_code/plushify'
const ARCH = path.join(root, 'archive/nesting-2026-11-07')

function walk(dir) {
  if (!fs.existsSync(dir)) return []
  const out = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full))
    else out.push(full)
  }
  return out
}

const report = {}
for (const sub of ['lab', 'nesting', 'print', 'docs', 'scratch']) {
  const files = walk(path.join(ARCH, sub))
  let bytes = 0
  for (const f of files) bytes += fs.statSync(f).size || 0
  report[sub] = { files: files.length, bytes }
}
console.log('archive summary:')
let total = 0
for (const [sub, r] of Object.entries(report)) {
  total += r.files
  console.log(`  ${sub.padEnd(10)} ${r.files} files  ${(r.bytes / 1048576).toFixed(2)} MB`)
}
console.log('  TOTAL ' + total + ' files')
