// print-lines.cjs <file> <from> <to> — debug helper
const [file, from, to] = process.argv.slice(2)
const lines = require('fs').readFileSync(file, 'utf8').split(/\r?\n/)
const a = Math.max(1, Number(from) || 1)
const b = Math.min(lines.length, Number(to) || lines.length)
for (let i = a; i <= b; i++) console.log(i + ': ' + lines[i - 1])
