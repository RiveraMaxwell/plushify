const fs = require('node:fs')
const path = require('node:path')
const root = 'd:/source_code/plushify'
const arch = path.join(root, 'archive/nesting-2026-11-07')

function walk(dir) {
  const out = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full))
    else out.push(full)
  }
  return out.sort()
}
function rel(p) { return path.relative(root, p).replace(/\\/g, '/') }
function bytes(p) { return fs.statSync(p).size }
function quote(p) { return `'${p.replace(/'/g, "''")}'` }
function restoreCommand(archiveRel, originRel) {
  const parent = originRel.slice(0, originRel.lastIndexOf('/'))
  return `powershell -NoProfile -Command "New-Item -ItemType Directory -Force -Path ${quote(parent)} | Out-Null; Copy-Item -LiteralPath ${quote(archiveRel)} -Destination ${quote(originRel)} -Force"`
}

const rows = []
for (const section of ['lab', 'nesting', 'print', 'docs', 'scratch']) {
  for (const file of walk(path.join(arch, section))) {
    const archivePath = rel(file)
    let origin
    let status
    if (section === 'lab') {
      origin = archivePath.replace('archive/nesting-2026-11-07/lab/', 'app/src/features/lab/')
      status = 'superseded'
    } else if (section === 'nesting') {
      origin = archivePath.replace('archive/nesting-2026-11-07/nesting/', 'nesting/')
      status = archivePath.includes('/SVGnest/') ? 'reference' : 'superseded'
    } else if (section === 'print') {
      origin = archivePath.replace('archive/nesting-2026-11-07/print/', 'app/src/features/print/')
      status = 'superseded'
    } else if (section === 'docs') {
      origin = archivePath.replace('archive/nesting-2026-11-07/docs/', 'app/docs/')
      status = origin.includes('2026-11-10-sparrow-pre-print') ? 'superseded' : 'reference'
    } else {
      origin = archivePath.replace('archive/nesting-2026-11-07/scratch/', '_scratch/')
      status = 'reference'
    }
    rows.push({ archivePath, origin, size: bytes(file), status, restore: restoreCommand(archivePath, origin) })
  }
}
const wasmPath = 'app/packages/sparrow-wasm/pkg/sparrow_lab_wasm_bg.wasm'
const manifestRows = rows.map((r) => `| \`${r.archivePath}\` | \`${r.origin}\` | ${r.size} | ${r.status} | \`${r.restore}\` |`)
manifestRows.push(`| \`${wasmPath}\` | build input in \`app/packages/sparrow-wasm/Cargo.toml\` | 0 | external | Rebuild with \`cd app && npm run wasm:sparrow\`; pinned Sparrow rev \`7f0e10f946f70a86138d3938548a13ee46464f39\`, jagua-rs \`0.8.3\` |`)
const manifest = `# Archive manifest\n\nEvery archived payload file is listed below. Byte counts are uncompressed. The generated build artifact is referenced, not copied.\n\nStatuses: \`superseded\` (retired implementation), \`reference\` (research/probe/vendored reference), \`promoted\` (copy remains in production), \`external\` (not copied).\n\n| path | origin | bytes | status | restore |\n|---|---|---:|---|---|\n${manifestRows.join('\n')}\n`
fs.writeFileSync(path.join(arch, 'MANIFEST.md'), manifest, 'utf8')

const totals = {}
for (const section of ['lab', 'nesting', 'print', 'docs', 'scratch']) {
  const files = walk(path.join(arch, section))
  totals[section] = { count: files.length, bytes: files.reduce((n, f) => n + bytes(f), 0) }
}
const summary = Object.entries(totals).map(([name, data]) => `| \`${name}/\` | ${data.count} | ${data.bytes} B (${(data.bytes / 1048576).toFixed(2)} MiB) |`).join('\n')
const readme = `# Nesting and Sparrow archive\n\nSnapshot date: 2026-11-15. This archive preserves the retired nesting lab, standalone nesting experiments, and the temporary \`/pre-print\` page. Production Print now uses the shared Sparrow layout in \`app/src/features/print/printLayout.ts\`; the lab and pre-print route are no longer shipped. The index and decisions remain in \`app/docs/sparrow-adoption-plan.md\`.\n\n## Contents\n\n| directory | files | uncompressed size |\n|---|---:|---:|\n${summary}\n\n\`lab/\` is the current \`app/src/features/lab/\` source snapshot; the promoted Sparrow implementation is intentionally not copied back into it. \`nesting/\` contains the standalone bench, lab, and vendored SVGnest. \`print/\` contains only the retired page and its test; the shared adapter and \`contourNest\` tier-2 fallback remain in the app (D3, §5.4). \`docs/\` has the archived nesting/Sparrow plans and pre-print plan/spec. \`scratch/\` is a selected probe subset, not the whole \`_scratch/\` directory.\n\n\`test_file/*.riverify\` remains at the repository root because \`nesting/lab/compare.ts\` reads it. The wasm build output is not copied: rebuild it with \`cd app && npm run wasm:sparrow\`. Source pins: Sparrow rev \`7f0e10f946f70a86138d3938548a13ee46464f39\`, jagua-rs \`0.8.3\`, recorded in \`app/packages/sparrow-wasm/Cargo.toml\`.\n\n## Restore\n\nEach payload file has an exact PowerShell inverse-copy command in \`MANIFEST.md\`. Run the desired row's command from the repository root. It recreates missing destination directories and restores one file without overwriting unrelated paths. To restore an entire archived directory, run all commands for its rows. App routes, Vite config, and CSS were intentionally unwired in Phase F; restore those separately from version control if rolling back the retirement.\n`
fs.writeFileSync(path.join(arch, 'README.md'), readme, 'utf8')
console.log(`manifest rows=${rows.length + 1}; totals: ` + Object.entries(totals).map(([k, v]) => `${k}=${v.count} files/${v.bytes}B`).join(', '))
