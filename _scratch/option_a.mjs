// Option A: remove provably-dead CSS from App.css. Dry-run by default; pass --apply to write.
import { readFileSync, writeFileSync } from 'node:fs'
const CSS = 'd:/source_code/plushify/app/src/App.css'
const APPLY = process.argv.includes('--apply')
const src = readFileSync(CSS, 'utf8')

const spans = []
for (let j = 0; j + 1 < src.length; j++) if (src[j] === '/' && src[j + 1] === '*') { const e = src.indexOf('*/', j + 2); spans.push([j, e < 0 ? src.length : e + 2]); j = e < 0 ? src.length : e + 1 }
const jump = new Map()
for (const [s, e] of spans) for (let j = s; j < e; j++) jump.set(j, e)
const ce = (p) => jump.get(p) ?? -1
const skipWs = (from) => { let j = from; while (j < src.length && (/\s/.test(src[j]) || (src[j] === '/' && src[j + 1] === '*'))) j = (src[j] === '/') ? (ce(j) < 0 ? j + 1 : ce(j)) : j + 1; return j }
function findOpen(from, limit) { let j = from; while (j < limit) { const c = ce(j); if (c >= 0) { j = c; continue } if (src[j] === '{') return j; j++ } return -1 }
function findClose(openAt, limit) { let d = 0; for (let j = openAt; j < limit; j++) { const c = ce(j); if (c >= 0) { j = c; continue } if (src[j] === '{') d++; else if (src[j] === '}') { d--; if (!d) return j } } return limit - 1 }
function splitTop(from, to, sep) { const parts = []; let depth = 0, q = 0, start = from; for (let j = from; j < to; j++) { const c = ce(j); if (c >= 0 && c < to) { j = c; continue } const ch = src[j]; if (q) { if (ch === q) q = 0; continue } if (ch === '"' || ch === "'") { q = ch; continue } if (ch === '(' || ch === '[') depth++; else if (ch === ')' || ch === ']') depth--; else if (ch === sep && !depth) { parts.push([start, j]); start = j + 1 } } parts.push([start, to]); return parts }
const norm = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\s+/g, ' ').trim()
const lineAt = (pos) => src.slice(0, skipWs(pos)).split('\n').length
const trim = (a, b) => { while (a < b && /\s/.test(src[a])) a++; while (b > a && /\s/.test(src[b - 1])) b--; return [a, b] }
const rules = []
function walk(from, to, ctx) {
  let i = from
  for (;;) {
    const open = findOpen(i, to)
    if (open < 0) return
    const close = findClose(open, to)
    const head = norm(src.slice(i, open))
    if (/^@(keyframes|font-face|property)/.test(head)) { /* opaque body, skip */ }
    else if (head.startsWith('@')) walk(open + 1, close, ctx ? ctx + ' >> ' + head : head)
    else {
      const alts = []
      for (const [s, e] of splitTop(skipWs(i), open, ',')) { const [a, b] = trim(s, e); if (a < b) alts.push({ sel: norm(src.slice(a, b)), start: a, end: b }) }
      const decls = new Map()
      for (const [s, e] of splitTop(open + 1, close, ';')) {
        const [a, b] = trim(s, e)
        if (a >= b) continue
        const d = src.slice(a, b)
        const c = d.indexOf(':'); if (c < 0) continue
        const prop = d.slice(0, c).trim()
        let val = d.slice(c + 1).trim()
        const important = /!important$/i.test(val)
        decls.set(prop, { value: val.replace(/\s*!important$/i, ''), important, start: a, end: b, raw: d })
      }
      const line = lineAt(i)
      for (const alt of alts) rules.push({ ctx, sel: alt.sel, alts, decls, start: i, end: close + 1, bodyEnd: close, line })
    }
    i = close + 1
  }
}
walk(0, src.length, '')
const groups = new Map()
for (const r of rules) { const k = (r.ctx || 'ROOT') + ' ||| ' + r.sel; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r) }
const dupes = [...groups].filter(([, v]) => v.length > 1)
const shadowOf = (list, i, p, important) => list.slice(i + 1).find((o) => { const w = o.decls.get(p); return !!w && (!important || w.important) })
// rule entries that share one selector-list body: a declaration may only be removed when EVERY
// alternative in that body is shadowed, otherwise the sibling selector loses a live property.
// Two declarations interact even when their property NAMES differ, if one is a shorthand for the
// other (`border` covers `border-left`). Moving them into one rule would make order matter.
const related = (a, b) => a !== b && (a.startsWith(b + '-') || b.startsWith(a + '-'))
const byStart = new Map()
for (const r of rules) { if (!byStart.has(r.start)) byStart.set(r.start, []); byStart.get(r.start).push(r) }

