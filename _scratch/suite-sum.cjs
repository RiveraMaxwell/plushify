// suite-sum.cjs — strip ANSI, print the vitest summary lines. Temp.
const t = require('fs').readFileSync(process.argv[2] ?? '_scratch/suite-gate6.txt', 'utf8').replace(/[^\r\n\x20-\x7e]/g, '')
for (const line of t.split('\r\n'))
  if (line.includes('Test Files') || line.includes('Tests ') || line.includes('FAIL')) console.log(line.trim())
