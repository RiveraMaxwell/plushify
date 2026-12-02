/** Print every summary line (the `[n/7]` rows) from a lab-run log. */
import { readFileSync } from 'fs'
const lines = readFileSync(process.argv[2] ?? '_scratch/lab-run.txt', 'utf8').split(/\r?\n/)
for (const line of lines) if (/^[\s\S]*\[\d\/\d\]/.test(line) || line.startsWith('EXIT')) console.log(line.replace(/\u001b\[[0-9;]*m/g, ''))
