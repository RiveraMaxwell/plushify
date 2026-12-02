// Inspect the sparrow records of a shard's JSONL: the gates, utilization and phase.
const { readFileSync } = require('fs')
for (const shard of process.argv.slice(2)) {
  const rows = readFileSync(`_scratch/sparrow-data-${shard}.jsonl`, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line))
  console.log(`== ${shard}`)
  for (const row of rows.filter((r) => r.arm === 'sparrow')) {
    console.log(`  ${row.scale.padEnd(5)} ${row.variant.padEnd(14)} value=${String(row.value).padStart(4)} missing=${row.missing} overlaps=${row.overlaps} outside=${row.outside} gap=${row.gapViolations} cut=${row.cut ?? '-'} util=${((row.utilization ?? 0) * 100).toFixed(1)}% phase=${row.phase ?? '-'}${row.error ? ' ERROR ' + row.error : ''}`)
  }
}
