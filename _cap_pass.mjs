import { readFileSync, writeFileSync } from 'node:fs'
const path = 'app/docs/CLOUD_SAVE_DESIGN.md'
let text = readFileSync(path, 'utf8')
const before = text
const pairs = [
  ['20 MiB', '15 MiB'],
  ['20 MB', '15 MB'],
  ['20971520', '15728640'],
  ['22 MiB', '17 MiB'],
  ['23.4 MB', '16.8 MB'],
  ['≤19 MiB', '≤14 MiB'],
]
for (const [from, to] of pairs) text = text.split(from).join(to)
writeFileSync(path, text)
console.log('changed', before !== text)
for (const needle of ['15 MiB', '15 MB', '15728640', '17 MiB', '16.8 MB', '≤14 MiB']) {
  console.log(needle, text.split(needle).length - 1)
}
for (const [i, line] of text.split('\n').entries()) if (/15 MiB|15 MB/.test(line)) console.log(i + 1, line.trim().slice(0, 140))
