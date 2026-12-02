/** Print only the verdict lines of a vitest log. */
import { readFileSync } from 'fs'
const lines = readFileSync(process.argv[2], 'utf8').split('\n')
lines.forEach((line, index) => { if (/FAIL|failed|Test Files|Tests |×|Error/.test(line)) console.log(`${index + 1}: ${line}`) })
