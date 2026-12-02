import { readFileSync } from 'node:fs'
const file = process.argv[2]
const from = Number(process.argv[3] ?? 1), to = Number(process.argv[4] ?? 9999)
const lines = readFileSync(file, 'utf8').split('\n')
console.log(lines.slice(from - 1, to).map((line, index) => `${from + index} | ${line}`).join('\n'))
