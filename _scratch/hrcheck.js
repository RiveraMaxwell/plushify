const fs = require('fs')
const L = fs.readFileSync(process.argv[2], 'utf8').split('\n')
let bad = 0
L.forEach((l, i) => {
  if (l.trim() === '---' && i > 0 && L[i - 1].trim() !== '') { console.log('setext risk at line ' + (i + 1) + ': prev = ' + JSON.stringify(L[i - 1])); bad++ }
})
console.log(bad === 0 ? 'OK: every --- has a blank line before it' : bad + ' problem(s)')
