/** Size-panel rows + yard sheets for primarina: does every fabric get a row, and how many pieces each? */
import { readFileSync } from 'node:fs'
import { parseProjectData } from '../app/src/persistence/riverifyArchive'
import { createYardLayout, fitYardLayout } from '../app/src/features/print/printLayout'
import { fabricEstimatesFromScale } from '../app/src/features/size/sizeMath'
import { computeFittedEstimates } from '../app/src/features/size/forecastBake'
import { toProductionDocument } from '../app/src/features/lab/runLab'
import { pieceCopyPlan } from '../app/src/types/project'

const name = process.argv.slice(2).find((arg) => !arg.startsWith('--')) ?? 'primarina'
const { project: document } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
const project = toProductionDocument(document)!
const { sourceMesh, pieceSet, materialPlan, productionProfile } = project
const allowanceMm = productionProfile.allowanceMm
const scale = sourceMesh.modelToPhysicalScale
const estimates = fabricEstimatesFromScale(sourceMesh.model, pieceSet.pieces, materialPlan.fabrics, { modelToPhysicalScale: scale }, allowanceMm, 150)
console.log(`${name}: ${pieceSet.pieces.length} rows, ${materialPlan.fabrics.length} fabrics`)
console.log('Size panel rows (fabricEstimatesFromScale):')
for (const estimate of estimates) console.log(`  ${estimate.colorId} "${estimate.name}": ${estimate.yards} yd, cut area ${estimate.areaCm2.toFixed(0)} cm²`)

for (const fabric of materialPlan.fabrics) {
  const rows = pieceSet.pieces.filter((row) => row.colorId === fabric.id && (row.templateId ?? row.id) === row.id)
  const displays = rows.map((row) => row.displayId).sort((a, b) => a - b)
  const instanceCount = rows.reduce((sum, row) => { const plan = pieceCopyPlan(pieceSet.pieces, row.id); return sum + plan.copies + plan.flippedCopies }, 0)
  const plan = createYardLayout(project, fabric.id, 150, 99)
  const fitted = fitYardLayout(project, fabric.id, 150, 1)
  console.log(`yard sheet ${fabric.id} "${fabric.name}": pieces ${displays.join(',')} (${rows.length} templates) → ${instanceCount} instances expected, sheet ${fitted.yards} yd has ${fitted.placements.length} placed / ${fitted.unplaced.length} unplaced; plan99 ${plan.placements.length}/${plan.unplaced.length}`)
}
const baked = await computeFittedEstimates({ model: sourceMesh.model, pattern: pieceSet.pieces, colors: materialPlan.fabrics, modelToPhysicalScale: scale, seamAllowanceMm: allowanceMm, fabricWidthCm: 150, previewProject: project })
console.log('computeFittedEstimates (baked rows the UI shows):')
for (const entry of baked) console.log(`  ${entry.colorId} "${entry.name}": ${entry.yards} yd`)
