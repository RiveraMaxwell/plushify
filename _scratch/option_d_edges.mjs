import { readFileSync } from 'node:fs'
const src = readFileSync('d:/source_code/plushify/app/src/App.css', 'utf8')
for (const [a, b] of [[10279, 12604], [89678, 90890]]) {
  console.log(`\n===== ${a}-${b} =====`)
  console.log('PRECEDING 90:', JSON.stringify(src.slice(a - 90, a)))
  console.log('HEAD 120:', JSON.stringify(src.slice(a, a + 120)))
  console.log('TAIL 120:', JSON.stringify(src.slice(b - 120, b)))
  console.log('FOLLOWING 220:', JSON.stringify(src.slice(b, b + 220)))
}
