// Print an inclusive line range of a file: node slice.mjs <file> <from> <to>
import { readFileSync } from 'node:fs'
const [file, from, to] = process.argv.slice(2)
const lines = readFileSync(file, 'utf8').split(/\r?\n/)
console.log(lines.slice(Number(from) - 1, Number(to)).map((line, index) => `${Number(from) + index}: ${line}`).join('\n'))
