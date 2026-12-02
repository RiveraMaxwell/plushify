// Option D feasibility: can App.css be split per feature WITHOUT reordering the cascade?
// A split is only safe if each feature's rules form a contiguous run, OR the interleaved
// foreign rules never share a (context, selector-target) that could change who wins.
import { readFileSync } from 'node:fs'
const CSS = 'd:/source_code/plushify/app/src/App.css'
const src = readFileSync(CSS, 'utf8')

// ---- comment-aware top-level rule scanner (App.css comments contain braces) ----
const masked = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length))
const rules = [] // {start,end,selector,context}
let i = 0
const scanBlock = (from, to, context) => {
  let p = from
  while (p < to) {
    const brace = masked.indexOf('{', p)
    if (brace === -1 || brace >= to) break
    const prelude = src.slice(p, brace).trim()
    // find matching close
    let d = 1, q = brace + 1
    while (q < to && d > 0) { const c = masked[q]; if (c === '{') d++; else if (c === '}') d--; q++ }
    if (/^@(media|supports)/i.test(prelude)) {
      scanBlock(brace + 1, q - 1, prelude.replace(/\s+/g, ' '))
    } else if (/^@(keyframes|font-face|import|charset)/i.test(prelude)) {
      // opaque
    } else if (prelude) {
      rules.push({ start: p, end: q, selector: prelude.replace(/\s+/g, ' '), context })
    }
    p = q
  }
}
scanBlock(0, src.length, 'ROOT')

// ---- feature assignment by selector prefix (the report's proposed split) ----
const FEATURES = [
  ['print', /(^|[\s,>+~])\.(print|calibration|cover-sheet|page-number|tile-guides|pattern-sheet|piece-swatch|color-guide)/],
  ['import', /(^|[\s,>+~])\.(import|wizard|dropzone|drop-icon|project-import|replace-file)/],
  ['pattern', /(^|[\s,>+~])\.(pattern|seam|piece-|marking|legend|map-|asset-|mirror|knife)/],
  ['preview', /(^|[\s,>+~])\.(viewport|preview|camera|gizmo|navigation-gizmo|orientation|human|microwave|empty-preview|water|loading|logo-r)/],
  ['shell', /(^|[\s,>+~])\.(editor|workspace|topbar|brand|step|eyebrow|dashboard|project|delete-button|save-status|history|mode-switch|tool)/],
]
const featureOf = (sel) => {
  for (const [name, rx] of FEATURES) if (rx.test(sel)) return name
  return 'misc'
}
for (const r of rules) r.feature = featureOf(r.selector)

// ---- 1. contiguity: how many times does the feature change as we walk the file? ----
let switches = 0
for (let k = 1; k < rules.length; k++) if (rules[k].feature !== rules[k - 1].feature) switches++
const counts = {}
for (const r of rules) counts[r.feature] = (counts[r.feature] || 0) + 1
console.log(`rules: ${rules.length}`)
console.log(`feature counts:`, counts)
console.log(`feature switches walking the file: ${switches}  (a clean split would be ~${Object.keys(counts).length - 1})`)

// ---- 2. the real risk: cross-feature overrides on the SAME (context, selector) ----
// If two rules share a key but belong to different features, splitting reorders them.
const byKey = new Map()
for (const r of rules) {
  for (const alt of r.selector.split(',').map((s) => s.trim()).filter(Boolean)) {
    const key = r.context + ' ||| ' + alt
    if (!byKey.has(key)) byKey.set(key, [])
    byKey.get(key).push(r)
  }
}
const crossFeature = []
for (const [key, rs] of byKey) {
  if (rs.length < 2) continue
  const fs = new Set(rs.map((r) => r.feature))
  if (fs.size > 1) crossFeature.push({ key, features: [...fs], n: rs.length })
}
console.log(`\nduplicate (context,selector) groups whose copies span >1 feature: ${crossFeature.length}`)
for (const c of crossFeature.slice(0, 25)) console.log(`  ${c.key}  x${c.n}  -> ${c.features.join(' + ')}`)

// ---- 3. property-level collisions between different selectors of different features ----
// e.g. .editor-shell (shell) sets grid-template-columns, .print-view (print) overrides it later.
const declRx = /([-a-zA-Z]+)\s*:/g
const propOwners = new Map() // prop -> Set(feature)
for (const r of rules) {
  const body = src.slice(src.indexOf('{', r.start) + 1, r.end - 1)
  const bodyMasked = body.replace(/\/\*[\s\S]*?\*\//g, '')
  for (const m of bodyMasked.matchAll(declRx)) {
    const prop = m[1].toLowerCase()
    if (prop.startsWith('--')) continue
    if (!propOwners.has(prop)) propOwners.set(prop, new Set())
    propOwners.get(prop).add(r.feature)
  }
}
let shared = 0
for (const [, fs] of propOwners) if (fs.size > 1) shared++
console.log(`\nproperties written by more than one feature: ${shared} / ${propOwners.size}`)
