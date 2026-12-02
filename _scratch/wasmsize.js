const fs = require('fs')
const files = [
  'app/src/features/lab/sparrow/pkg/sparrow_lab_wasm_bg.wasm',
  'app/src/features/lab/sparrow/pkg/sparrow_lab_wasm.js',
]
for (const f of files) {
  try { console.log(f.split('/').pop(), fs.statSync(f).size + ' B') } catch { console.log(f, 'MISSING') }
}
