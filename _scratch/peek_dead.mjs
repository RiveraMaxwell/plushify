// Independent cross-check of the 9 "provably dead" rules: raw line scan, no CSS parser.
import { readFileSync } from 'node:fs'
const RAW = readFileSync('d:/source_code/plushify/app/src/App.css', 'utf8')
console.log('--- whole-file substring scan (findstr is unreliable on this file: line 89 has "70px" x2 but findstr reports nothing) ---')
for (const t of ['@layer', '@supports', 'revert', 'revert-layer', 'unset', 'initial', '!important', 'var(']) {
  let n = 0, i = -1; while ((i = RAW.indexOf(t, i + 1)) >= 0) n++
  console.log(`  ${t.padEnd(16)} ${n} occurrence(s)`)
}
console.log('--- raw .fabric-estimates rules ---')
let idx = -1
while ((idx = RAW.indexOf('.fabric-estimates', idx + 1)) >= 0) console.log('  line ' + RAW.slice(0, idx).split('\n').length + '  ' + RAW.slice(idx, idx + 120).split('}')[0].replace(/\s+/g, ' ') + '}')
console.log('--- where do the 5 unused class names appear? ---')
for (const t of ['.allowance-input', '.marking-guide', '.measure-toggle', '.replace-file', '.size-guide']) {
  let p = -1; const at = []
  while ((p = RAW.indexOf(t, p + 1)) >= 0) { const ln = RAW.slice(0, p).split('\n').length; const inIs = RAW.lastIndexOf(':is(', p) > RAW.lastIndexOf('}', p - 1); at.push('line ' + ln + (inIs ? ' [:is()]' : ' [plain]')) }
  console.log('  ' + t.padEnd(18) + (at.length ? at.join(', ') : 'NOT IN CSS'))
}
const lines = RAW.split('\n')
const needles = [
  '70px',
  'crosshair',
  '#090e0c',
  'grid-template-columns:96px 0 minmax(0,1fr)',
  'grid-template-columns:82px 0 minmax(0,1fr)',
  'grid-template-columns:48px 0 minmax(0,1fr)',
  'grid-template-columns:96px 1fr',
  'grid-template-columns:1fr',
  'grid-template-columns:82px var(--editor-info-width)',
  'grid-template-columns:96px var(--editor-info-width)',
  'grid-template-columns:48px var(--editor-info-width)',
  'left:calc(82px + var(--editor-info-width)',
  'left:calc(96px + var(--editor-info-width)',
  'left:calc(48px + var(--editor-info-width)',
  'min-width:70px;height:68px',
  'cursor:auto',
  'background:#090e0c',
  '.size-preview canvas{',
  '.markings-workspace{',
  'radial-gradient(circle at 50% 45%',
]
for (const n of needles) {
  const hits = []
  lines.forEach((l, i) => { let p = l.indexOf(n); while (p >= 0) { const sel = /^(.{0,46}?)\{/.exec(l.slice(0, p)) ; hits.push((i + 1) + ':' + (sel ? sel[1].split(/[,;{}]/).pop().trim() : '?')); p = l.indexOf(n, p + 1) } })
  console.log((hits.length + ' hit(s)  ').padEnd(12) + n.padEnd(52) + ' -> line ' + hits.join(', line '))
}
