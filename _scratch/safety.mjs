// Removal-safety checks.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
const SRC = 'd:/source_code/plushify/app/src'
const all = []
;(function walk(dir) { for (const n of readdirSync(dir)) { const p = join(dir, n); statSync(p).isDirectory() ? walk(p) : all.push(p) } })(SRC)
const tests = all.filter((f) => /\.test\.tsx?$/.test(f))
const deadClasses = 'allowance-input archive-map calibration-controls editor-loading line-control-grid line-controls marking-fields marking-guide marking-tools measure-toggle nav-tooltip orientation-grid phase-label piece-info-label print-allowance print-basic print-eyebrow print-panel print-section-label print-tabs replace-file reset-orientation size-guide size-split split-workspace tool-help size-workspace silhouette-grid'.split(' ')
console.log('### do TEST files reference the candidate-dead CSS classes? (breakage risk)')
for (const c of deadClasses) {
  const hits = tests.filter((f) => readFileSync(f, 'utf8').includes(c)).map((f) => relative(SRC, f))
  if (hits.length) console.log(`  .${c} -> ${hits.join(', ')}`)
}
console.log('  (blank = none of these classes appear in any test)')

console.log('\n### where does each dead class rule live in App.css (line numbers)?')
const cssLines = readFileSync(join(SRC, 'App.css'), 'utf8').split(/\r?\n/)
for (const c of deadClasses) {
  const lines = cssLines.map((l, i) => (new RegExp('\\.' + c + '(?![A-Za-z0-9_-])').test(l) ? i + 1 : 0)).filter(Boolean)
  console.log(`  .${c.padEnd(22)} lines: ${lines.join(',')}`)
}

console.log('\n### @react-three/* and other deps: which import paths are used')
for (const pkg of ['@react-three/drei', '@react-three/fiber', 'three', 'zustand', 'dexie', 'fflate', 'clipper-lib', 'react-router-dom', '@types/clipper-lib']) {
  const hits = all.filter((f) => ['.ts', '.tsx'].includes(f.slice(-3)) || f.endsWith('.tsx')).filter((f) => readFileSync(f, 'utf8').includes(pkg))
  console.log(`  ${(pkg + '                    ').slice(0, 22)} used-in=${hits.length ? hits.map((f) => relative(SRC, f).replace(/\\/g, '/')).slice(0, 5).join(', ') : 'NONE'}`)
}
console.log('\n### three/addons + node: modules used')
for (const t of ['three/addons', "from 'node:", 'lucide', 'jsdom']) {
  const hits = all.filter((f) => readFileSync(f, 'utf8').includes(t))
  console.log(`  ${(t + '            ').slice(0, 16)} -> ${hits.map((f) => relative(SRC, f).replace(/\\/g, '/')).slice(0, 6).join(', ') || 'NONE'}`)
}
