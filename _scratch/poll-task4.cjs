const fs = require('node:fs')
for (const file of ['_scratch/task4-npm-test.txt', '_scratch/task4-tsc.txt']) {
  if (!fs.existsSync(file)) { console.log(`${file} MISSING`); continue }
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean)
  console.log(`${file} bytes=${fs.statSync(file).size} lines=${lines.length}`)
  console.log(lines.slice(-6).join('\n'))
}
