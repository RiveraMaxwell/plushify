import { readFileSync } from 'node:fs'
const s = readFileSync('d:/source_code/plushify/app/src/App.css', 'utf8')
console.log('bytes', s.length, 'lines', s.split('\n').length)
let d = 0, min = 0
for (const c of s.replace(/\/\*[\s\S]*?\*\//g, '')) { if (c === '{') d++; else if (c === '}') { d--; if (d < min) min = d } }
console.log('brace balance', d, 'min depth', min)
const o = (s.match(/\/\*/g) || []).length, c2 = (s.match(/\*\//g) || []).length
console.log('comment pairs', o, '/', c2)
