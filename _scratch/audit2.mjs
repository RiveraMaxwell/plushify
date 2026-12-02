// Sections C-F of the app audit.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const APP = 'd:/source_code/plushify/app'
const SRC = join(APP, 'src')
const all = []
;(function walk(dir) { for (const n of readdirSync(dir)) { const p = join(dir, n); statSync(p).isDirectory() ? walk(p) : all.push(p) } })(SRC)
const srcTs = all.filter((f) => ['.ts', '.tsx'].includes(f.slice(-3)) || f.endsWith('.tsx'))
const content = new Map(all.map((f) => [f, readFileSync(f, 'utf8')]))
const rel = (p, from = SRC) => relative(from, p).replace(/\\/g, '/')
const css = readFileSync(join(SRC, 'App.css'), 'utf8')
const jsAll = srcTs.filter((f) => !f.endsWith('.test.tsx') && !f.endsWith('.test.ts')).map((f) => content.get(f)).join('\n')

console.log('########## C. App.css selectors absent as literals in non-test src ##########')
const classes = new Set()
for (const m of css.matchAll(/\.([A-Za-z][A-Za-z0-9_-]*)/g)) classes.add(m[1])
const dead = []
for (const c of [...classes].sort()) {
  if (jsAll.includes(c)) continue
  const dash = c.lastIndexOf('-')
  const dyn = dash > 2 && jsAll.includes(c.slice(0, dash + 1) + '${')
  dead.push(`  .${c}${dyn ? '   <-- DYNAMIC PREFIX (keep)' : ''}`)
}
console.log(dead.join('\n'))
console.log(`  total=${classes.size}  absent-as-literal=${dead.length}`)

console.log('\n########## D. App.css duplicate selectors ##########')
const sel = new Map()
for (const m of css.matchAll(/(^|\})\s*([^{}@][^{}]*)\{/g)) for (const s of m[2].split(',')) { const k = s.trim().replace(/\s+/g, ' '); sel.set(k, (sel.get(k) || 0) + 1) }
const dups = [...sel].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1])
dups.slice(0, 25).forEach(([s, n]) => console.log(`  ${n}x  ${s}`))
console.log(`  duplicate selector kinds=${dups.length}  css bytes=${css.length}`)

console.log('\n########## E. App.tsx top-level declarations used once or less ##########')
const appTsx = readFileSync(join(SRC, 'App.tsx'), 'utf8')
for (const m of appTsx.matchAll(/^(?:export\s+)?(?:function|const|class)\s+([A-Za-z][A-Za-z0-9_$]*)/gm)) {
  const n = m[1]
  const inside = (appTsx.match(new RegExp('\\b' + n + '\\b', 'g')) || []).length
  const elsewhere = srcTs.filter((f) => !f.endsWith('App.tsx')).filter((f) => content.get(f).includes(n)).length
  if (inside <= 1 && elsewhere === 0) console.log(`  UNUSED: ${n}`)
}

console.log('\n########## F. files directly in app/ (scratch sweep) ##########')
const tracked = new Set(readFileSync('d:/source_code/plushify/_app_tracked.txt', 'utf8').split(/\r?\n/))
for (const n of readdirSync(APP)) {
  const full = join(APP, n)
  let st
  try { st = statSync(full) } catch { continue }
  if (!st.isFile()) continue
  console.log(`  ${(n + '                    ').slice(0, 22)} ${(st.size + 'B').padEnd(10)} mtime=${st.mtime.toISOString().slice(0, 10)}  tracked=${tracked.has(n)}`)
}

console.log('\n########## G. third-party imports actually used in src ##########')
const pkgs = new Set()
for (const f of srcTs) for (const m of content.get(f).matchAll(/from ['"]([^'".\/][^'"]*)['"]/g)) pkgs.add(m[1].split('/')[0] === '@' ? m[1].split('/').slice(0, 2).join('/') : m[1].split('/')[0])
console.log('  imports:', [...pkgs].sort().join(', '))
