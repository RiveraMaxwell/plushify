import { readFileSync } from 'node:fs'
const s = readFileSync(process.argv[2], 'utf8')
const needle = process.argv[3]
const idx = []
let i = -1
while ((i = s.indexOf(needle, i + 1)) >= 0) idx.push(i)
console.log(needle, 'count', idx.length, idx.join(','))
