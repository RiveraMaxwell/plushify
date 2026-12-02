import { readFileSync } from 'node:fs'
const s = readFileSync(process.argv[2], 'utf8')
const needle = process.argv[3]
let i = s.indexOf(needle, Number(process.argv[4] ?? 0))
if (i < 0) { console.log('not found'); process.exit(0) }
console.log(s.slice(Math.max(0, i - Number(process.argv[5] ?? 600)), i + Number(process.argv[6] ?? 900)))
