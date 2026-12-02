// sparrow-summary.cjs — read-only inventory of _scratch/sparrow-data-*.jsonl
const { readFileSync, readdirSync } = require('node:fs')
const rows = readdirSync('_scratch').filter((f) => /^sparrow-data-.*\.jsonl$/.test(f)).flatMap((f) =>
  readFileSync(`_scratch/${f}`, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)))
console.log(`total records: ${rows.length}`)
const errs = rows.filter((r) => r.error)
console.log(`errors: ${errs.length}${errs.length ? ' -> ' + errs.map((e) => `${e.fixture}/${e.scale}/${e.variant}: ${e.error}`).join(' | ') : ''}`)
const byFile = {}
for (const r of rows) {
  const key = `${r.scale}/${r.arm}/${r.variant}`
  byFile[key] = byFile[key] || []
  byFile[key].push(r)
}
for (const key of Object.keys(byFile).sort()) {
  const list = byFile[key]
  const fixtures = [...new Set(list.map((r) => r.fixture))].sort()
  console.log(`${key.padEnd(34)} n=${String(list.length).padStart(2)}  ${fixtures.join(',')}`)
}
console.log('--- determinism records ---')
for (const r of rows.filter((r) => r.variant.startsWith('determinism')))
  console.log(`${r.fixture.padEnd(10)} ${r.scale.padEnd(6)} ${r.variant.padEnd(18)} value=${r.value}${r.detail ? ' detail=' + r.detail : ''}`)
