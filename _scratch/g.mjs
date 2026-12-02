// g.mjs <file> <pattern> — strip ANSI, print matching lines with line numbers.
import { readFileSync } from 'node:fs'
const [file, pat] = process.argv.slice(2)
readFileSync(file, 'utf8').replace(/\u001b\[[0-9;]*m/g, '').split(/\r?\n/).forEach((l, i) => {
  if (new RegExp(pat).test(l)) console.log(`${i + 1}: ${l}`)
})
