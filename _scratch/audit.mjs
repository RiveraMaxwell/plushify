// Definitive dead-code audit for app/ - no CLI args, runs everything internally.
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, extname, resolve } from 'node:path'

const APP = 'd:/source_code/plushify/app'
const SRC = join(APP, 'src')
const all = []
;(function walk(dir) {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n === 'dist' || n === '.git') continue
    const p = join(dir, n)
    statSync(p).isDirectory() ? walk(p) : all.push(p)
  }
})(SRC)
const srcTs = all.filter((f) => ['.ts', '.tsx'].includes(extname(f)))
const isTest = (f) => /\.test\.tsx?$/.test(f)
const rel = (p) => relative(SRC, p).replace(/\\/g, '/')
const content = new Map(all.map((f) => [f, readFileSync(f, 'utf8')]))
const basenameOf = (f) => f.split(/[\\/]/).pop().replace(/\.tsx?$/, '')

function exists(p) { try { return statSync(p).isFile() } catch { return false } }
const cfgNames = ['../index.html', '../vitest.config.ts', '../vite.config.ts', '../netlify.toml', '../package.json']
const haystack = [
  ...all.filter((f) => !/\.(glb|png|jpg)$/.test(f)).map((f) => [rel(f), content.get(f)]),
  ...cfgNames.map((n, i) => [n, exists(resolve(APP, n)) ? readFileSync(resolve(APP, n), 'utf8') : '']).filter(([, t]) => t),
]

function findRefs(term, excludeFile) {
  const rx = new RegExp(term, 'g')
  const hits = []
  for (const [name, text] of haystack) {
    if (excludeFile && name === excludeFile) continue
    const n = (text.match(rx) || []).length
    if (n) hits.push(`${name} (${n})`)
  }
  return hits
}

const report = []
const p = (...a) => report.push(a.join(' '))

p('########## A. DELETE CANDIDATES: every identifier/path, with all inbound refs ##########')
const candidates = [
  ['features/work', ['DocumentToolInspector', 'DocumentToolViewport']],
  ['features/size/SizeWorkspace.tsx', ['SizeWorkspace']],
  ['features/workbench/ToolHelp.tsx', ['ToolHelp']],
  ['geometry/orientation.ts', ['orientModel', 'OrientationOperation', 'geometry/orientation']],
  ['features/preview/viewportTools.test.tsx', ['viewportTools']],
  ['features/preview/standRotation.ts', ['standRotation']],
  ['features/workbench/rotateMode.tsx', ['rotateMode', 'useRotateMode']],
  ['persistence/migrateDocument.ts', ['migrateDocument']],
  ['features/layout/filterProjects.ts', ['filterProjects']],
  ['features/layout/moveList.ts', ['moveList']],
  ['features/layout/confirmAction.ts', ['confirmAction']],
  ['features/preparation/sampleProject.ts', ['sampleProject']],
  ['features/preview/previewTransform.ts', ['previewTransform']],
  ['features/preview/modelFrame.ts', ['modelFrame']],
  ['features/preview/snapshotMesh.ts', ['snapshotMesh']],
  ['features/preview/flatShading.test.ts', ['flatShading']],
  ['workers/processModel.ts', ['processModel']],
  ['workers/geometry.worker.ts', ['geometry.worker']],
  ['persistence/riverifyArchive.ts', ['riverifyArchive']],
  ['hooks/useImportDrafts.ts', ['useImportDrafts']],
  ['types/importDraft.test.ts', ['importDraft']],
  ['persistence/duplicateProject.ts', ['duplicateProject']],
  ['persistence/documentHistory.ts', ['documentHistory']],
  ['hooks/historyStack.ts', ['historyStack']],
  ['hooks/useDocumentHistory.ts', ['useDocumentHistory']],
  ['hooks/useUnsavedChangesGuard.ts', ['useUnsavedChangesGuard']],
  ['features/workbench/useEditorShortcuts.ts', ['useEditorShortcuts']],
  ['features/workbench/KeyboardHelpOverlay.tsx', ['KeyboardHelpOverlay']],
]
for (const [label, terms] of candidates) {
  p('\n  ' + label)
  for (const t of terms) p('    ref[' + t + '] = ' + (findRefs('\\b' + t + '\\b', label).join(', ') || 'NONE'))
}

p('\n########## B. MODULES WITH ZERO / TEST-ONLY INBOUND REFS ##########')
for (const f of srcTs.filter((x) => !isTest(x))) {
  const base = basenameOf(f)
  if (['main', 'App', 'geometry.worker'].includes(base)) continue
  const importers = srcTs.filter((g) => g !== f && new RegExp(`['"][^'"]*/${base}['"]|['"]\\./${base}\\?raw['"]`).test(content.get(g)))
  const inCfg = findRefs(`[^'"]/${base}['"]`).filter((h) => h.startsWith('../'))
  const onlyTests = importers.length > 0 && importers.every(isTest)
  if (importers.length === 0 || onlyTests) p(`  ${rel(f)}  importers=${importers.map(rel).join(',') || 'ZERO'}  cfg=${inCfg.join(',') || '-'}${onlyTests ? '   <-- ONLY-TEST' : ''}`)
}

writeFileSync('d:/source_code/plushify/_scratch/auditAB.txt', report.join('\n'))
console.log(report.join('\n'))
