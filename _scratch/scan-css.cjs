const fs = require('node:fs')
const css = fs.readFileSync('app/src/App.css', 'utf8')
for (const key of ['pattern-pages', 'print-pages-zoom', 'pre-print', 'print-pages']) {
  const re = new RegExp(`[^\\n]*${key}[^\\n]*`, 'g')
  const lines = css.match(re) ?? []
  console.log(`--- ${key}: ${lines.length} line(s)`)
  lines.slice(0, 18).forEach((line) => console.log('  ' + line.trim().slice(0, 220)))
}
