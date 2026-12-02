const fs = require('node:fs')
const path = require('node:path')
const root = 'd:/source_code/plushify'
const ARCH = path.join(root, 'archive/nesting-2026-11-07')

function walk(dir) {
  if (!fs.existsSync(dir)) return []
  const out = []
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) out.push(...walk(full))
    else out.push(full)
  }
  return out
}

for (const sub of ['lab', 'nesting', 'print', 'docs', 'scratch']) {
  const files = walk(path.join(ARCH, sub))
  let bytes = 0
  for (const f of files) bytes += fs.statSync(f).size
  console.log(`${sub}: ${files.length} files, ${bytes} B (${(bytes / 1048576).toFixed(2)} MB)`)
}
const wasm = path.join(root, 'app/packages/sparrow-wasm/pkg/sparrow_lab_wasm_bg.wasm')
console.log('wasm: ' + (fs.existsSync(wasm) ? fs.statSync(wasm).size + ' B' : 'missing'))
console.log('pkg files: ' + walk(path.join(root, 'app/packages/sparrow-wasm/pkg')).length)
console.log('kept print files: ' + walk(path.join(root, 'app/src/features/print')).length)
console.log('contourNest fixtures: ' + walk(path.join(root, 'app/src/features/print/__fixtures__')).length)
