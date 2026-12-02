const fs = require('fs')
const file = 'd:/source_code/plushify/app/src/features/lab/runLab.ts'
const L = fs.readFileSync(file, 'utf8').split('\n')
const show = (a, b) => { for (let i = a - 1; i < b; i++) console.log((i + 1) + '| ' + L[i]) }
show(126, 152)
console.log('---')
show(330, 450)
