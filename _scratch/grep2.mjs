import { readFileSync } from 'node:fs'
const f = process.argv[2]
const lines = readFileSync(f, 'utf8').split(/\r?\n/)
const needle = process.argv[3]
lines.forEach((l, i) => { if (l.includes(needle)) console.log(i + 1, l.trim()) })

