// sweep-compare.cjs — §14 preset-sweep readout: fast vs standard, per fixture and scale.
const fs = require('fs')

const rows = []
for (const f of fs.readdirSync('_scratch')) {
  if (!/^sparrow-data-.*\.jsonl$/.test(f)) continue
  for (const l of fs.readFileSync('_scratch/' + f, 'utf8').split('\n').filter(Boolean)) {
    const r = JSON.parse(l)
    if (r.arm && r.arm.startsWith('sparrow')) rows.push(r)
  }
}

const med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) / 2)] }
const by = new Map()
for (const r of rows) {
  // Ladder seeds only (1..3 at the 30 s budget); the S2 passes also wrote a 120 s budget and a
  // determinism arm at the same labels.
  if (!/^seed[123]@30(-|$)/.test(r.variant)) continue
  // variant is the seed label (`seed1@30`, `seed1@30-fast`); the preset is its suffix.
  const preset = r.variant.replace(/^seed\d+@\d+-?/, '') || 'standard'
  const k = `${r.fixture}|${r.scale}|${preset}`
  if (!by.has(k)) by.set(k, [])
  by.get(k).push(r)
}

const FIXTURES = ['agumon', 'dragonite', 'grovyle', 'latias', 'miltank', 'primarina', 'umbreon']
const SCALES = ['yard', 'pages']
// Whatever the dataset actually holds, so a new lever needs no edit here.
const PRESETS = [...new Set([...by.keys()].map(k => k.split('|')[2]))].sort()

console.log('fixture     scale  preset     seeds                    med  min  max  spread')
console.log('-'.repeat(78))
for (const fixture of FIXTURES) {
  for (const scale of SCALES) {
    for (const preset of PRESETS) {
      const rs = by.get(`${fixture}|${scale}|${preset}`)
      if (!rs) continue
      const v = rs.map(r => r.value)
      const m = med(v), mn = Math.min(...v), mx = Math.max(...v)
      console.log(`${fixture.padEnd(11)} ${scale.padEnd(6)} ${preset.padEnd(10)} ${v.join(',').padEnd(24)} ${String(m).padStart(4)} ${String(mn).padStart(4)} ${String(mx).padStart(4)} ${((mx - mn) / m * 100).toFixed(1)}%`)
    }
  }
}

// §13 (7) bar: an arm better on >= 5/7 fixtures, no worse on the rest. §14 asked it of `fast`, §15 of
// `threads`; the loop below answers it for whichever arms have data, `standard` being the reference.
for (const arm of PRESETS.filter(p => p !== 'standard')) {
  console.log(`\n${arm} vs standard (median)`)
  console.log('fixture     scale  arm   std   delta')
  console.log('-'.repeat(40))
  const suite = { yard: {}, pages: {} }
  const tally = { yard: { better: 0, worse: 0, same: 0 }, pages: { better: 0, worse: 0, same: 0 } }
  for (const fixture of FIXTURES) {
    for (const scale of SCALES) {
      const f = by.get(`${fixture}|${scale}|${arm}`)
      const s = by.get(`${fixture}|${scale}|standard`)
      if (!f || !s) continue
      const fm = med(f.map(r => r.value)), sm = med(s.map(r => r.value))
      const d = fm - sm
      const flag = d < 0 ? `  <-- ${arm} better` : d > 0 ? `  <-- ${arm} WORSE` : ''
      console.log(`${fixture.padEnd(11)} ${scale.padEnd(6)} ${String(fm).padStart(4)} ${String(sm).padStart(4)} ${String(d).padStart(6)}${flag}`)
      tally[scale][d < 0 ? 'better' : d > 0 ? 'worse' : 'same']++
      suite[scale][arm] = (suite[scale][arm] ?? 0) + fm
      suite[scale].std = (suite[scale].std ?? 0) + sm
    }
  }
  console.log('-'.repeat(40))
  for (const scale of SCALES) {
    if (suite[scale][arm] == null) continue
    const d = suite[scale][arm] - suite[scale].std
    const t = tally[scale]
    const verdict = t.better >= 5 && t.worse === 0 ? 'PASS' : t.better >= 5 ? `partial (${t.worse} worse)` : 'FAIL'
    console.log(`${'SUITE'.padEnd(11)} ${scale.padEnd(6)} ${String(suite[scale][arm]).padStart(4)} ${String(suite[scale].std).padStart(4)} ${String(d).padStart(6)}  ${t.better} better / ${t.same} same / ${t.worse} worse -> ${verdict}`)
  }
}
