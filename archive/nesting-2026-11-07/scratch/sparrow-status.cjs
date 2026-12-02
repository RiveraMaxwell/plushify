// One-line status per shard for polling the full comparison run.
const { existsSync, readdirSync, readFileSync } = require('fs')
for (const file of readdirSync('_scratch').filter((f) => /^sparrow-run-.*\.txt$/.test(f)).sort()) {
  const lines = readFileSync(`_scratch/${file}`, 'utf8').trim().split('\n')
  const data = `_scratch/sparrow-data-${file.replace(/^sparrow-run-|\.txt$/g, '')}.jsonl`
  const records = existsSync(data) ? readFileSync(data, 'utf8').trim().split('\n').filter(Boolean).length : 0
  console.log(`${file.replace(/^sparrow-run-|\.txt$/g, '').padEnd(6)} ${String(records).padStart(3)} rec | ${(lines[lines.length - 1] ?? '').replace(/[^\x20-\x7e]/g, '?').slice(0, 100)}`)
}
