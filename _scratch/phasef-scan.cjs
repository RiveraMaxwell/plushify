const { execSync } = require('child_process')
const fs = require('node:fs')
const root = 'd:/source_code/plushify'
function walk(dir) {
  const out = execSync(`dir /s /b "${dir}"`, { cwd: root, stdio: 'pipe' }).toString().split(/\r?\n/).filter(Boolean)
  let bytes = 0
  for (const f of out) { try { bytes += fs.statSync(f).size } catch {} }
  return { files: out.length, bytes }
}
for (const d of ['nesting', 'app/src/features/lab', 'app/src/features/lab/svgnest/vendor']) {
  try { const r = walk(d); console.log(`${d}: ${r.files} files, ${(r.bytes / 1048576).toFixed(2)} MB`) }
  catch (e) { console.log(`${d}: ERR ${e.message.split('\n')[0]}`) }
}
const css = fs.readFileSync(root + '/app/src/App.css', 'utf8')
for (const key of ['.lab-studio', '.lab-page', '.lab-topbar', '.lab-project-pick', '.pre-print']) {
  const re = new RegExp(`[^\\n]*\\${key}[^\\n]*`, 'g')
  const lines = css.match(re) ?? []
  console.log(`--- ${key}: ${lines.length} match-line(s)`)
  lines.slice(0, 4).forEach((l) => console.log('   ' + l.trim().slice(0, 150)))
}
