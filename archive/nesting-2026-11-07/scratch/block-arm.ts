/** The new lab arm, on every fixture: SVGnest into the page block, then sliced. */
import { readFileSync } from 'fs'

// Node 24 defines a global `Worker` (worker_threads), which is not the DOM one the client wants, so
// the client's `typeof Worker === 'undefined'` serial fallback never fires. Remove it before import.
delete (globalThis as { Worker?: unknown }).Worker
// The vendored clipper binds to `self` (a worker has one); give the main thread one too.
;(globalThis as { self?: unknown }).self = globalThis

const { parseProjectData } = await import('../app/src/persistence/riverifyArchive')
const { templatePieces } = await import('../app/src/features/lab/pieces')
const { printContext } = await import('../app/src/features/lab/arms')
const { BASELINE_TUNING, runSvgNestStackPrint } = await import('../app/src/features/lab/runLab')

const FIXTURES = ['agumon', 'dragonite', 'grovyle', 'latias', 'miltank', 'primarina', 'umbreon']
const seconds = (ms: number) => (ms < 10000 ? `${(ms / 1000).toFixed(2)} s` : `${Math.round(ms / 1000)} s`)

for (const name of FIXTURES) {
  const { project } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
  const templates = templatePieces(project)
  const context = printContext(project, project.productionProfile.paper)
  const run = await runSvgNestStackPrint(templates, context, () => {}, BASELINE_TUNING)
  console.log(`${name.padEnd(10)} ${run.arm.padEnd(18)} ${run.pages} pages, ${run.cut} cut, missing ${run.missing}, block ${run.sheet!.width.toFixed(0)} × ${run.sheet!.height.toFixed(0)} cm, ${seconds(run.ms)}`)
}
console.log('EXIT=0')
