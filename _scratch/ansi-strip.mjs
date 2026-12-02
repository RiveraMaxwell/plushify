// node _scratch/ansi-strip.mjs <file> [pattern] — drop ANSI codes, print matching lines.
import { readFileSync } from 'node:fs'
const [file, pattern] = process.argv.slice(2)
const text = readFileSync(file, 'utf8').replace(/\u001b\[[0-9;]*m/g, '')
const re = pattern ? new RegExp(pattern) : null
for (const line of text.split(/\r?\n/)) if (!re || re.test(line)) console.log(line)
