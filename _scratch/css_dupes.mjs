// Audit duplicate selectors in app/src/App.css, grouped BY cascade context (@media etc.).
import { readFileSync, writeFileSync } from 'node:fs'
const CSS = 'd:/source_code/plushify/app/src/App.css'
const css = readFileSync(CSS, 'utf8')

const spans = []
for (let j = 0; j + 1 < css.length; j++) if (css[j] === '/' && css[j + 1] === '*') { const e = css.indexOf('*/', j + 2); spans.push([j, e < 0 ? css.length : e + 2]); j = e < 0 ? css.length : e + 1 }
const jump = new Map()
for (const [s, e] of spans) for (let j = s; j < e; j++) jump.set(j, e)
const ce = (p) => jump.get(p) ?? -1
const skipWs = (from) => { let j = from; while (j < css.length && (/\s/.test(css[j]) || (css[j] === '/' && css[j + 1] === '*'))) j = (css[j] === '/') ? (ce(j) < 0 ? j + 1 : ce(j)) : j + 1; return j }
function findOpen(from, limit) { let j = from; while (j < limit) { const c = ce(j); if (c >= 0) { j = c; continue } if (css[j] === '{') return j; j++ } return -1 }
function findClose(openAt, limit) { let d = 0; for (let j = openAt; j < limit; j++) { const c = ce(j); if (c >= 0) { j = c; continue } if (css[j] === '{') d++; else if (css[j] === '}') { d--; if (!d) return j } } return limit - 1 }
function splitTop(from, to, sep) {
  const parts = []; let depth = 0, q = 0, start = from
  for (let j = from; j < to; j++) {
    const c = ce(j); if (c >= 0 && c < to) { j = c; continue }
    const ch = css[j]
    if (q) { if (ch === q) q = 0; continue }
    if (ch === '"' || ch === "'") { q = ch; continue }
    if (ch === '(' || ch === '[') depth++
    else if (ch === ')' || ch === ']') depth--
    else if (ch === sep && !depth) { parts.push([start, j]); start = j + 1 }
  }
  parts.push([start, to])
  return parts
}
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ')
const norm = (s) => stripComments(s).replace(/\s+/g, ' ').trim()

const rules = []
const opaque = []
let order = -1
function walk(from, to, ctx) {
  let i = from
  for (;;) {
    const open = findOpen(i, to)
    if (open < 0) return
    const close = findClose(open, to)
    const head = norm(css.slice(i, open))
    if (/^@(keyframes|font-face|property)/.test(head)) opaque.push(head.slice(0, 40))
    else if (head.startsWith('@')) walk(open + 1, close, ctx ? ctx + ' >> ' + head : head)
    else {
      const alts = splitTop(skipWs(i), open, ',').map(([s, e]) => norm(css.slice(s, e))).filter(Boolean)
      const decls = new Map()
      for (const [s, e] of splitTop(open + 1, close, ';')) {
        const d = norm(css.slice(s, e)); if (!d) continue
        const c = d.indexOf(':'); if (c < 0) continue
        const prop = d.slice(0, c).trim()
        let val = d.slice(c + 1).trim()
        const important = /!important$/i.test(val)
        decls.set(prop, { value: val.replace(/\s*!important$/i, ''), important })
      }
      for (const sel of alts) rules.push({ ctx, sel, decls, start: i, end: close + 1, order: ++order })
    }
    i = close + 1
  }
}
walk(0, css.length, '')

const groups = new Map()
for (const r of rules) { const k = (r.ctx || 'ROOT') + ' ||| ' + r.sel; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r) }
const dupes = [...groups].filter(([, v]) => v.length > 1)
const sameBody = (a, b) => a.size === b.size && [...a].every(([p, d]) => { const o = b.get(p); return !!o && o.value === d.value && o.important === d.important })

for (const [key, list] of dupes) {
  const props = new Set()
  list.forEach((r) => r.decls.forEach((_, p) => props.add(p)))
  const base = list[list.length - 1]
  const conflict = []
  for (const r of list.slice(0, -1)) for (const [p, d] of r.decls) {
    const w = base.decls.get(p)
    if (w && (w.value !== d.value || w.important !== d.important)) conflict.push(p + ': ' + d.value + (d.important ? ' !i' : '') + ' -> kept ' + w.value + (w.important ? ' !i' : ''))
  }
  const identical = list.slice(0, -1).every((r) => sameBody(r.decls, base.decls))
  let interleaved = 0
  for (let k = 0; k < list.length - 1; k++) {
    const lo = list[k].end, hi = list[k + 1].start
    interleaved += rules.filter((x) => x.start >= lo && x.end <= hi && [...x.decls.keys()].some((p) => props.has(p))).length
  }
  base.dup = { key, count: list.length, identical, interleaved, conflict: [...new Set(conflict)], wasted: list.slice(0, -1).reduce((n, r) => n + (r.end - r.start), 0) }
}

