// Concrete proposal: cut App.css into CONTIGUOUS chunks at major feature boundaries.
// Contiguous => concatenation is byte-identical => cascade provably unchanged.
// Measures how "pure" each chunk is, i.e. how much the split actually buys you.
import { readFileSync } from 'node:fs'
const CSS = 'd:/source_code/plushify/app/src/App.css'
const src = readFileSync(CSS, 'utf8')
const masked = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length))
const rules = []
const scan = (from, to, ctx) => {
  let p = from
  while (p < to) {
    const brace = masked.indexOf('{', p)
    if (brace === -1 || brace >= to) break
    const prelude = src.slice(p, brace).trim()
    let d = 1, q = brace + 1
    while (q < to && d > 0) { const c = masked[q]; if (c === '{') d++; else if (c === '}') d--; q++ }
    if (/^@(media|supports)/i.test(prelude)) scan(brace + 1, q - 1, prelude.replace(/\s+/g, ' '))
    else if (!/^@(keyframes|font-face|import|charset)/i.test(prelude) && prelude)
      rules.push({ start: p, end: q, selector: prelude.replace(/\s+/g, ' '), ctx })
    p = q
  }
}
scan(0, src.length, 'ROOT')
const FEATURES = [
  ['print', /(^|[\s,>+~])\.(print|calibration|cover-sheet|page-number|tile-guides|pattern-sheet|piece-swatch|color-guide)/],
  ['import', /(^|[\s,>+~])\.(import|wizard|dropzone|drop-icon|project-import|replace-file)/],
  ['pattern', /(^|[\s,>+~])\.(pattern|seam|piece-|marking|legend|map-|asset-|mirror|knife)/],
  ['preview', /(^|[\s,>+~])\.(viewport|preview|camera|gizmo|orientation|human|microwave|empty-preview|water|loading|logo-r)/],
  ['shell', /(^|[\s,>+~])\.(editor|workspace|topbar|brand|step|eyebrow|dashboard|project|delete-button|save-status|history|mode-switch|tool)/],
]
const featureOf = (s) => (FEATURES.find(([, rx]) => rx.test(s)) || ['misc'])[0]
for (const r of rules) r.feature = featureOf(r.selector)

// greedy: start a new chunk when we hit a run of >=MIN consecutive rules of a new feature
const MIN = 10
const chunks = []
let cur = null
for (let k = 0; k < rules.length; k++) {
  const f = rules[k].feature
  let runLen = 1
  while (k + runLen < rules.length && rules[k + runLen].feature === f) runLen++
  if (!cur || (runLen >= MIN && cur.feature !== f)) {
    cur = { feature: f, rules: [], start: rules[k].start }
    chunks.push(cur)
  }
  for (let j = 0; j < runLen; j++) cur.rules.push(rules[k + j])
  cur.end = rules[k + runLen - 1].end
  k += runLen - 1
}
console.log(`contiguous chunks at MIN=${MIN}: ${chunks.length}`)
let totalForeign = 0
for (const c of chunks) {
  const counts = {}
  for (const r of c.rules) counts[r.feature] = (counts[r.feature] || 0) + 1
  const foreign = c.rules.length - counts[c.feature]
  totalForeign += foreign
  const line = src.slice(0, c.start).split('\n').length
  console.log(`  L${String(line).padStart(4)} ${c.feature.padEnd(8)} ${String(c.rules.length).padStart(3)} rules, foreign ${String(foreign).padStart(3)} ${JSON.stringify(counts)}`)
}
console.log(`\ntotal rules landing in a file named after a DIFFERENT feature: ${totalForeign}/${rules.length} (${Math.round(totalForeign / rules.length * 100)}%)`)
const names = {}
for (const c of chunks) names[c.feature] = (names[c.feature] || 0) + 1
console.log(`features needing multiple numbered files:`, Object.entries(names).filter(([, n]) => n > 1))
