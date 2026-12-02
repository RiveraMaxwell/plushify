// heads.mjs <file> — print markdown headings with line numbers.
import { readFileSync } from 'node:fs'
readFileSync(process.argv[2], 'utf8').split(/\r?\n/).forEach((l, i) => {
  if (/^#{2,3} /.test(l)) console.log(`${i + 1}: ${l}`)
})
