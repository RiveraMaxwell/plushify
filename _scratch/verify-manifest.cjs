// Phase F close-out check: every MANIFEST row must exist on disk at its recorded byte size.
const fs = require('node:fs')
const path = require('node:path')
const root = 'd:/source_code/plushify'
const arch = 'archive/nesting-2026-11-07'

const manifest = fs.readFileSync(path.join(root, arch, 'MANIFEST.md'), 'utf8')
const rows = manifest.split(/\r?\n/).filter((l) => l.startsWith('| `'))
let bad = 0
let payload = 0
for (const line of rows) {
  const cells = line.split('|').slice(1, -1).map((c) => c.trim())
  const archivePath = cells[0].replace(/^`|`$/g, '')
  const bytes = Number(cells[2])
  if (cells[3] === 'external') continue
  payload++
  const file = path.join(root, archivePath)
  if (!fs.existsSync(file)) { console.log('MISSING ' + archivePath); bad++; continue }
  const actual = fs.statSync(file).size
  if (actual !== bytes) { console.log(`SIZE ${archivePath} manifest=${bytes} disk=${actual}`); bad++ }
}

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
  const f = path.join(d, e.name)
  return e.isDirectory() ? walk(f) : [f]
})
const onDisk = walk(path.join(root, arch)).filter((f) => {
  const rel = path.relative(path.join(root, arch), f).replace(/\\/g, '/')
  return rel !== 'README.md' && rel !== 'MANIFEST.md'
}).length

console.log(`manifest payload rows=${payload}  files on disk=${onDisk}  mismatches=${bad}`)

// Set diff, so a missing/extra payload cannot hide behind equal counts.
const onDiskSet = new Set(walk(path.join(root, arch)).map((f) => path.relative(root, f).replace(/\\/g, '/')).filter((p) => !p.endsWith('/README.md') && !p.endsWith('/MANIFEST.md')))
const manifestSet = new Set(rows.filter((l) => l.includes('`external`') === false).map((l) => l.split('|')[1].trim().replace(/^`|`$/g, '')))
for (const p of onDiskSet) if (!manifestSet.has(p)) { console.log('NOT-IN-MANIFEST ' + p); bad++ }
for (const p of manifestSet) if (!onDiskSet.has(p)) { console.log('NOT-ON-DISK ' + p); bad++ }

process.exit(bad === 0 && payload === onDisk ? 0 : 1)
