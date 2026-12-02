// Can a CONTIGUOUS (cascade-preserving) split land on near-pure feature segments?
import { readFileSync } from 'node:fs'
const CSS = 'd:/source_code/plushify/app/src/App.css'
const src = readFileSync(CSS, 'utf8')
const masked = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length))
const rules = []
const scanBlock = (from, to, context) => {
  let p = from
  while (p < to) {
    const brace = masked.indexOf('{', p)
    if (brace === -1 || brace >= to) break
    const prelude = src.slice(p, brace).trim()
    let d = 1, q = brace + 1
    while (q < to && d > 0) { const c = masked[q]; if (c === '{') d++; else if (c === '}') d--; q++ }
    if (/^@(media|supports)/i.test(prelude)) scanBlock(brace + 1, q - 1, prelude.replace(/\s+/g, ' '))
    else if (!/^@(keyframes|font-face|import|charset)/i.test(prelude) && prelude)
      rules.push({ start: p, end: q, selector: prelude.replace(/\s+/g, ' '), context, top: context === 'ROOT' })
    p = q
  }
}
scanBlock(0, src.length, 'ROOT')
const FEATURES = [
  ['print', /(^|[\s,>+~])\.(print|calibration|cover-sheet|page-number|tile-guides|pattern-sheet|piece-swatch|color-guide)/],
  ['import', /(^|[\s,>+~])\.(import|wizard|dropzone|drop-icon|project-import|replace-file)/],
  ['pattern', /(^|[\s,>+~])\.(pattern|seam|piece-|marking|legend|map-|asset-|mirror|knife)/],
  ['preview', /(^|[\s,>+~])\.(viewport|preview|camera|gizmo|orientation|human|microwave|empty-preview|water|loading|logo-r)/],
  ['shell', /(^|[\s,>+~])\.(editor|workspace|topbar|brand|step|eyebrow|dashboard|project|delete-button|save-status|history|mode-switch|tool)/],
]
const featureOf = (s) => (FEATURES.find(([, rx]) => rx.test(s)) || ['misc'])[0]
for (const r of rules) r.feature = featureOf(r.selector)

// run-length encode the feature sequence
const runs = []
for (const r of rules) {
  const last = runs[runs.length - 1]
  if (last && last.feature === r.feature) { last.n++; last.end = r.end }
  else runs.push({ feature: r.feature, n: 1, start: r.start, end: r.end })
}
console.log(`total rules ${rules.length}, runs ${runs.length}`)
const big = runs.filter((r) => r.n >= 10)
console.log(`runs with >=10 rules: ${big.length}, covering ${big.reduce((a, b) => a + b.n, 0)} rules`)
console.log(`runs with 1 rule (noise interruptions): ${runs.filter((r) => r.n === 1).length}`)
console.log('\n--- runs >= 8 rules (candidate contiguous segments) ---')
for (const r of runs.filter((x) => x.n >= 8)) {
  const line = src.slice(0, r.start).split('\n').length
  console.log(`L${String(line).padStart(4)}  ${r.feature.padEnd(8)} x${r.n}`)
}

// the vitest source-text constraint
const a = src.indexOf('.viewport:after'), b = src.indexOf('.empty-preview')
console.log(`\nvitest slice constraint: .viewport:after @${a} (L${src.slice(0, a).split('\n').length}), .empty-preview @${b} (L${src.slice(0, b).split('\n').length}), ordered=${a > -1 && b > a}`)
