/** Print the vitest summary lines from a check.bat log. */
import { readFileSync } from 'fs'
const text = readFileSync(process.argv[2] ?? '_scratch/tests.txt', 'utf8').replace(/\u001b\[[0-9;]*m/g, '')
const lines = text.split(/\r?\n/).filter((line) => /Test Files|Tests |VITEST-EXIT|FAIL|✗|×/.test(line))
console.log(lines.length ? lines.join('\n') : 'no summary yet')
