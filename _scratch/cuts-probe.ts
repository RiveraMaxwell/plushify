/** Cuts per arm, per fixture: what does "no cut" cost in pages, and what do the block arms cut? */
import { readFileSync } from 'fs'

delete (globalThis as { Worker?: unknown }).Worker
;(globalThis as { self?: unknown }).self = globalThis

const { parseProjectData } = await import('../app/src/persistence/riverifyArchive')
const { runLab } = await import('../app/src/features/lab/runLab')
const { templatePieces, toPiece2D, totalArea } = await import('../app/src/features/lab/pieces')
const { printContext, splitForPages } = await import('../app/src/features/lab/arms')
const { ORDERING_NAMES, clearNfpCaches } = await import('../app/src/features/lab/svgnest/engine')

// The `/lab2` defaults, read off LabWorkspace's useState initialisers.
const TUNING = { simplify: 0, dedupeShapes: true, orderings: ORDERING_NAMES, polishYards: true, persist: true }
const FIXTURES = process.argv[2] ? process.argv[2].split(',') : ['agumon', 'dragonite', 'grovyle', 'latias', 'miltank', 'primarina', 'umbreon']
const clock = () => new Date().toTimeString().slice(0, 8)

for (const name of FIXTURES) {
  clearNfpCaches()
  const started = performance.now()
  const { project } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
  const paper = project.productionProfile.paper
  const context = printContext(project, paper)
  const templates = templatePieces(project)
  const { polygons } = toPiece2D(templates)
  const { oversized } = splitForPages(templates, context)
  const widest = polygons.reduce((wide, p) => Math.max(wide, Math.max(...p.points.map(([x]) => x)) - Math.min(...p.points.map(([x]) => x))), 0)
  const area = totalArea(polygons)
  // Zero-waste lower bound: no arm, cut or no-cut, can page fewer than this.
  const floor = Math.max(1, Math.ceil(area / (context.usableWidth * context.usableHeight)))
  console.log(`${clock()} ${name}: ${templates.length} pieces (${oversized.length} over one page), widest ${widest.toFixed(1)}cm vs page ${context.usableWidth.toFixed(1)}cm, area ${area.toFixed(0)}cm2, floor ${floor} pg`)

  const settings = { fabricId: project.materialPlan.fabrics[0]?.id ?? '', paper, columns: 10, svgNest: true, scope: 'print' as const, tuning: TUNING }
  const run = await runLab(project, settings, () => {}, () => {})
  const perPage = run.print.filter((arm) => !arm.arm.startsWith('svgnest-stack'))
    .map((arm) => `${arm.arm} ${arm.pages}pg (${arm.tiled} tiled) ${(arm.ms / 1000).toFixed(1)}s`).join(' · ')
  const blocks = run.print.filter((arm) => arm.arm.startsWith('svgnest-stack'))
    .map((arm) => `${arm.arm} ${arm.pages}pg cut ${arm.cut}${arm.missing ? ` missing ${arm.missing}` : ''} ${(arm.ms / 1000).toFixed(1)}s`).join(' · ')
  const sheet = run.print.find((arm) => arm.sheet)?.sheet
  console.log(`${clock()}   ${perPage}`)
  console.log(`${clock()}   ${blocks}${sheet ? `  [sheet ${sheet.width.toFixed(0)}x${sheet.height.toFixed(0)}cm]` : ''}  ${((performance.now() - started) / 1000).toFixed(1)}s total`)
}
console.log(`${clock()} ok - ${FIXTURES.length} documents, print scope`)
console.log('EXIT=0')