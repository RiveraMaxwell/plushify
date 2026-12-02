const fs = require('fs')
const lines = fs.readFileSync('d:/source_code/plushify/docs/superpowers/plans/2026-09-03-seam-cut-marks.md', 'utf8').split('\n')
console.log(lines.slice(295, 480).join('\n'))