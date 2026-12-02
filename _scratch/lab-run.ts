/** `LabWorkspace.start()` verbatim, minus React: the same loop, the same UI-default settings. */
import { readFileSync } from 'fs'

delete (globalThis as { Worker?: unknown }).Worker
;(globalThis as { self?: unknown }).self = globalThis

const { parseProjectData } = await import('../app/src/persistence/riverifyArchive')
const { runLab } = await import('../app/src/features/lab/runLab')
const { ORDERING_NAMES, clearNfpCaches } = await import('../app/src/features/lab/svgnest/engine')

// The `/lab2` defaults, read off LabWorkspace's useState initialisers.
const TUNING = { simplify: 0, dedupeShapes: true, orderings: ORDERING_NAMES, polishYards: true, persist: true }
const FIXTURES = process.argv[2] ? process.argv[2].split(',') : ['agumon', 'dragonite', 'grovyle', 'latias', 'miltank', 'primarina', 'umbreon']
const clock = () => new Date().toTimeString().slice(0, 8)

let done = 0
for (const name of FIXTURES) {
  clearNfpCaches()
  const started = performance.now()
  const { project } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
  const settings = { fabricId: project.materialPlan.fabrics[0]?.id ?? '', paper: project.productionProfile.paper, columns: 10, svgNest: true, scope: 'both' as const, tuning: TUNING }
  // The page's own progress callback, prefixed the way the batch run prefixes it.
  const run = await runLab(project, settings, () => {}, (text) => console.log(`  ${clock()} ${name}: ${text}`))
  done++
  const size = run.size.map((arm) => `${arm.arm} ${arm.yards}yd`).join(' · ')
  const pages = run.print.map((arm) => `${arm.arm} ${arm.pages}${arm.missing ? ` (missing ${arm.missing})` : ''}`).join(' · ')
  const notes = run.print.filter((arm) => arm.arm.startsWith('svgnest-stack')).map((arm) => `      ${arm.arm}: ${arm.note}`).join('\n')
  console.log(`${clock()} [${done}/${FIXTURES.length}] ${name.padEnd(10)} ${size}  |  ${pages}  ${((performance.now() - started) / 1000).toFixed(1)}s\n${notes}`)
}
console.log(`${clock()} ok - ${done} documents, one at a time`)
console.log('EXIT=0')