const deadRules = [], deadDecls = [], merges = [], skipped = []
for (const [key, list] of dupes) {
  const props = new Set()
  list.forEach((r) => r.decls.forEach((_, p) => props.add(p)))
  const base = list[list.length - 1]
  const identical = list.slice(0, -1).every((r) => r.decls.size === base.decls.size && [...r.decls].every(([p, d]) => { const w = base.decls.get(p); return !!w && w.value === d.value && w.important === d.important }))
  const conflicts = []
  for (const r of list.slice(0, -1)) for (const [p, d] of r.decls) { const w = base.decls.get(p); if (w && (w.value !== d.value || w.important !== d.important)) conflicts.push(p) }
  let interleaved = 0
  for (let k = 0; k < list.length - 1; k++) { const lo = list[k].end, hi = list[k + 1].start; interleaved += rules.filter((x) => x.start >= lo && x.end <= hi && [...x.decls.keys()].some((p) => props.has(p))).length }

  const singletons = list.every((r) => r.alts.length === 1)
  const baseProps = [...base.decls.keys()]
  const shorthandClash = list.slice(0, -1).some((r) => [...r.decls.keys()].some((p) => baseProps.some((q) => related(p, q))))
  const mergeable = !identical && conflicts.length === 0 && interleaved === 0
  const c0 = mergeable && singletons && !shorthandClash
  if (c0) merges.push({ key, list, moved: list.slice(0, -1).reduce((n, r) => n + r.decls.size, 0) })
  else if (mergeable && !singletons) skipped.push({ key, why: 'selector list shares a body - merging would leak props to sibling selectors' })
  else if (mergeable && shorthandClash) skipped.push({ key, why: 'shorthand/longhand overlap across the copies - order would start to matter' })

  const merged = new Set(c0 ? list.slice(0, -1).map((r) => r.start) : [])
  for (let i = 0; i < list.length - 1; i++) {
    const r = list[i]
    if (merged.has(r.start)) continue
    const allDead = r.decls.size > 0 && [...r.decls].every(([p, d]) => shadowOf(list, i, p, d.important))
    if (allDead && r.alts.length === 1) deadRules.push({ key, line: r.line, start: r.start, end: r.end, text: norm(src.slice(r.start, r.end)), bytes: r.end - r.start })
    else for (const [p, d] of r.decls) {
      if (!shadowOf(list, i, p, d.important)) continue
      const allAltsShadowed = byStart.get(r.start).every((sib) => { const sl = groups.get((sib.ctx || 'ROOT') + ' ||| ' + sib.sel); return !!shadowOf(sl, sl.indexOf(sib), p, d.important) })
      if (!allAltsShadowed) { skipped.push({ key: key + '  prop ' + p, why: 'shared selector body: a sibling alternative still needs this property' }); continue }
      deadDecls.push({ key, line: r.line, prop: p, text: d.raw, start: d.start, end: d.end })
    }
  }
}
function declRange(d) {
  let i = d.end
  while (i < src.length && /\s/.test(src[i])) i++
  if (src[i] === ';') return [d.start, i + 1]
  let j = d.start - 1
  while (j >= 0 && /\s/.test(src[j])) j--
  if (src[j] === ';') return [j, d.end]
  return [d.start, d.end]
}
const edits = []
for (const r of deadRules) edits.push({ start: r.start, end: r.end, text: '', label: 'dead rule  ' + r.text.slice(0, 90) })
for (const d of deadDecls) { const [a, b] = declRange(d); edits.push({ start: a, end: b, text: '', label: 'dead decl  ' + d.text }) }
for (const m of merges) {
  const list = m.list, base = list[list.length - 1]
  const moved = list.slice(0, -1).flatMap((r) => [...r.decls.values()].map((d) => d.raw))
  for (const r of list.slice(0, -1)) edits.push({ start: r.start, end: r.end, text: '', label: 'merge out  ' + norm(src.slice(r.start, r.end)).slice(0, 80) })
  edits.push({ start: base.bodyEnd, end: base.bodyEnd, text: ' ' + moved.join('; ') + ';', label: 'merge in   ' + base.sel + '  <- ' + moved.length + ' decl(s)' })
}
// a selector-list body shares one decls Map, so the same declaration can be pushed once per
// alternative; keep one edit per byte range.
const seenEdits = new Set()
const uniq = edits.filter((e) => { const k = e.start + '|' + e.end + '|' + e.text; if (seenEdits.has(k)) return false; seenEdits.add(k); return true })
const dropped = edits.length - uniq.length
edits.length = 0
edits.push(...uniq)
edits.sort((a, b) => a.start - b.start || a.end - b.end)
let overlap = 0
for (let i = 1; i < edits.length; i++) if (edits[i].start < edits[i - 1].end) { overlap++; console.log('OVERLAP: ' + edits[i].label + '  vs  ' + edits[i - 1].label) }

