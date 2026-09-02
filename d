const fs = require('fs')
const p = 'd:/source_code/plushify/app/src/App.css'
let s = fs.readFileSync(p, 'utf8')

const anchor = ".project-thumb small { font:9px 'DM Mono',monospace; text-transform:uppercase; }"
const addition = anchor + "\n.project-thumb-image { width:100%; height:100%; object-fit:contain; }"

if (s.includes('.project-thumb-image')) { console.log('ALREADY'); process.exit(0) }
if (!s.includes(anchor)) { console.log('NOT FOUND'); process.exit(1) }
s = s.replace(anchor, addition)
fs.writeFileSync(p, s)
console.log('OK')
