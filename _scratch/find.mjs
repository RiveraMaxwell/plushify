import { readFileSync } from 'node:fs'
// One arg, "path|||pattern" — the shell wrapper drops a second quoted arg.
const raw = process.argv[2].replace(/^"+|"+$/g, '')
const [file, pattern] = raw.split('|||')
const re = new RegExp(pattern)
const lines = readFileSync(file, 'utf8').split(/\r?\n/)
let hits = 0
lines.forEach((l, i) => { if (re.test(l)) { hits++; console.log(`${i + 1}: ${l.trim()}`) } })
console.log(`-- ${hits} hit(s) in ${lines.length} line(s)`)
