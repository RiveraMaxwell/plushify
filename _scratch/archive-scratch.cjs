const fs = require('node:fs')
const path = require('node:path')
const root = 'd:/source_code/plushify'
const src = path.join(root, '_scratch')
const dst = path.join(root, 'archive/nesting-2026-11-07/scratch')
fs.mkdirSync(dst, { recursive: true })

// §5.7: only the nesting and sparrow probes move; the rest of _scratch is unrelated debug output.
const probe = /sparrow|nest|contour|yard|block-arm|block-svg|pre-print|auto-row|^c-|ladder|cuts|cols|cache-probe|svg-speed|tuned-levers|threads-|batch-check|^audit|fixture-check|gap-probe|gravity-probe|tile-probe|nfp-dedupe|wiring|pp-/i

const files = fs.readdirSync(src, { withFileTypes: true }).filter((e) => e.isFile() && probe.test(e.name))
let bytes = 0
for (const file of files) {
  const from = path.join(src, file.name)
  fs.copyFileSync(from, path.join(dst, file.name))
  bytes += fs.statSync(from).size
}
console.log(`copied ${files.length} files, ${(bytes / 1048576).toFixed(2)} MB`)
console.log(files.map((f) => f.name).sort().join('\n'))
