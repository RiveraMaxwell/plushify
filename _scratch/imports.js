const fs = require('fs')
const s = fs.readFileSync('d:/source_code/plushify/app/src/features/preparation/sampleProject.test.ts', 'utf8')
console.log(s.split('\n').filter((l) => /import|require/.test(l)).join('\n'))
