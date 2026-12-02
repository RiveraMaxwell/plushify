// Per-fixture block width actually used, vs a 1-page block: what the C1/C2 gap is really about.
const fs = require('fs')
const { readFileSync } = fs
const FIXTURES = ['agumon', 'dragonite', 'grovyle', 'latias', 'miltank', 'primarina', 'umbreon']
const { parseProjectData } = await import('../app/src/persistence/riverifyArchive.ts')
const { templatePieces } = await import('../app/src/features/lab/pieces.ts')
const { printContext, blockColumnsFor, PRINT_GAP_CM } = await import('../app/src/features/lab/arms.ts')
const { toPiece2D } = await import('../app/src/features/lab/pieces.ts')
for (const name of FIXTURES) {
  const { project } = await parseProjectData(new Uint8Array(readFileSync(`../test_file/${name}.riverify`)))
  const context = printContext(project, project.productionProfile.paper)
  const { polygons } = toPiece2D(templatePieces(project))
  const widest = Math.max(...polygons.map((p) => Math.max(...p.points.map(([x]) => x)) - Math.min(...p.points.map(([x]) => x))))
  console.log(`${name.padEnd(10)} usableWidth ${context.usableWidth.toFixed(1)} cm · widest piece ${widest.toFixed(1)} cm · block ${blockColumnsFor(polygons, context)} cols · enough ${Math.ceil((widest - context.overlap) / (context.usableWidth - context.overlap))}`)
}
