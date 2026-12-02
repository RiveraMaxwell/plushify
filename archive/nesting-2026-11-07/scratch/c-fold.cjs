// Folds the probe's jsonl shards into one table: <scale> pages rows, sparrow vs svgnest.
const fs = require('fs')
const [, , pattern, scale = 'pages'] = process.argv
const files = fs.readdirSync('_scratch').filter((name) => name.startsWith(pattern) && name.endsWith('.jsonl'))
const rows = []
for (const file of files) {
  for (const line of fs.readFileSync(`_scratch/${file}`, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue
    try {
      const row = JSON.parse(line)
      if (row.scale === scale) rows.push({ ...row, source: file })
    } catch { /* partial last line from a killed shard */ }
  }
}
rows.sort((a, b) => (a.fixture + a.arm + a.variant).localeCompare(b.fixture + b.arm + b.variant))
for (const row of rows) {
  console.log([row.fixture, row.arm, row.variant, `pages=${row.value}`, `cut=${row.cut}`, `missing=${row.missing}`, `overlaps=${row.overlaps}`, `outside=${row.outside}`, `gap=${row.gapViolations}`, row.error ? `ERR=${row.error}` : ''].filter(Boolean).join(' | '))
}
console.log(`total ${rows.length} rows from ${files.length} file(s)`)
