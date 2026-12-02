/** What the /lab page shows for primarina: per-arm pieces placed vs expected, no SVGnest. */
import { readFileSync } from 'node:fs'
import { parseProjectData } from '../app/src/persistence/riverifyArchive'
import { runLab, toProductionDocument } from '../app/src/features/lab/runLab'
import { pieceKey } from '../app/src/features/lab/pieces'
import { createFullPatternLayout, createYardLayout } from '../app/src/features/print/printLayout'

const name = process.argv.slice(2).find((arg) => !arg.startsWith('--')) ?? 'primarina'
const { project: document } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
const project = toProductionDocument(document)!
const fabricId = project.materialPlan.fabrics[0].id
const blueprint = [
  ...createYardLayout(project, fabricId, 150, 99).placements.map(({ piece }) => pieceKey(piece)),
  ...createFullPatternLayout(project).placements.map(({ piece }) => pieceKey(piece)),
]
const instanced = createYardLayout(project, fabricId, 150, 99).placements.map(({ piece }) => piece)
console.log(`${name}: fabric ${fabricId}, ${instanced.length} yard instances, ${createFullPatternLayout(project).placements.length} print pieces`)

const run = await runLab(project, { fabricId, paper: 'A4', columns: 4, svgNest: false }, () => {}, () => {})
console.log(`lab polygons (yard instances fed to the size arms): ${run.polygons.length}`)
console.log(`  ${run.polygons.map((polygon) => polygon.key).join(' ')}`)
console.log(`lab templates (print pieces): ${run.templates.length}`)
console.log(`  ${run.templates.map(pieceKey).join(' ')}`)
for (const arm of run.size) {
  const placed = new Set(arm.placements.map((placement) => placement.key))
  console.log(`size ${arm.arm}: ${arm.yards} yd | placed ${placed.size} | unplaced ${arm.unplaced.length} | audit placed ${arm.audit.placed} missing ${arm.audit.missing.length}`)
  console.log(`  unplaced: ${arm.unplaced.join(' ')}`)
  console.log(`  audit missing: ${arm.audit.missing.join(' ')}`)
}
for (const arm of run.print) {
  console.log(`print ${arm.arm}: ${arm.pages} pages (${arm.tiled} tiled) | pieces ${arm.pieces} | placed ${arm.placements.length} | bins ${arm.bins} | audit placed ${arm.audit?.placed} missing ${arm.audit?.missing.length}`)
}
console.log(`blueprint keys: ${blueprint.join(' ')}`)
