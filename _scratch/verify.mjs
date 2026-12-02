// Scratch verification pass: name every candidate with its real inbound references.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, dirname, basename, extname, relative, resolve } from 'node:path'

const APP = 'd:/source_code/plushify/app'
const SRC = join(APP, 'src')
const files = []
;(function walk(dir) { for (const n of readdirSync(dir)) { const p = join(dir, n); statSync(p).isDirectory() ? walk(p) : files.push(p) } })(SRC)
const txt = new Map(files.map((f) => [f, readFileSync(f, 'utf8')]))

function refs(term, { fileExt = ['.ts', '.tsx', '.css', '.html', '.mjs', '.cjs', '.json'] } = {}) {
  const rx = new RegExp(term, 'g')
  const hits = []
  for (const [f, t] of txt) { if (fileExt.includes(extname(f))) { const n = (t.match(rx) || []).length; if (n) hits.push(`${relative(SRC, f)}:${n}`) } }
  for (const extra of [join(APP, 'index.html'), join(APP, 'vitest.config.ts'), join(APP, 'vite.config.ts'), join(APP, 'netlify.toml'), join(APP, 'package.json')]) {
    if (!exists(extra)) continue
    const t = readFileSync(extra, 'utf8'); const n = (t.match(rx) || []).length; if (n) hits.push(`${relative(APP, extra)}:${n}`)
  }
  return hits
}
function exists(p) { try { return statSync(p).isFile() } catch { return false } }

console.log('--- candidates: module name inbound refs (src-wide) ---')
for (const mod of ['SizeWorkspace', 'ToolHelp', 'orientModel', 'OrientationOperation', 'rotateMode', 'RotateMode', 'RotateContext', 'furPreview', 'HumanReference', 'MapViewport', 'PatternWorkspace', 'PreparationPanel', 'SeamEditor', 'MarkingsEditor', 'ColorsEditor', 'SizeEditor', 'PrintStudio', 'ProductionTool', 'save-status', 'split-workspace', 'size-guide', 'size-split', 'rotate-axis', 'print-tabs', 'line-controls', 'calibration-controls', 'phase-label', 'nav-tooltip', 'marking-guide', 'fabric-guide', 'allowance-input', 'measure-toggle', 'print-eyebrow', 'intro\b', 'piece-info-label', 'archive-map', 'replace-file', 'orientation-grid', 'reset-orientation', 'editor-loading', 'print-allowance', 'print-basic', 'print-section-label', 'marking-tools', 'marking-fields', 'line-control-grid', 'pieceInfoLabels', 'standRotation', 'clipper-lib'])
  console.log(mod.padEnd(26), refs(mod).join('  ') || 'NONE')

 console.log('\n--- public asset references ---')
const PUB = join(APP, 'public')
const pubFiles = []
;(function walk(dir) { for (const n of readdirSync(dir)) { const p = join(dir, n); statSync(p).isDirectory() ? walk(p) : pubFiles.push(p) } })(PUB)
for (const p of pubFiles) {
  const urlPath = '/' + relative(PUB, p).replace(/\\/g, '/')
  const nameOnly = basename(p)
  const hits = refs(nameOnly.replace(/[.]/g, '\\.'), { fileExt: ['.ts', '.tsx', '.css', '.html', '.json', '.mjs', '.cjs'] })
  const urlHits = refs(urlPath.replace(/\./g, '\\.'), { fileExt: ['.ts', '.tsx', '.css', '.html', '.json', '.mjs', '.cjs'] })
  console.log((urlPath + '                            ').slice(0, 42), String(Math.round(statSync(p).size / 1024) + 'KB').padStart(7), ' url-ref=' + urlHits.length, ' name-ref=' + hits.length, hits.slice(0, 4).join(' '))
}
void dirname
