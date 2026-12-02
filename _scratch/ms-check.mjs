// ms-check.mjs — median solve ms per fixture/scale/preset, standard vs threads.
import { readFileSync, readdirSync } from 'node:fs'
const rows = []
for (const f of readdirSync('_scratch').filter((x) => /^sparrow-data-.*\.jsonl$/.test(x))) {
  for (const l of readFileSync(`_scratch/${f}`, 'utf8').split('\n').filter(Boolean)) {
    const r = JSON.parse(l)
    if (r.arm && r.arm.startsWith('sparrow') && /^seed[123]@30(-|$)/.test(r.variant)) {
      rows.push({ ...r, preset: r.variant.replace(/^seed\d+@\d+-?/, '') || 'standard' })
    }
  }
}
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) / 2)] }
const FIX = ['agumon', 'dragonite', 'grovyle', 'latias', 'miltank', 'primarina', 'umbreon']
console.log('fixture     scale  std_ms  thr_ms   delta')
let ts = 0, tt = 0
for (const scale of ['yard', 'pages']) {
  for (const f of FIX) {
    const s = rows.filter((r) => r.fixture === f && r.scale === scale && r.preset === 'standard')
    const t = rows.filter((r) => r.fixture === f && r.scale === scale && r.preset === 'threads')
    if (!s.length || !t.length) continue
    const sm = med(s.map((r) => r.ms)), tm = med(t.map((r) => r.ms))
    ts += sm; tt += tm
    console.log(`${f.padEnd(11)} ${scale.padEnd(6)} ${(sm / 1000).toFixed(1).padStart(6)} ${(tm / 1000).toFixed(1).padStart(7)} ${((tm - sm) / 1000).toFixed(1).padStart(8)}`)
  }
}
console.log('-'.repeat(44))
console.log(`${'SUITE'.padEnd(11)} ${'both'.padEnd(6)} ${(ts / 1000).toFixed(1).padStart(6)} ${(tt / 1000).toFixed(1).padStart(7)} ${((tt - ts) / 1000).toFixed(1).padStart(8)}  (${((tt - ts) / ts * 100).toFixed(1)}%)`)
