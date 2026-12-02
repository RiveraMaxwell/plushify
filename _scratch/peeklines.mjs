import { readFileSync } from 'node:fs'
const file = process.argv[2]
const lines = readFileSync(file, 'utf8').split(/\r?\n/)
console.log('bytes:', readFileSync(file).length, 'lines:', lines.length)
console.log('argv:', JSON.stringify(process.argv.slice(2)))
for (const n of [105, 106, 107, 223, 243, 392, 438, 439, 443]) {
  console.log(`${n}: ${JSON.stringify(lines[n - 1])}`)
}
