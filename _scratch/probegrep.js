const fs = require('fs')
const file = 'd:/source_code/plushify/_scratch/sparrow-probe.ts'
const L = fs.readFileSync(file, 'utf8').split('\n')
const pat = /toSparrowInstance|sparrowSizeRun|sparrowPrintRun|runLab|sparrowBlock|sparrowRotate|SPARROW_ROTATE|rotate/
L.forEach((l, i) => { if (pat.test(l)) console.log((i + 1) + '| ' + l) })
