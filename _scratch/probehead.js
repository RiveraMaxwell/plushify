const fs = require('fs')
const file = 'd:/source_code/plushify/_scratch/sparrow-probe.ts'
const L = fs.readFileSync(file, 'utf8').split('\n')
L.slice(0, 40).forEach((l, i) => console.log((i + 1) + '| ' + l))
