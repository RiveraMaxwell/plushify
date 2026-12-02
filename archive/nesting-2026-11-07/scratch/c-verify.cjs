// Verifies the Phase C claim the plan rests on: zero defects on every sparrow print row.
const fs = require('fs')
let sparrow = 0, defects = 0, errors = 0
const bad = []
for (const file of fs.readdirSync('_scratch')) {
  if (!file.startsWith('sparrow-data') || !file.endsWith('.jsonl')) continue
  for (const line of fs.readFileSync(`_scratch/${file}`, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue
    let row
    try { row = JSON.parse(line) } catch { continue }
    if (row.scale !== 'pages' || row.arm !== 'sparrow') continue
    if (/determinism/.test(row.variant)) continue
    sparrow += 1
    const tally = (row.missing ?? 0) + (row.overlaps ?? 0) + (row.outside ?? 0) + (row.gapViolations ?? 0)
    if (row.error) errors += 1
    if (tally > 0) { defects += 1; bad.push(`${row.fixture} ${row.variant}: missing=${row.missing} overlaps=${row.overlaps} outside=${row.outside} gap=${row.gapViolations}`) }
  }
}
console.log(`sparrow print rows checked: ${sparrow}`)
console.log(`rows with defects: ${defects}${defects ? '\n' + bad.join('\n') : ''}`)
console.log(`rows with errors: ${errors}`)
