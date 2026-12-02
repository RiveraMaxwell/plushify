const fs = require('fs')
const pat = /sparrow/i
for (const f of ['lab.test.tsx', 'lab2.test.tsx', 'LabPage.tsx', 'render.ts', 'audit.ts', 'pieces.ts', 'sources.ts']) {
  const file = 'd:/source_code/plushify/app/src/features/lab/' + f
  if (!fs.existsSync(file)) continue
  fs.readFileSync(file, 'utf8').split('\n').forEach((l, i) => {
    if (pat.test(l)) console.log(f + ':' + (i + 1) + ': ' + l.trim())
  })
}
