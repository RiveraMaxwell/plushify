/** Real fixture, real `runLab`: does picking each fabric give that fabric's own yard sheet? */
import { readFileSync } from 'node:fs'
import { parseProjectData } from '../app/src/persistence/riverifyArchive'
import { runLab, toProductionDocument } from '../app/src/features/lab/runLab'

const name = process.argv.slice(2).find((arg) => !arg.startsWith('--')) ?? 'primarina'
const { project: document } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
const project = toProductionDocument(document)!
const names = project.materialPlan.fabrics.map((fabric) => fabric.name)

for (const choice of ['', ...project.materialPlan.fabrics.map((fabric) => fabric.id), 'unknown-id']) {
  const run = await runLab(project, { fabricId: choice, paper: 'A4', columns: 4, svgNest: false }, () => {}, () => {})
  const fabric = run.fabrics.find((entry) => entry.id === run.fabricId)
  console.log(`setting "${choice || '(blank)'}" → packed "${fabric?.name}" (${run.fabricId === project.materialPlan.fabrics[0].id ? 'first fabric' : 'chosen'}), ${run.polygons.length} yard cuts, ${run.templates.length} print pieces, arms ${run.size.map((arm) => `${arm.arm} ${arm.yards} yd/${arm.unplaced.length} unplaced`).join(', ')}`)
}
console.log(`fabrics offered: ${names.join(', ')}`)
