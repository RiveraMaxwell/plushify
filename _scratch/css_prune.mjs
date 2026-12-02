// Phase 2: prune dead class rules from app/src/App.css by DELETING byte ranges only.
// Comment-aware scanner (App.css comments contain braces), APPLY=false => dry run + preview.
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const APPLY = true
const SRC = 'd:/source_code/plushify/app/src'
const CSS_PATH = join(SRC, 'App.css')
const PREVIEW = 'd:/source_code/plushify/_scratch/App.preview.css'
const files = []
;(function walk(dir) { for (const n of readdirSync(dir)) { const p = join(dir, n); statSync(p).isDirectory() ? walk(p) : files.push(p) } })(SRC)

const jsAll = files.filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n')
const testAll = files.filter((f) => /\.test\.tsx?$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n')
const otherCss = readFileSync(join(SRC, 'index.css'), 'utf8')
const css = readFileSync(CSS_PATH, 'utf8')

// ---- 0. comment spans: every structural scan must treat these as opaque ---------
const spans = []
for (let j = 0; j + 1 < css.length; j++) if (css[j] === '/' && css[j + 1] === '*') { const e = css.indexOf('*/', j + 2); spans.push([j, e < 0 ? css.length : e + 2]); j = e < 0 ? css.length : e + 1 }
const jumpTo = new Map()                                        /* position -> end of the comment covering it */
for (const [s, e] of spans) for (let j = s; j < e; j++) jumpTo.set(j, e)
const commentEnd = (p) => jumpTo.get(p) ?? -1
const codeIndexOf = (ch, from) => { let j = from; while (j < css.length) { const ce = commentEnd(j); if (ce >= 0) { j = ce; continue } if (css[j] === ch) return j; j++ } return -1 }
const codeSlice = (from, to, cb) => { let j = from; while (j < to) { const ce = commentEnd(j); if (ce >= 0 && ce < to) { j = ce; continue } cb(j); j++ } }

// ---- 1. dead class names --------------------------------------------------------
const defined = new Set()
for (const m of css.matchAll(/\.([A-Za-z][A-Za-z0-9_-]*)/g)) defined.add(m[1])
const dynamic = (c) => { const i = c.lastIndexOf('-'); return i > 2 && (jsAll.includes(c.slice(0, i) + '-${') || jsAll.includes(c.slice(0, i) + '-"') || jsAll.includes(c.slice(0, i) + "-'")) }
const dead = new Set()
for (const c of defined) if (!jsAll.includes(c) && !otherCss.includes(c) && !testAll.includes(c) && !dynamic(c)) dead.add(c)
const altIsDead = (alt) => { const first = alt.match(/\.([A-Za-z][A-Za-z0-9_-]*)/); return !!first && dead.has(first[1]) }

// ---- 2. walk rules, recording non-overlapping delete ranges ---------------------
const ranges = []
const dropped = [], pruned = []
const skip = (from) => { let j = from; for (;;) { while (j < css.length && (/\s/.test(css[j]) || (css[j] === '/' && css[j + 1] === '*'))) { if (css[j] === '/') { j = commentEnd(j); continue } j++ } const ce = commentEnd(j); if (ce >= 0) { j = ce; continue } return j } }
function closeOf(openAt, limit) { let d = 0; let j = openAt; while (j < limit) { const ce = commentEnd(j); if (ce >= 0) { j = ce; continue } if (css[j] === '{') d++; else if (css[j] === '}') { d--; if (!d) return j } j++ } return limit - 1 }
function scan(start, end) {
  let i = start
  while (i < end) {
    const openAt = codeIndexOf('{', i)
    if (openAt < 0 || openAt >= end) return
    const closeAt = closeOf(openAt, end)
    const head = css.slice(i, openAt).replace(/\/\*[\s\S]*?\*\//g, '').trim()
    if (/^@(keyframes|font-face)/.test(head)) { i = closeAt + 1; continue }
    if (/^@(media|supports|layer)/.test(head)) { scan(openAt + 1, closeAt); i = closeAt + 1; continue }
    const bounds = []
    let from = skip(i), depth = 0
    codeSlice(from, openAt, (j) => {
      const chx = css[j]
      if (chx === '(' || chx === '[') depth++
      else if (chx === ')' || chx === ']') depth--
      else if (chx === ',' && !depth) { bounds.push([from, j]); from = skip(j + 1) }   /* commas inside :is()/.attr[] stay inside their selector */
    })
    if (from < openAt) bounds.push([from, openAt])
    const alts = []
    for (const [s, e] of bounds) { let re = e; while (re > s && /\s/.test(css[re - 1])) re--; const text = css.slice(s, re).trim(); if (text) alts.push({ text, s, e: re }) }
    if (!alts.length) { i = closeAt + 1; continue }
    const doomed = alts.filter((a) => altIsDead(a.text))
    if (doomed.length === alts.length) {
      let delEnd = closeAt + 1
      while (css[delEnd] === ' ' || css[delEnd] === '\t') delEnd++
      if (css[delEnd] === '\r') delEnd++
      if (css[delEnd] === '\n') delEnd++
      ranges.push([alts[0].s, delEnd]); dropped.push(alts.map((a) => a.text).join(', ').slice(0, 80))
      i = delEnd                                                      /* never let a later range overlap this one */
      continue
    }
    if (doomed.length) {
// ---- 2b. group-aware delete ranges: never leave a dangling or empty selector list
const removeSet = new Set(doomed.map((a) => alts.indexOf(a)))
const runs = []
{
  let cur = null
  for (let idx = 0; idx < alts.length; idx++) {
    if (removeSet.has(idx)) { if (!cur) cur = [idx, idx]; else cur[1] = idx }
    else { if (cur) runs.push(cur); cur = null }
  }
  if (cur) runs.push(cur)
}
for (const [a1, a2] of runs) {
  const from = alts[a1].s
  const sepAfter = a2 + 1 < alts.length ? css.indexOf(',', alts[a2].e) : -1
  const sepBefore = a1 > 0 ? css.lastIndexOf(',', alts[a1].s) : -1
  ranges.push(sepAfter >= 0 ? [from, sepAfter + 1] : [sepBefore, alts[a2].e])   /* drop the separating comma with the group */
}
pruned.push(`${alts.map((x) => x.text).join(', ').slice(0, 74)}  ->  -[${doomed.map((x) => x.text).join(' | ')}]`)
    }
    i = closeAt + 1
  }
}
scan(0, css.length)

// ---- 3. apply deletions back-to-front, then drop emptied at-rule husks ----------
const sorted = ranges.sort((x, y) => y[0] - x[0])
let overlap = 0
for (let k = 0; k < sorted.length - 1; k++) { if (sorted[k][0] < sorted[k + 1][1]) overlap++; break }
let out = css
for (const [s, e] of sorted) out = out.slice(0, s) + out.slice(e)
for (let pass = 0; pass < 6; pass++) {
  const husks = [...out.matchAll(/@[a-z-]+[^{};]*\{\s*\}/g)].map((m) => [m.index, m.index + m[0].length])
  if (!husks.length) break
  for (const [s, e] of husks.reverse()) out = out.slice(0, s) + out.slice(e)
}
writeFileSync(PREVIEW, out)

// ---- 4. proofs ------------------------------------------------------------------
const bal = (() => { let d = 0; for (const ch of out) { if (ch === '{') d++; else if (ch === '}') { d--; if (d < 0) return 'stray-}' } } return d === 0 ? 'ok' : 'unclosed:' + d })()
const pairs = (s) => [(s.match(/\/\*/g) || []).length, (s.match(/\*\//g) || []).length]
const sq = (s) => s.replace(/\s+/g, '')
const sqCss = sq(css), sqOut = sq(out)
let hh = 0, deletionsOnly = true
for (const ch of sqOut) { const at = sqCss.indexOf(ch, hh); if (at < 0) { deletionsOnly = false; break } hh = at + 1 }
function ruleSet(text) {
  const set = new Map(), re = /([^{}]+)\{([^{}]*)\}/g
  let m
  while ((m = re.exec(text))) {
    const sel = m[1].replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').trim().replace(/\s*,\s*/g, ', ')
    if (sel.startsWith('@') || sel.includes('}')) continue
    const key = sel + '{' + m[2].replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').trim() + '}'
    set.set(key, (set.get(key) || 0) + 1)
  }
  return set
}
const before = ruleSet(css), afterSets = ruleSet(out)
const deadList = [...dead]
const broken = [...before.keys()].filter((k) => !afterSets.has(k) && !deadList.some((c) => k.includes('.' + c)))
console.log('DEAD CLASSES (' + dead.size + '):\n  ' + [...dead].sort().join(' '))
console.log('\nrules deleted: ' + dropped.length + '   shared rules pruned: ' + pruned.length + '   ranges: ' + ranges.length + '   overlaps: ' + overlap)
console.log('\npruned in place:\n' + (pruned.map((x) => '  ' + x).join('\n') || '  none'))
console.log('\ndeleted selectors:\n' + [...new Set(dropped)].map((x) => '  ' + x).join('\n'))
console.log('\nsize ' + css.length + ' -> ' + out.length + ' (' + (out.length - css.length) + ' bytes)')
console.log('brace balance:           ' + bal)
console.log('comment pairs:           ' + pairs(out).join('/') + ' (was ' + pairs(css).join('/') + ')')
console.log('deletions-only (chars):  ' + deletionsOnly)
console.log('LIVE RULES BROKEN (0):   ' + broken.length + (broken.length ? '\n  ' + broken.slice(0, 10).map((k) => '!! ' + k.slice(0, 110)).join('\n  ') : ''))
console.log('viewport region kept:    ' + (out.includes('.viewport:after') && out.includes('.empty-preview')))
const dangling = [...out.matchAll(/[^{}]*\{/g)].map((x) => x[0]).filter((head) => { const t = head.replace(/{[\s\S]*$/, '').replace(/\/\*[\s\S]*?\*\//g, '').trim(); return /,$/.test(t) || /^,/.test(t) || /,\s*,/.test(t) || /:is\(\s*\)|:where\(\s*\)|:not\(\s*\)/.test(t) })
console.log('dangling selector groups: ' + dangling.length + (dangling.length ? '\n  ' + dangling.slice(0, 8).map((x) => JSON.stringify(x.trim().slice(0, 110))).join('\n  ') : ''))
const heads = [...out.matchAll(/([^{}]+)\{/g)].map((x) => x[1].replace(/\/\*[\s\S]*?\*\//g, ''))
const liveHead = (needle) => heads.some((h) => h.includes(needle))
console.log('  gone: orientation-grid=' + !liveHead('.orientation-grid') + ' size-workspace=' + !liveHead('.size-workspace') + ' tool-help=' + !liveHead('.tool-help') + ' | kept: rotate-axis-x=' + liveHead('.rotate-axis-x') + ' save-status=' + liveHead('.save-status') + ' fabric-guide=' + liveHead('.fabric-guide'))
const [co, cc2] = pairs(out)
const safe = bal === 'ok' && deletionsOnly && broken.length === 0 && overlap === 0 && co === cc2 && dangling.length === 0
console.log('\nALL PROOFS PASS: ' + safe)
if (APPLY) { if (!safe) { console.log('REFUSING TO WRITE'); process.exit(1) } writeFileSync(CSS_PATH, out); console.log('APPLIED to App.css') } else console.log('DRY RUN - preview at _scratch/App.preview.css')
void codeSlice
