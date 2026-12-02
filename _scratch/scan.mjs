// Scratch dead-code scanner for app/src. Not part of the app.
import { readFileSync, readdirSync, statSync, mkdirSync } from 'node:fs'
import { join, dirname, extname, resolve, relative } from 'node:path'

const ROOT = process.argv[2] || 'd:/source_code/plushify/app/src'

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}

const all = walk(ROOT)
const srcFiles = all.filter((f) => ['.ts', '.tsx'].includes(extname(f)) && !f.endsWith('.d.ts'))
const nonCode = all.filter((f) => !['.ts', '.tsx', '.d.ts'].includes(extname(f)))

const spec = new Map() // resolved abs path -> Set(importer)
function resolveSpec(from, s) {
  const base = resolve(dirname(from), s)
  const cands = [base + '.ts', base + '.tsx', base + '.js', base + '.jsx', join(base, 'index.ts'), join(base, 'index.tsx')]
  if (extname(base) && exists(base)) return base
  return cands.find(exists) || null
}
const existsSet = new Set(all)
function exists(p) { return existsSet.has(p) }

const importsOf = new Map()
for (const f of srcFiles) {
  const text = readFileSync(f, 'utf8')
  const set = new Set()
  const re = /(?:import|export)[\s\S]{0,300}?from\s+['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|require\(\s*['"]([^'"]+)['"]\s*\)/g
  let m
  while ((m = re.exec(text))) {
    const s = m[1] || m[2] || m[3]
    if (!s) continue
    if (s.startsWith('.')) {
      const r = resolveSpec(f, s)
      if (r) set.add(r)
      else set.add('UNRESOLVED:' + resolveSpec + s)
    } else set.add('PKG:' + s)
  }
  importsOf.set(f, set)
  for (const dep of set) {
    if (dep.startsWith('PKG:') || dep.startsWith('UNRESOLVED')) continue
    if (!spec.has(dep)) spec.set(dep, new Set())
    spec.get(dep).add(f)
  }
}

const rel = (p) => relative(ROOT, p).replace(/\\/g, '/')
const isTest = (p) => /\.test\.(ts|tsx)$/.test(p)
const ENTRY = [resolve(ROOT, 'main.tsx'), resolve(ROOT, 'workers/geometry.worker.ts')]

// ---- 1. orphan files (never imported) ----
const orphans = srcFiles.filter((f) => !isTest(f) && !ENTRY.includes(f) && !(spec.get(f) || new Set()).size)
// ---- 2. reachable set from entries (transitive) ----
const seen = new Set()
const stack = ENTRY.filter(exists)
while (stack.length) {
  const f = stack.pop()
  if (seen.has(f)) continue
  seen.add(f)
  for (const d of importsOf.get(f) || []) if (!d.startsWith('PKG:') && !d.startsWith('UNRESOLVED') && !seen.has(d)) stack.push(d)
}
const unreachable = srcFiles.filter((f) => !isTest(f) && !seen.has(f))

// ---- 3. per-export usage ----
const declRe = /^export\s+(?:default\s+)?(?:async\s+)?(?:function\*?|class|const|let|var|type|interface|enum)\s+([A-Za-z0-9_$]+)/gm
const braceRe = /^export\s*\{([^}]*)\}/gm
const exports = []
for (const f of srcFiles) {
  const text = readFileSync(f, 'utf8')
  const names = new Set()
  let m
  declRe.lastIndex = 0
  while ((m = declRe.exec(text))) names.add(m[1])
  braceRe.lastIndex = 0
  while ((m = braceRe.exec(text))) for (const part of m[1].split(',')) { const n = part.split(/\s+as\s+/).pop().trim(); if (n) names.add(n) }
  if (text.includes('export *')) names.add('*STAR*')
  for (const n of names) if (n !== 'default') exports.push({ file: f, name: n })
}
const otherText = new Map(srcFiles.map((f) => [f, readFileSync(f, 'utf8')]))
const unusedExports = []
for (const e of exports) {
  let count = 0
  const refs = []
  for (const [f, text] of otherText) {
    if (f === e.file) continue
    const rx = new RegExp(`\\b${e.name.replace(/\$/g, '\\$')}\\b`, 'g')
    const n = (text.match(rx) || []).length
    if (n) { count += n; refs.push(rel(f)) }
  }
  if (!count) unusedExports.push(e)
}

// ---- 4. css class usage ----
const cssFile = resolve(ROOT, 'App.css')
const css = readFileSync(cssFile, 'utf8')
const classNames = new Set()
for (const m of css.matchAll(/\.([A-Za-z][A-Za-z0-9_-]*)/g)) classNames.add(m[1])
const jsAll = srcFiles.filter((f) => !f.endsWith('.test.tsx')).map((f) => otherText.get(f)).join('\n')
const otherCss = readFileSync(resolve(ROOT, 'index.css'), 'utf8')
const unusedCss = [...classNames].filter((c) => !new RegExp(`\\b${c.replace(/-/g, '\\-')}\\b`).test(jsAll) && !new RegExp(`\\b${c}\\b`).test(otherCss))

// ---- 5. package deps usage ----
const pkg = JSON.parse(readFileSync(resolve(ROOT, '..', 'package.json'), 'utf8'))
const allSrcText = srcFiles.map((f) => otherText.get(f)).join('\n') + readFileSync(resolve(ROOT, '..', 'index.html'), 'utf8')
const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })
const unusedDeps = deps.filter((d) => !new RegExp(`['"]${d}(/|['"])`).test(allSrcText))

console.log('=== ORPHANS (never imported by anything) ===')
orphans.forEach((f) => console.log('  ' + rel(f)))
console.log('=== UNREACHABLE from main.tsx/worker (excluding tests) ===')
unreachable.forEach((f) => console.log('  ' + rel(f)))
console.log('=== NON-CODE FILES under src ===')
nonCode.forEach((f) => console.log('  ' + rel(f)))
console.log('=== UNUSED EXPORTS (symbol name appears in 0 other src files) ===')
for (const e of unusedExports) console.log('  ' + rel(e.file) + ' :: ' + e.name)
console.log('=== CSS classes in App.css never mentioned in src ts/tsx ===')
console.log('  count=' + unusedCss.length)
console.log('  ' + unusedCss.join(' '))
console.log('=== PACKAGE DEPS not referenced by bare import in src/index.html ===')
unusedDeps.forEach((d) => console.log('  ' + d))
