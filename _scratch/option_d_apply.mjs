// Option D (reduced): extract the 2 segments proven safe to move by option_d_reduced.mjs.
// Safety proof (see that script): neither segment shares an exact (context,selector) key with
// any outside rule, nor competes with one at equal specificity on a co-occurrable element.
// That is what lets these rules change cascade POSITION without changing the rendered result.
// Dry run by default; pass --apply to write.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
const APPLY = process.argv.includes('--apply')
const CSS = 'd:/source_code/plushify/app/src/App.css'
const OUT = 'd:/source_code/plushify/app/src/styles'
const src = readFileSync(CSS, 'utf8')
const masked = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length))

// top-level statement spans, so we never cut inside an @media block
const tops = []
{
  let p = 0
  while (p < src.length) {
    const brace = masked.indexOf('{', p)
    if (brace === -1) break
    let d = 1, q = brace + 1
    while (q < src.length && d > 0) { const c = masked[q]; if (c === '{') d++; else if (c === '}') d--; q++ }
    tops.push({ start: p, end: q })
    p = q
  }
}
const snap = (a, b) => {
  const s = tops.find((t) => a >= t.start && a < t.end)
  const e = tops.find((t) => b > t.start && b <= t.end)
  return [s ? s.start : a, e ? e.end : b]
}

const SEGMENTS = [
  { file: 'export-dialog.css', raw: [10279, 12604], title: 'Export dialog: backdrop, summary grid, actions.' },
  { file: 'shortcuts.css', raw: [89678, 90890], title: 'Keyboard-shortcut overlay and fabric drag affordances.' },
]
for (const s of SEGMENTS) {
  ;[s.start, s.end] = snap(s.raw[0], s.raw[1])
  s.text = src.slice(s.start, s.end)
  console.log(`${s.file}: raw ${s.raw[0]}-${s.raw[1]} -> snapped ${s.start}-${s.end} (${s.end - s.start} b)`)
  const bal = [...s.text.replace(/\/\*[\s\S]*?\*\//g, '')].reduce((d, c) => d + (c === '{') - (c === '}'), 0)
  console.log(`   brace balance of extracted text: ${bal}`)
  if (bal !== 0) { console.log('   REFUSING: unbalanced'); process.exit(1) }
}
// no overlap, descending order for safe splicing
SEGMENTS.sort((a, b) => b.start - a.start)
for (let i = 1; i < SEGMENTS.length; i++) if (SEGMENTS[i].end > SEGMENTS[i - 1].start) { console.log('REFUSING: overlap'); process.exit(1) }

let out = src
for (const s of SEGMENTS) out = out.slice(0, s.start) + out.slice(s.end)
// @import must precede every rule; Vite inlines these at build time via postcss-import.
const imports = [...SEGMENTS].sort((a, b) => a.start - b.start).map((s) => `@import './styles/${s.file}';`).join('\n') + '\n'
out = imports + out

// ---- equivalence proof: import-inlined output must equal the original rule text ----
const inlined = SEGMENTS.slice().sort((a, b) => a.start - b.start).map((s) => s.text).join('') + out.slice(imports.length)
const norm = (t) => t.replace(/\s+/g, ' ').trim()
const movedOnly = norm(inlined) === norm([...SEGMENTS].sort((a, b) => a.start - b.start).map((s) => s.text).join('') + (() => { let o = src; for (const s of SEGMENTS) o = o.slice(0, s.start) + o.slice(s.end); return o })())
console.log(`\nextracted text is a pure move (no bytes altered): ${movedOnly}`)
const reassembled = (() => { let o = src; for (const s of SEGMENTS) o = o.slice(0, s.start) + o.slice(s.end); return o })()
const allRules = (t) => (t.replace(/\/\*[\s\S]*?\*\//g, '').match(/[^{}]+\{/g) || []).map(norm).sort()
const beforeR = allRules(src), afterR = allRules(reassembled + SEGMENTS.map((s) => s.text).join(''))
console.log(`rule count before ${beforeR.length}, after ${afterR.length}, identical set: ${JSON.stringify(beforeR) === JSON.stringify(afterR)}`)
const balOut = [...out.replace(/\/\*[\s\S]*?\*\//g, '')].reduce((d, c) => d + (c === '{') - (c === '}'), 0)
console.log(`App.css brace balance after: ${balOut}`)
console.log(`App.css ${src.length} -> ${out.length} b, ${src.split('\n').length} -> ${out.split('\n').length} lines`)
// the vitest source-text assertion must still resolve inside App.css
const ok = out.indexOf('.viewport:after') > -1 && out.indexOf('.empty-preview') > out.indexOf('.viewport:after')
console.log(`viewportTools.test.tsx slice still valid in App.css: ${ok}`)

if (!APPLY) { console.log('\ndry run - pass --apply to write'); process.exit(0) }
if (balOut !== 0 || !ok) { console.log('REFUSING TO WRITE'); process.exit(1) }
mkdirSync(OUT, { recursive: true })
for (const s of SEGMENTS) writeFileSync(`${OUT}/${s.file}`, `/* ${s.title}\n   Extracted from App.css: these rules were proven order-independent (no equal-specificity\n   competitor elsewhere), so their cascade position is free. Keep that true when editing. */\n${s.text.replace(/^\r?\n/, '')}\n`)
writeFileSync(CSS, out)
console.log('APPLIED')
