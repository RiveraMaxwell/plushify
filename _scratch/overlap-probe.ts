/** End to end on the real fixtures: run the block arm, then audit what it draws. */
import { readFileSync } from 'fs'

delete (globalThis as { Worker?: unknown }).Worker
;(globalThis as { self?: unknown }).self = globalThis

const { parseProjectData } = await import('../app/src/persistence/riverifyArchive')
const { templatePieces, toPiece2D } = await import('../app/src/features/lab/pieces')
const { printContext, PRINT_GAP_CM } = await import('../app/src/features/lab/arms')
const { auditLayout } = await import('../app/src/features/lab/audit')
const { BASELINE_TUNING, runSvgNestStackPrint } = await import('../app/src/features/lab/runLab')
const { clearNfpCaches } = await import('../app/src/features/lab/svgnest/engine')

const FIXTURES = ['agumon', 'dragonite', 'grovyle', 'latias', 'miltank', 'primarina', 'umbreon']
const seconds = (ms: number) => (ms < 10000 ? `${(ms / 1000).toFixed(2)} s` : `${Math.round(ms / 1000)} s`)

for (const name of FIXTURES) {
  clearNfpCaches()
  const { project } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
  const context = printContext(project, project.productionProfile.paper)
  const templates = templatePieces(project)
  const run = await runSvgNestStackPrint(templates, context, () => {}, BASELINE_TUNING)
  const audit = auditLayout({ pieces: toPiece2D(templates).polygons, placements: run.placements, gap: PRINT_GAP_CM, width: context.width, height: context.height })
  const drawn = new Set(run.placements.map((placement) => placement.key)).size
  console.log(`${name.padEnd(10)} ${run.arm} ${run.pages} pages, ${run.cut} cut, missing ${run.missing}, ${drawn}/${templates.length} drawn, overlaps ${audit.overlaps}, block ${run.sheet!.width.toFixed(0)} × ${run.sheet!.height.toFixed(0)} cm, ${seconds(run.ms)}`)
}
console.log('EXIT=0')