// PROOF: a copy whose every declared property is re-declared by a LATER copy of the SAME
// selector in the SAME context can never win a cascade, so deleting it cannot change any
// computed style. (Identical selector + identical @media condition => identical element set.)
const deadCopies = []
for (const [key, list] of dupes) {
  for (let i = 0; i < list.length - 1; i++) {
    const r = list[i], later = list.slice(i + 1)
    const shadowed = r.decls.size > 0 && [...r.decls].every(([p, d]) => later.some((o) => { const w = o.decls.get(p); return !!w && (!d.important || w.important) }))
    const ruleLine = (pos) => css.slice(0, skipWs(pos)).split('\n').length
    const winsFrom = (r2) => { const out = []; for (const [p, d] of r2.decls) { const w = list.slice(i + 1).find((o) => { const x = o.decls.get(p); return !!x && (!d.important || x.important) }); if (w) out.push(p + ' <- line ' + css.slice(0, skipWs(w.start)).split('\n').length) } return out }
    if (shadowed) deadCopies.push({ key, line: ruleLine(r.start), text: norm(css.slice(r.start, r.end)), bytes: r.end - r.start, props: [...r.decls.keys()].length, winners: winsFrom(r) })
  }
}
const deadBytes = deadCopies.reduce((n, d) => n + d.bytes, 0)
const stillLive = dupes.length - new Set(deadCopies.map((d) => d.key)).size
// FINER: same proof per single declaration - a declaration whose property is re-declared by a
// later copy of the same selector in the same context can never win, so it can be removed from
// an otherwise live rule with zero visual change.
const deadDecls = []
for (const [key, list] of dupes) for (let i = 0; i < list.length - 1; i++) {
  const r = list[i], later = list.slice(i + 1)
  const wins = (p, d) => later.some((o) => { const w = o.decls.get(p); return !!w && (!d.important || w.important) })
  const ruleDead = r.decls.size > 0 && [...r.decls].every(([p, d]) => wins(p, d))
  for (const [p, d] of r.decls) if (wins(p, d)) deadDecls.push({ key, line: css.slice(0, skipWs(r.start)).split('\n').length, text: p + ':' + d.value + (d.important ? ' !important' : ''), bytes: p.length + d.value.length + 2, ruleDead })
}
const deadDeclBytes = deadDecls.reduce((n, d) => n + d.bytes, 0)
const strayDecls = deadDecls.filter((d) => !d.ruleDead)
const bothImportant = deadDecls.filter((d) => /!important$/.test(d.text)).length
const earlierImportantUnshadowable = [...dupes].reduce((n, [, list]) => {
  let c = 0
  for (let i = 0; i < list.length - 1; i++) for (const [p, d] of list[i].decls) {
    if (!d.important) continue
    const w = list.slice(i + 1).find((o) => o.decls.has(p))
    if (!w || !w.decls.get(p).important) c++                      // earlier !important beats a plain later decl -> NOT dead
  }
  return n + c
}, 0)
console.log('dead decls carrying !important: ' + bothImportant + '   earlier-!important decls the parser refused to call dead: ' + earlierImportantUnshadowable)

const winners = dupes.map(([, v]) => v[v.length - 1]).filter((w) => w.dup)
const bucket = (fn) => winners.filter(fn)
const safe = bucket((w) => w.dup.identical && w.dup.interleaved === 0)
const ordered = bucket((w) => w.dup.identical && w.dup.interleaved > 0)
const disj = bucket((w) => !w.dup.identical && w.dup.conflict.length === 0)
const disjSafe = disj.filter((w) => w.dup.interleaved === 0)
const disjRisky = disj.filter((w) => w.dup.interleaved > 0)
const conflict = bucket((w) => !w.dup.identical && w.dup.conflict.length > 0)
const wasted = (list) => list.reduce((n, w) => n + w.dup.wasted, 0)
const decisions = conflict.reduce((n, w) => n + w.dup.conflict.length, 0)

const bySel = new Map()
for (const r of rules) { if (!bySel.has(r.sel)) bySel.set(r.sel, new Set()); bySel.get(r.sel).add(r.ctx || 'ROOT') }
const crossCtx = [...bySel].filter(([, s]) => s.size > 1)

