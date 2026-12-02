const fs = require('fs')
const s = fs.readFileSync('app/src/App.tsx', 'utf8')
const i = s.indexOf('scene-scale-row')
if (i < 0) { console.log('NOT FOUND'); process.exit(0) }
console.log(s.slice(Math.max(0, i - 900), i + 900))
