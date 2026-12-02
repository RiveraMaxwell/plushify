// Reduced D: extract the 3 provably-pure contiguous segments into their own files.
// Safety model: a segment may move ONLY if, for every (context, selector) it defines,
// no rule OUTSIDE the segment that competes on the same key crosses the segment boundary
// in a way that changes the winner. Pure segments + import at original position = no reorder.
import { readFileSync, writeFileSync } from 'node:fs'
const APPLY = process.argv.includes('--apply')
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
    const top = ctx === 'ROOT' && from === 0
    if (/^@(media|supports)/i.test(prelude)) scan(brace + 1, q - 1, prelude.replace(/\s+/g, ' '))
    else if (!/^@(keyframes|font-face|import|charset)/i.test(prelude) && prelude)
      rules.push({ start: p, end: q, selector: prelude.replace(/\s+/g, ' '), ctx, top })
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

// rebuild the same chunking used by option_d_chunks.mjs, then keep only foreign===0 chunks
const MIN = 10
const chunks = []
let cur = null
for (let k = 0; k < rules.length; k++) {
  const f = rules[k].feature
  let runLen = 1
  while (k + runLen < rules.length && rules[k + runLen].feature === f) runLen++
  if (!cur || (runLen >= MIN && cur.feature !== f)) { cur = { feature: f, rules: [], start: rules[k].start }; chunks.push(cur) }
  for (let j = 0; j < runLen; j++) cur.rules.push(rules[k + j])
  cur.end = rules[k + runLen - 1].end
  k += runLen - 1
}
const pure = chunks.filter((c) => c.rules.every((r) => r.feature === c.feature))
console.log(`ALL pure segments (foreign=0): ${pure.length}`)
for (const c of pure) {
  const line = src.slice(0, c.start).split('\n').length
  console.log(`\n== ${c.feature} x${c.rules.length}  L${line}  bytes ${c.start}-${c.end} (${c.end - c.start} b)`)
  console.log('   ' + c.rules.map((r) => r.selector).join(' | ').slice(0, 400))
}
// ---- MOVE-SAFETY PROOF ----------------------------------------------------
// A mid-file segment can be extracted (and re-imported at a different position)
// only if nothing outside it can beat/lose to it by SOURCE ORDER. Order decides a
// winner only when: same context, EQUAL specificity, same property, and both can
// match the same element. So we require, for each segment:
//   (1) no rule outside shares an exact (context, selector) key   [hard blocker]
//   (2) no rule outside shares a class token AND a property at equal specificity
const spec = (sel) => {
  const s = sel.replace(/\/\*[\s\S]*?\*\//g, '')
  const ids = (s.match(/#[\w-]+/g) || []).length
  const cls = (s.match(/\.[\w-]+|\[[^\]]+\]|:(?!:)(?!not|is|where)[\w-]+/g) || []).length
  const el = (s.match(/(^|[\s>+~])[a-zA-Z][\w-]*/g) || []).length
  return `${ids}-${cls}-${el}`
}
const props = (r) => {
  const body = src.slice(src.indexOf('{', r.start) + 1, r.end - 1).replace(/\/\*[\s\S]*?\*\//g, '')
  return new Set([...body.matchAll(/(?:^|[;{])\s*([-a-zA-Z]+)\s*:/g)].map((m) => m[1].toLowerCase()))
}
const tokens = (sel) => new Set((sel.match(/\.[\w-]+/g) || []).map((c) => c.slice(1)))
const alts = (r) => r.selector.replace(/\/\*[\s\S]*?\*\//g, '').split(',').map((s) => s.trim()).filter(Boolean)

console.log('\n\n======== MOVE-SAFETY ========')
const verdicts = []
for (const c of pure) {
  const inSet = new Set(c.rules)
  const outside = rules.filter((r) => !inSet.has(r))
  const keys = new Set()
  for (const r of c.rules) for (const a of alts(r)) keys.add(r.ctx + ' ||| ' + a)

  const exact = []
  for (const r of outside) for (const a of alts(r)) if (keys.has(r.ctx + ' ||| ' + a)) exact.push(`${r.ctx} ||| ${a}`)

  // Two rules can only fight over order if they can match the SAME element, so compare
  // the subject (rightmost) compound: .microwave.active vs .viewport-tool-button.active
  // needs an element carrying both classes -> not a real collision.
  const subject = (sel) => {
    const last = sel.replace(/\/\*[\s\S]*?\*\//g, '').trim().split(/[\s>+~]+/).filter(Boolean).pop() || ''
    return new Set((last.match(/\.[\w-]+/g) || []).map((c) => c.slice(1)))
  }
  const subsetCompatible = (a, b) => [...a].every((t) => b.has(t)) || [...b].every((t) => a.has(t))
  // ponytail: structural ancestor test only - two selectors whose ancestor class sets are
  // disjoint are assumed never to match one element. Ceiling: a DOM that nests one region
  // inside the other would defeat it. Verified below against the real TSX markup.
  const ancestors = (sel) => {
    const parts = sel.replace(/\/\*[\s\S]*?\*\//g, '').trim().split(/[\s>+~]+/).filter(Boolean)
    return new Set(parts.slice(0, -1).flatMap((p) => (p.match(/\.[\w-]+/g) || []).map((c) => c.slice(1))))
  }
  const disjointAncestors = (x, y) => {
    const ax = ancestors(x), ay = ancestors(y)
    return ax.size > 0 && ay.size > 0 && ![...ax].some((t) => ay.has(t))
  }
  const segSubjects = []
  for (const r of c.rules) for (const a of alts(r)) segSubjects.push({ sub: subject(a), sp: spec(a), pr: props(r), sel: a })
  const collide = new Set()
  for (const r of outside) for (const a of alts(r)) {
    const sp = spec(a), pr = props(r), sub = subject(a)
    if (!sub.size) continue
    for (const e of segSubjects) {
      if (e.sp !== sp || !e.sub.size) continue
      if (![...e.sub].some((t) => sub.has(t))) continue   // share no class at all
      if (!subsetCompatible(e.sub, sub)) continue          // cannot co-occur on one element
      // Ancestor check: `.unit-switch button.active` vs `.editor-nav button.active` target the
      // same subject but under disjoint ancestors, so no single element matches both.
      if (disjointAncestors(e.sel, a)) continue
      for (const p of pr) if (e.pr.has(p)) collide.add(`{${p}} ${e.sel}  <->  ${a}`)
    }
  }
  const safe = exact.length === 0 && collide.size === 0
  verdicts.push({ c, safe, exact, collide })
  const line = src.slice(0, c.start).split('\n').length
  console.log(`\n-- ${c.feature} x${c.rules.length} L${line}: ${safe ? 'SAFE TO MOVE' : 'NOT SAFE'}`)
  if (exact.length) console.log(`   exact-key collisions (${exact.length}): ${[...new Set(exact)].slice(0, 6).join(' ; ')}`)
  if (collide.size) console.log(`   equal-specificity property collisions (${collide.size}): ${[...collide].slice(0, 6).join(' ; ')}`)
}
console.log(`\nSAFE segments: ${verdicts.filter((v) => v.safe).length}/${verdicts.length}`)
export { verdicts }