const L = []
const total = (n) => (n / 1024).toFixed(1) + ' KB'
L.push('### inventory')
L.push(`- app/src/App.css: ${css.length} bytes (${total(css.length)}), ${css.split('\n').length} lines`)
L.push(`- resolved rule entries (one per selector alternative, after @media expansion): ${rules.length}`)
L.push(`- @keyframes / @font-face blocks skipped as opaque: ${opaque.length}`)
L.push(`- unique (context, selector) keys: ${groups.size}`)
L.push(`- duplicate groups, same context AND same selector: ${dupes.length}`)
L.push('')
L.push(`- provably DEAD copies (every property re-declared by a later same-selector rule): ${deadCopies.length}`)
L.push(`  -> deleting these cannot change a single computed style. ${deadBytes} bytes (${total(deadBytes)}), zero QA needed.`)
L.push('')
L.push('- provably DEAD single declarations inside otherwise-live rules: ' + strayDecls.length + '  (all dead decls incl. whole-rule copies: ' + deadDecls.length + ', ' + deadDecls.reduce((n, d) => n + d.bytes, 0) + ' bytes)')
for (const d of strayDecls) L.push('  - line ' + d.line + '  ' + d.key + '  ->  ' + d.text)
L.push(`- duplicate groups whose copies still influence rendering: ${stillLive} of ${dupes.length}`)
L.push('')
L.push('| class | groups | dead bytes | merge verdict |')
L.push('|---|---|---|---|')
L.push(`| A identical body, nothing touching those props in between | ${safe.length} | ${wasted(safe)} | provably inert - delete without QA |`)
L.push(`| B identical body, but other rules with same props sit between | ${ordered.length} | ${wasted(ordered)} | NOT inert - order is load-bearing |`)
L.push(`| C0 same selector, disjoint props, no competitor in between | ${disjSafe.length} | ${wasted(disjSafe)} | SAFE to concatenate - no value moves, no order change |`)
L.push(`| C1 same selector, disjoint props, competitor(s) in between | ${disjRisky.length} | ${wasted(disjRisky)} | risky - concatenation rewrites cascade order |`)
L.push(`| D same selector, different values (real override) | ${conflict.length} | ${wasted(conflict)} | needs your eyes - ${decisions} individual value decisions |`)
L.push('')
L.push(`Additionally: ${crossCtx.length} selectors appear in MORE THAN ONE cascade context (root + @media etc.).`)
L.push('Those are legitimate responsive/print overrides, not duplication. Merging them would break narrow-screen or print rendering.')
L.push('')
L.push('### Z - provably dead copies (delete with a clear conscience, no screenshots needed)')
for (const d of deadCopies.sort((a, b) => b.bytes - a.bytes)) L.push(`- line ${d.line} - ${d.bytes}b  \`${d.text.slice(0, 190)}\`  |  won by: ${[...new Set(d.winners.map((w) => w.split(' <- ')[1]))].join(', ')}`)
L.push('')
L.push('### A - provably inert (zero visual change, no QA needed)')
for (const w of safe.sort((a, b) => b.dup.wasted - a.dup.wasted)) L.push(`- \`${w.dup.key}\` x${w.dup.count} - ${w.dup.wasted}b`)
L.push('')
L.push('### B - identical but load-bearing in the cascade (DO NOT delete or move)')
for (const w of ordered.sort((a, b) => b.dup.interleaved - a.dup.interleaved)) L.push(`- \`${w.dup.key}\` x${w.dup.count} - ${w.dup.interleaved} competing rule(s) in between`)
L.push('')
L.push('### C - disjoint properties (merge = move later props up into the earlier rule)')
for (const w of disj.sort((a, b) => b.dup.wasted - a.dup.wasted)) L.push(`- [${w.dup.interleaved === 0 ? 'C0 safe' : 'C1 risky'}] \`${w.dup.key}\` x${w.dup.count} - ${w.dup.wasted}b${w.dup.interleaved ? ' - ' + w.dup.interleaved + ' competitor(s) in between' : ''}`)
L.push('')
L.push('### D - value conflicts, newest wins today, each line is a real decision')
for (const w of conflict.sort((a, b) => b.dup.conflict.length - a.dup.conflict.length)) {
  L.push(`- \`${w.dup.key}\` x${w.dup.count}`)
  for (const c of w.dup.conflict.slice(0, 10)) L.push(`  - ${c}`)
}
L.push('')
L.push('### cross-context repeats (legitimate, keep) - top 20')
for (const [s, set] of crossCtx.sort((a, b) => b[1].size - a[1].size).slice(0, 20)) L.push(`- \`${s}\` in ${set.size}: ${[...set].join(' | ').slice(0, 160)}`)
writeFileSync('d:/source_code/plushify/_scratch/css_dupes.txt', L.join('\r\n'))
console.log(L.slice(0, 22).join('\n'))
console.log('\nreport -> _scratch/css_dupes.txt (' + L.length + ' lines)')

