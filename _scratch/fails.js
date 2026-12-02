const fs = require('fs')
const file = 'd:/source_code/plushify/_scratch/suite.log'
const L = fs.readFileSync(file, 'utf8').split('\n')
L.forEach((l, i) => {
  if (/FAIL|✗|×|AssertionError|Error:|expected|FAILED|failed/.test(l)) console.log((i + 1) + '| ' + l)
})