console.log('group analysis: ' + dupes.length + ' duplicate groups, ' + groups.size + ' unique keys')
console.log('planned edits: ' + deadRules.length + ' whole dead rules, ' + deadDecls.length + ' dead declarations (' + dropped + ' duplicate edit(s) collapsed), ' + merges.length + ' C0 merges (' + merges.reduce((n, m) => n + m.list.length - 1, 0) + ' rules folded)')
console.log('skipped: ' + skipped.length)
skipped.forEach((s) => console.log('  - ' + s.key + '  (' + s.why + ')'))
console.log('overlaps: ' + overlap)
console.log('--- dead rules to delete ---')
deadRules.forEach((r) => console.log('  line ' + r.line + '  ' + r.bytes + 'b  ' + r.text.slice(0, 110)))
console.log('--- dead declarations to strike ---')
deadDecls.forEach((d) => console.log('  line ' + d.line + '  ' + d.key + '  ->  ' + d.text))
console.log('--- C0 merges ---')
merges.forEach((m) => console.log('  ' + m.key + '  x' + m.list.length + '  moving ' + m.moved + ' decl(s) into the last copy'))
let out = src
for (const e of [...edits].sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end)
const balance = (t) => { let d = 0; for (const ch of t) { if (ch === '{') d++; else if (ch === '}') d-- } return d }
const selCount = (t) => (t.match(/[{};]/g) || []).length
console.log('--- result ---')
console.log('bytes ' + src.length + ' -> ' + out.length + '   removed ' + (src.length - out.length))
console.log('lines ' + src.split('\n').length + ' -> ' + out.split('\n').length)
console.log('brace balance  before ' + balance(src) + '  after ' + balance(out) + '   (0 = balanced)')
console.log('comment pairs  before ' + (src.match(/\/\*/g) || []).length + '/' + (src.match(/\*\//g) || []).length + '  after ' + (out.match(/\/\*/g) || []).length + '/' + (out.match(/\*\//g) || []).length)
console.log('structural chars { } ;   before ' + selCount(src) + '  after ' + selCount(out) + '   (informational)')
if (overlap) { console.log('ABORT: overlapping edits'); process.exit(1) }
if (balance(out) !== 0) { console.log('ABORT: braces no longer balanced'); process.exit(1) }
if (APPLY) { writeFileSync(CSS, out); console.log('APPLIED -> ' + CSS) } else console.log('dry run only - pass --apply to write')




