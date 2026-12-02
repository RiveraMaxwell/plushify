import { readFileSync } from 'node:fs'
const s = readFileSync(process.argv[2], 'utf8')
const start = Number(process.argv[3])
const end = Number(process.argv[4])
console.log(s.slice(start, end))
