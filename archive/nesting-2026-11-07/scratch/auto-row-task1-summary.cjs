const fs = require('node:fs')
const rows = fs.readFileSync('_scratch/auto-row-results.jsonl', 'utf8').split(/\r?\n/).filter(Boolean).map(JSON.parse)
const fixtures = [...new Set(rows.map(({ fixture }) => fixture))]
let totalLegal = 0, totalBest = 0, totalSeconds = 0, anyError = false
console.log('| fixture | legal width | legal pages | widths measured | best measured | delta |')
console.log('|---|---:|---:|---:|---:|---:|')
for (const fixture of fixtures) {
  const data = rows.filter((row) => row.fixture === fixture).sort((a, b) => a.offset - b.offset)
  const legal = data[0]
  const valid = data.filter((row) => Number.isFinite(row.pages))
  const best = valid.reduce((a, b) => b.pages < a.pages ? b : a, legal)
  totalLegal += legal.pages
  totalBest += best.pages
  totalSeconds += data.reduce((sum, row) => sum + row.seconds, 0)
  anyError ||= data.some((row) => row.error)
  console.log(`| ${fixture} | ${legal.columns} | ${legal.pages} | ${data.map((r) => `${r.columns}c:${r.pages ?? 'ERROR'}`).join(', ')} | ${best.columns}c / ${best.pages} | ${best.pages - legal.pages >= 0 ? '+' : ''}${best.pages - legal.pages} |`)
}
console.log(`\nrows=${rows.length}; fixtures=${fixtures.length}; errors=${anyError ? 'yes' : 'none'}; measured solver time=${(totalSeconds / 60).toFixed(1)} min; legal=${totalLegal}; best=${totalBest}; best-vs-legal=${((totalBest-totalLegal)/totalLegal*100).toFixed(1)}%`)
