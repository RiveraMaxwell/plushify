// Tail a log file: node _scratch/tail.mjs <file> [lines]
import { readFileSync } from 'node:fs'
const [file, n = '20'] = process.argv.slice(2)
const lines = readFileSync(file, 'utf8').split(/\r?\n/)
console.log(`lines: ${lines.length}`)
console.log(lines.slice(-Number(n)).join('\n'))
