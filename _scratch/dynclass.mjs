// Enumerate every class name built at runtime (template literals / concatenation) so the
// dead-class list can be checked against them.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
const SRC = 'd:/source_code/plushify/app/src'
const files = []
;(function walk(dir) { for (const n of readdirSync(dir)) { const p = join(dir, n); statSync(p).isDirectory() ? walk(p) : files.push(p) } })(SRC)
const src = files.filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
const dyn = []
for (const f of src) {
  const t = readFileSync(f, 'utf8')
  const rel = f.slice(SRC.length + 1).replace(/\\/g, '/')
  for (const m of t.matchAll(/`[^`]*\$\{[^`]*`/g)) if (/class|className=|=\s*`/.test(m[0].slice(0, 40)) || /-\$\{|\$\{[^}]*\}-/.test(m[0])) dyn.push([rel, m[0].replace(/\s+/g, ' ').slice(0, 120)])
  for (const m of t.matchAll(/className=\{[^`]{0,120}/g)) dyn.push([rel, m[0].replace(/\s+/g, ' ').slice(0, 120)])
}
console.log('=== runtime-built class expressions (' + dyn.length + ') ===')
for (const [f, d] of dyn) console.log('  ' + f + ' :: ' + d)

const dead = 'allowance-input archive-map calibration-controls editor-loading line-control-grid line-controls marking-fields marking-guide marking-tools measure-toggle nav-tooltip orientation-grid phase-label piece-info-label print-allowance print-basic print-eyebrow print-panel print-section-label print-tabs replace-file reset-orientation silhouette-grid size-guide size-split size-workspace size-workspace-head split-workspace tool-help'.split(' ')
const built = dyn.map(([, d]) => d).join(' ')
console.log('\n=== collisions: a dead name that a template could produce ===')
const hits = dead.filter((c) => {
  const pre = c.slice(0, c.lastIndexOf('-') + 1)
  const suf = c.slice(c.indexOf('-'))
  return built.includes(pre + '-${') || built.includes('-' + suf + '}') || built.includes('`' + c) || built.includes('\'' + c) || built.includes('"' + c)
})
console.log('  ' + (hits.length ? 'COLLISION: ' + hits.join(', ') : 'none — no runtime-built class matches any dead name'))
console.log('\n=== every template-literal class fragment in src (raw, for manual scan) ===')
for (const [f, d] of dyn) if (/\$\{/.test(d)) console.log('  ' + f + ' :: ' + d)
