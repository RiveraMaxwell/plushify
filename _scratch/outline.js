const fs = require('fs')
const L = fs.readFileSync('d:/source_code/plushify/app/docs/sparrow-speed-plan.md', 'utf8').split('\n')
console.log('lines:', L.length)
L.forEach((l, i) => { if (/^#{1,3} /.test(l)) console.log((i + 1) + '| ' + l) })
