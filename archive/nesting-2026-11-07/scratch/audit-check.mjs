// audit-check.mjs — every sparrow record must be audit-clean (clause 4) and complete (clause 1).
// Usage: node _scratch/audit-check.mjs [variantSuffix]
import { readFileSync, readdirSync } from 'node:fs'
const suffix = process.argv[2] ?? ''
let total = 0
const bad = []
const counts = new Map()
for (const f of readdirSync('_scratch').filter((x) => /^sparrow-data-.*\.jsonl$/.test(x)).sort()) {
  for (const l of readFileSync(`_scratch/${f}`, 'utf8').split('\n').filter(Boolean)) {
    const r = JSON.parse(l)
    if (!r.arm || !r.arm.startsWith('sparrow')) continue
    if (suffix && !String(r.variant).endsWith(suffix)) continue
    total++
    const cls = /determinism/.test(String(r.variant)) ? 'determinism' : 'seed'
    counts.set(`${r.fixture}|${r.scale}|${cls}`, (counts.get(`${r.fixture}|${r.scale}|${cls}`) ?? 0) + 1)
    const problems = []
    if (r.value < 0) problems.push(`value ${r.value}`)
    if (r.error) problems.push(`error ${r.error}`)
    if ((r.missing ?? 0) !== 0) problems.push(`missing ${r.missing}`)
    if ((r.overlaps ?? 0) !== 0) problems.push(`overlaps ${r.overlaps}`)
    if ((r.outside ?? 0) !== 0) problems.push(`outside ${r.outside}`)
    if ((r.gapViolations ?? 0) !== 0) problems.push(`gapViolations ${r.gapViolations}`)
    if (problems.length) bad.push(`${f} ${r.fixture}/${r.scale}/${r.variant}: ${problems.join(', ')}`)
  }
}
console.log(`records: ${total}`)
// Seed-tagged arms run 3 seeds; the determinism arm runs seed 1 twice, so it is 2 per arm.
const per = (cls) => (cls === 'determinism' ? 2 : 3)
for (const [k, v] of [...counts].sort()) {
  const cls = k.split('|')[2]
  if (v % per(cls) !== 0) console.log(`  COUNT ${k} = ${v} (not a multiple of ${per(cls)})`)
}
console.log(bad.length ? `DIRTY:\n${bad.join('\n')}` : 'audit-clean: 0 overlaps, 0 outside, 0 gapViolations, 0 missing')
console.log(total > 0 && !bad.length && [...counts].every(([k, v]) => v % per(k.split('|')[2]) === 0) ? 'OK — every arm audit-clean' : 'CHECK ABOVE')
