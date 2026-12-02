// node s7stat.js <file> [startLine] [endLine]  — outline (md) or a 1-based line range
const fs = require('fs')
const [file, a, b] = process.argv.slice(2)
const lines = fs.readFileSync(file, 'utf8').split('\n')
if (a === undefined) {
  console.log('CHARS', fs.statSync(file).size, 'LINES', lines.length)
  lines.forEach((l, i) => { if (/^#{1,3} /.test(l)) console.log((i + 1) + ': ' + l) })
} else {
  const start = Number(a), end = b === undefined ? Number(a) : Number(b)
  for (let i = start; i <= Math.min(end, lines.length); i++) console.log(i + '| ' + lines[i - 1])
}
