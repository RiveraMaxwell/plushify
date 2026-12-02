const fs = require('node:fs')
const path = require('node:path')
const root = 'd:/source_code/plushify'

function walk(dir) {
  if (!fs.existsSync(dir)) return []
  const out = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full))
    else out.push(full.replace(/\\/g, '/'))
  }
  return out.sort()
}

const src = walk(path.join(root, 'app/src/features/lab'))
const dst = walk(path.join(root, 'archive/nesting-2026-11-07/lab'))
const srcRel = src.map((f) => f.replace('d:/source_code/plushify/app/src/features/lab/', ''))
const dstRel = dst.map((f) => f.replace('d:/source_code/plushify/archive/nesting-2026-11-07/lab/', ''))
const miss = srcRel.filter((f) => !dstRel.includes(f))
const extra = dstRel.filter((f) => !srcRel.includes(f))
console.log('SOURCE=' + srcRel.length + ' DST=' + dstRel.length)
console.log('missing from archive: ' + (miss.length ? miss.join(', ') : 'none'))
console.log('extra in archive: ' + (extra.length ? extra.join(', ') : 'none'))
