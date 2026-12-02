const fs = require('node:fs')
const rows = fs.readFileSync('_scratch/auto-row-results.jsonl', 'utf8')
  .split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line))
const fixtures = [...new Set(rows.map((row) => row.fixture))].sort()
if (rows.length !== fixtures.length * 4 || rows.some((row) => row.error || !Number.isFinite(row.pages))) {
  throw new Error(`Expected 4 successful width measurements per fixture; got ${rows.length} rows.`)
}
const byFixture = (fixture) => rows.filter((row) => row.fixture === fixture).sort((a, b) => a.offset - b.offset)
for (const fixture of fixtures) {
  const mine = byFixture(fixture)
  if (mine.length !== 4 || mine.some((row, offset) => row.offset !== offset)) throw new Error(`Incomplete offsets for ${fixture}.`)
  console.log(`${fixture}: ${mine.map((row) => `${row.columns}c=${row.pages}`).join(', ')}`)
}
const pages = (fixture, offset) => byFixture(fixture)[offset].pages
const base = fixtures.reduce((sum, fixture) => sum + pages(fixture, 0), 0)
for (const offset of [1, 2, 3]) {
  const total = fixtures.reduce((sum, fixture) => sum + pages(fixture, offset), 0)
  const wins = fixtures.filter((fixture) => pages(fixture, offset) < pages(fixture, 0)).length
  const regressions = fixtures.filter((fixture) => pages(fixture, offset) > pages(fixture, 0))
  console.log(`offset +${offset}: suite ${base} → ${total} (${((total - base) / base * 100).toFixed(1)}%), beats legal on ${wins}/${fixtures.length}; regressions: ${regressions.length ? regressions.map((fixture) => `${fixture} (+${pages(fixture, offset) - pages(fixture, 0)})`).join(', ') : 'none'}`)
}
