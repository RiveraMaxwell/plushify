// Phase C decision table: strip+slice (C2) vs per-page bridge (C1) vs shelf/contour, all 7 fixtures.
const fs = require('fs')
const FIXTURES = ['agumon', 'dragonite', 'grovyle', 'latias', 'miltank', 'primarina', 'umbreon']
const rows = []
for (const file of fs.readdirSync('_scratch')) {
  if (!file.startsWith('sparrow-data') || !file.endsWith('.jsonl')) continue
  for (const line of fs.readFileSync(`_scratch/${file}`, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue
    try { const row = JSON.parse(line); if (row.scale === 'pages') rows.push(row) } catch { /* half-written shard tail */ }
  }
}
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : undefined }
const pick = (fixture, test) => rows.filter((row) => row.fixture === fixture && row.arm === 'sparrow' && test(row.variant))
const c2 = (fixture) => pick(fixture, (variant) => /^seed\d@(30|120)$/.test(variant))
const c1 = (fixture) => pick(fixture, (variant) => /^seed\d@30-c1$/.test(variant))
const spine = (fixture, arm, variant) => rows.filter((row) => row.fixture === fixture && row.arm === arm && row.variant === variant)

const line = (cells) => cells.map((cell) => String(cell).padEnd(10)).join(' | ')
console.log(line(['fixture', 'svgnest', 'C2 pages', 'C1 pages', 'ΔC1', 'C2 cut', 'C1 cut', 'defects']))
let sumS = 0, sumC2 = 0, sumC1 = 0
for (const fixture of FIXTURES) {
  const svg = median(spine(fixture, 'svgnest-stack', 'warm').map((row) => row.value))
  const a = c2(fixture), b = c1(fixture)
  const c2Pages = median(a.map((row) => row.value)), c1Pages = median(b.map((row) => row.value))
  const defects = [...a, ...b].reduce((count, row) => count + (row.missing ?? 0) + (row.overlaps ?? 0) + (row.outside ?? 0) + (row.gapViolations ?? 0) + (row.error ? 1 : 0), 0)
  const best = (list) => median(list.map((row) => row.cut ?? 0))
  sumS += svg ?? 0; sumC2 += c2Pages ?? 0; sumC1 += c1Pages ?? 0
  console.log(line([fixture, svg, c2Pages, c1Pages, c1Pages === undefined ? '-' : `${(((c1Pages - c2Pages) / c2Pages) * 100).toFixed(1)}%`, best(a), best(b), defects]))
}
console.log(line(['TOTAL', sumS, sumC2, sumC1, `${(((sumC1 - sumC2) / sumC2) * 100).toFixed(1)}%`, '', '', '']))
const worse = FIXTURES.filter((fixture) => median(c2(fixture).map((row) => row.value)) > median(spine(fixture, 'svgnest-stack', 'warm').map((row) => row.value)))
console.log(`\nfixtures where sparrow is worse than svgnest warm: ${worse.length ? worse.join(', ') : 'none'}`)
const c1Worse = FIXTURES.filter((fixture) => (median(c1(fixture).map((row) => row.value)) ?? 0) > (median(c2(fixture).map((row) => row.value)) ?? 0))
console.log(`fixtures where C1 is worse than C2: ${c1Worse.length ? c1Worse.join(', ') : 'none'}`)
