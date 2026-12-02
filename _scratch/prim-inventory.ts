/** Why does primarina's yard sheet look like only half the pattern? Inventory, no nesting. */
import { readFileSync } from 'node:fs'
import { parseProjectData } from '../app/src/persistence/riverifyArchive'
import { createFullPatternLayout, createYardLayout, fitYardLayout } from '../app/src/features/print/printLayout'
import { pieceCopyPlan } from '../app/src/types/project'

const name = process.argv.slice(2).find((arg) => !arg.startsWith('--')) ?? 'primarina'
const { project } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
const pattern = project.pieceSet.pieces
const templates = pattern.filter((piece) => (piece.templateId ?? piece.id) === piece.id)
console.log(`${name}: ${pattern.length} PatternPiece rows, ${templates.length} templates, ${project.materialPlan.fabrics.length} fabrics`)

for (const piece of pattern) {
  const plan = pieceCopyPlan(pattern, piece.id)
  console.log(`  row ${piece.id} tmpl=${piece.templateId ?? piece.id} mirrored=${piece.mirrored === true} color=${piece.colorId} print=${piece.includeInPrint !== false} display=${piece.displayId} "${piece.name}" → copies ${plan.copies} flip ${plan.flippedCopies} (${plan.label})${(piece.templateId ?? piece.id) === piece.id ? '  TEMPLATE' : ''}`)
}

for (const fabric of project.materialPlan.fabrics) {
  const plan99 = createYardLayout(project, fabric.id, 150, 99)
  const fitted = fitYardLayout(project, fabric.id, 150, 1)
  const widths = plan99.placements.map(({ piece }) => piece.width).sort((a, b) => a - b)
  console.log(`\nfabric ${fabric.id} "${fabric.name}": plan99 → ${plan99.placements.length} placed, ${plan99.unplaced.length} unplaced  (width cm min ${widths[0]?.toFixed(1)} med ${widths[Math.floor(widths.length / 2)]?.toFixed(1)} max ${widths.at(-1)?.toFixed(1)})`)
  console.log(`  unplaced keys: ${plan99.unplaced.map((piece) => `${piece.templateId ?? piece.id}:${piece.instance}${piece.flipped ? 'F' : ''}`).join(' ')}`)
  console.log(`  fitYardLayout(150,1) → ${fitted.yards} yd, ${fitted.placements.length} placed, ${fitted.unplaced.length} unplaced`)
}

const full = createFullPatternLayout(project)
console.log(`\ncreateFullPatternLayout → ${full.placements.length} pieces, sheet ${full.width.toFixed(1)} × ${full.height.toFixed(1)} cm`)
console.log(`  keys: ${full.placements.map(({ piece }) => `${piece.templateId ?? piece.id}:${piece.instance}${piece.flipped ? 'F' : ''}`).join(' ')}`)
