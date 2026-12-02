const fs = require('node:fs')
const path = require('node:path')
const app = 'd:/source_code/plushify/app/src'
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
  const f = path.join(d, e.name)
  return e.isDirectory() ? walk(f) : [f]
})
const files = walk(app).filter((f) => /\.(ts|tsx)$/.test(f))
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8')
  src.split(/\r?\n/).forEach((line, i) => {
    if (/sparrow|sparrowClient/.test(line)) {
      console.log(`${path.relative(app, f).replace(/\\/g, '/')}:${i + 1}: ${line.trim()}`)
    }
  })
}
