const fs = require('node:fs')
const file = 'd:/source_code/plushify/app/src/App.css'
const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/)
const needle = /\.(lab-studio|lab-controls|lab-page|lab-topbar|lab-project-pick|pre-print)/
const hits = []
lines.forEach((line, i) => { if (needle.test(line)) hits.push(i + 1) })
console.log('total lines=' + lines.length + ' hits=' + hits.length)
// Group consecutive hit lines into ranges, ±0, and show rule starts.
let ranges = []
for (const n of hits) {
  const last = ranges[ranges.length - 1]
  if (last && n - last[1] <= 1) last[1] = n
  else ranges.push([n, n])
}
console.log('ranges: ' + ranges.map(([a, b]) => (a === b ? a : a + '-' + b)).join(', '))
for (const [a, b] of ranges) {
  console.log(`--- ${a}-${b}`)
  for (let n = Math.max(1, a - 2); n <= Math.min(lines.length, b + 2); n++) {
    console.log(String(n).padStart(5) + '| ' + lines[n - 1].slice(0, 220))
  }
}
