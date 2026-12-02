// Prints a 1-based line range of a file.
const fs = require('fs')
const [, , file, from = '1', to = '40'] = process.argv
const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/)
const start = Number(from) - 1
console.log(lines.slice(start, Number(to)).map((line, index) => `${start + index + 1}: ${line}`).join('\n'))
