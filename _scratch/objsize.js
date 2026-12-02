const fs = require('fs')
const f = 'd:/source_code/plushify/app/public/samples/sample-plush.obj'
const s = fs.statSync(f)
const lines = fs.readFileSync(f, 'utf8').split('\n').length
console.log(s.size + ' bytes, ' + lines + ' lines')
