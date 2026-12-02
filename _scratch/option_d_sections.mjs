// Where are App.css's natural section boundaries? Comments + topical runs.
import { readFileSync } from 'node:fs'
const src = readFileSync('d:/source_code/plushify/app/src/App.css', 'utf8')
const lines = src.split('\n')

console.log('--- every comment line (candidate section header) ---')
lines.forEach((l, idx) => {
  const t = l.trim()
  if (t.startsWith('/*') || (t.includes('/*') && !t.startsWith('.') && !t.startsWith('@'))) {
    console.log(String(idx + 1).padStart(4), t.slice(0, 150))
  }
})

console.log('\n--- @media / @keyframes top-level line positions ---')
lines.forEach((l, idx) => {
  const t = l.trim()
  if (/^@(media|keyframes|font-face)/.test(t)) console.log(String(idx + 1).padStart(4), t.slice(0, 110))
})
