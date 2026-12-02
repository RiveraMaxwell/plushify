// Tail-filter a log file: node report.mjs <file> [regex]
import { readFileSync } from 'node:fs'
const [file, rx] = process.argv.slice(3 - 1 ? 2 : 2)
const text = readFileSync(process.argv[2], 'utf8')
const pat = process.argv[3] || 'EXIT|DONE|===|Test Files|Tests {2,}|built in|error TS|FAIL|cannot|Cannot'
const keep = text.split(/\r?\n/).filter((l) => new RegExp(pat, 'i').test(l))
console.log(keep.length ? keep.join('\n') : 'no matching lines (' + text.length + ' bytes read)')
void file; void rx
