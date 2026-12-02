const fs = require('fs')
const lines = fs.readFileSync('d:/source_code/plushify/plushify.net-old_archived/_beautified_main.js', 'utf8').split('\n')
console.log(lines.slice(4315, 4445).join('\n'))