const fs = require('fs')
const file = 'd:/source_code/plushify/_scratch/suite.log'
const L = fs.readFileSync(file, 'utf8').split('\n')
for (let i = 189; i < 204; i++) console.log((i + 1) + '| ' + L[i])
