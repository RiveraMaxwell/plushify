/** Truncate a file to its first N lines (probe housekeeping). */
import { readFileSync, writeFileSync } from 'fs'
const [path, count] = process.argv.slice(2)
const lines = readFileSync(path, 'utf8').split(/\r?\n/)
writeFileSync(path, `${lines.slice(0, Number(count)).join('\n')}\n`)
console.log(`kept ${count} of ${lines.length} lines`)
