const fs = require('fs')
const file = 'd:/source_code/plushify/_scratch/sparrow-probe.ts'
const L = fs.readFileSync(file, 'utf8').split('\n')
const show = (a, b) => { for (let i = a - 1; i < b; i++) console.log((i + 1) + '| ' + L[i]) }
show(210, 250)
console.log('=== 325-345 ===')
show(325, 345)
console.log('=== 425-460 ===')
show(425, 460)
