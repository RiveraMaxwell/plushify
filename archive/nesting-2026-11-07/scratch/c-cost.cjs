// Cost + page comparison: C2 (10-page block) vs C1 (1-page block) vs svgnest warm.
const fs = require('fs')
const FIXTURES = ['agumon', 'dragonite', 'grovyle', 'latias', 'miltank', 'primarina', 'umbreon']
const rows = []
for (const file of fs.readdirSync('_scratch')) {
  if (!file.startsWith('sparrow-data') || !file.endsWith('.jsonl')) continue
  for (const line of fs.readFileSync(`_scratch/${file}`, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue
    try { const row = JSON.parse(line); if (row.scale === 'pages') rows.push(row) } catch { /* half-written shard tail */ }
  }
}
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : undefined }
const pick = (fixture, test) => rows.filter((row) => row.fixture === fixture && row.arm === 'sparrow' && test(row.variant))
const c2 = (fixture) => pick(fixture, (v) => /^seed\d@(30|120)$/.test(v))
const c1 = (fixture) => pick(fixture, (v) => /^seed\d@30-c1$/.test(v))
const svg = (fixture) => rows.filter((row) => row.fixture === fixture && row.arm === 'svgnest-stack')

const line = (cells) => cells.map((cell) => String(cell).padEnd(11)).join(' | ')
console.log(line(['fixture', 'svg pgs', 'svg warm s', 'C2 pgs', 'C2 s', 'C1 pgs', 'C1 s', 'C2≤svg', 'C1≤svg']))
let t = { s: 0, c2: 0, c1: 0, sMs: 0, c2Ms: 0, c1Ms: 0 }
for (const fixture of FIXTURES) {
  const s = svg(fixture).find((row) => row.variant === 'warm') ?? svg(fixture)[0]
  const a = c2(fixture), b = c1(fixture)
  const c2p = median(a.map((r) => r.value)), c1p = median(b.map((r) => r.value))
  const c2ms = median(a.map((r) => r.ms)), c1ms = median(b.map((r) => r.ms))
  t.s += s.value; t.c2 += c2p; t.c1 += c1p; t.sMs += s.ms; t.c2Ms += c2ms; t.c1Ms += c1ms
  console.log(line([fixture, s.value, (s.ms / 1000).toFixed(1), c2p, (c2ms / 1000).toFixed(1), c1p, (c1ms / 1000).toFixed(1), c2p <= s.value ? 'yes' : `NO +${c2p - s.value}`, c1p <= s.value ? 'yes' : `NO +${c1p - s.value}`]))
}
console.log(line(['TOTAL', t.s, (t.sMs / 1000).toFixed(1), t.c2, (t.c2Ms / 1000).toFixed(1), t.c1, (t.c1Ms / 1000).toFixed(1), '', '']))
console.log(`\nC2 = ${t.c2} pages (${((t.s - t.c2) / t.s * 100).toFixed(1)}% vs svgnest) in ${(t.c2Ms / 1000).toFixed(1)} s sum`)
console.log(`C1 = ${t.c1} pages (${((t.s - t.c1) / t.s * 100).toFixed(1)}% vs svgnest) in ${(t.c1Ms / 1000).toFixed(1)} s sum`)
