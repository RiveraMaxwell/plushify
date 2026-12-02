// Verify Phase F archive inventory, sizes, no omissions/extras.
const fs = require('node:fs')
const path = require('node:path')
const root = 'd:/source_code/plushify'
const arch = path.join(root, 'archive/nesting-2026-11-07')
const rows = fs.readFileSync(path.join(arch, 'MANIFEST.md'), 'utf8').split(/\r?\n/)
  .filter((l) => l.startsWith('| `'))
  .map((l) => l.split('|').slice(1, -1).map((x) => x.trim()))
  .map(([p, origin, size, status]) => ({ p: p.replace(/^`|`$/g, ''), size: Number(size), status }))
const payload = rows.filter((r) => r.status !== 'external')
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
  const f = path.join(d, e.name)
  return e.isDirectory() ? walk(f) : [f]
})
const rel = (f) => path.relative(root, f).replace(/\\/g, '/')
const nonPayload = new Set([rel(path.join(arch, 'README.md')), rel(path.join(arch, 'MANIFEST.md'))])
const files = walk(arch).map(rel).filter((p) => !nonPayload.has(p))
const actual = new Set(files)
let errors = 0
for (const r of payload) {
  const f = path.join(root, r.p)
  if (!fs.existsSync(f)) { console.log('MISSING ' + r.p); errors++; continue }
  if (fs.statSync(f).size !== r.size) { console.log('BAD SIZE ' + r.p); errors++ }
  if (!actual.has(r.p)) { console.log('WRONG PATH ' + r.p); errors++ }
}
const listed = new Set(payload.map((r) => r.p))
for (const p of files) if (!listed.has(p)) { console.log('UNLISTED ' + p); errors++ }
console.log(`manifest=${payload.length} archive=${files.length} errors=${errors}`)
process.exit(errors || payload.length !== files.length ? 1 : 0)
