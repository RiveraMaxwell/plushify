/** Where the batch's seconds actually go: per fixture, per arm, and what "all colours" would cost. */
import { readFileSync, readdirSync } from 'node:fs'
import { parseProjectData } from '../app/src/persistence/riverifyArchive'
import { runLab, toProductionDocument } from '../app/src/features/lab/runLab'

const names = readdirSync('test_file').filter((entry) => entry.endsWith('.riverify')).map((entry) => entry.replace(/\.riverify$/, ''))
const settings = { paper: 'A4' as const, columns: 10, svgNest: false }
const s = (ms: number) => `${(ms / 1000).toFixed(1)}s`
let parseTotal = 0, runTotal = 0, armTotal = 0

for (const name of names) {
  const read = performance.now()
  const { project: document } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
  const project = toProductionDocument(document)!
  const parseMs = performance.now() - read
  const started = performance.now()
  const run = await runLab(project, { ...settings, fabricId: '' }, () => {}, () => {})
  const runMs = performance.now() - started
  const arms = [...run.size, ...run.print].map((arm) => `${arm.arm} ${Math.round(arm.ms)}ms`).join(' · ')
  parseTotal += parseMs; runTotal += runMs
  console.log(`${name.padEnd(10)} ${s(parseMs).padStart(6)} parse | ${s(runMs).padStart(6)} arms | ${String(run.polygons.length).padStart(3)} yard cuts, ${String(run.templates.length).padStart(2)} print pieces, ${run.fabrics.length} fabrics | ${arms}`)
  armTotal += run.size.reduce((sum, arm) => sum + arm.ms, 0) + run.print.reduce((sum, arm) => sum + arm.ms, 0)
}
console.log(`\n${names.length} fixtures: ${s(parseTotal)} parsing + ${s(runTotal)} arms (arm time alone ${s(armTotal)})`)

// The other reading of "all colours": the same document packed once per fabric — what the batch does NOT do.
const { project: document } = await parseProjectData(new Uint8Array(readFileSync('test_file/primarina.riverify')))
const primarina = toProductionDocument(document)!
const first = await runLab(primarina, { ...settings, fabricId: '' }, () => {}, () => {})
let allFabricMs = 0
for (const fabric of primarina.materialPlan.fabrics) {
  const started = performance.now()
  await runLab(primarina, { ...settings, fabricId: fabric.id }, () => {}, () => {})
  allFabricMs += performance.now() - started
}
console.log(`primarina: first fabric ${(first.size.reduce((sum, arm) => sum + arm.ms, 0) + first.print.reduce((sum, arm) => sum + arm.ms, 0)).toFixed(0)}ms of arms vs ${allFabricMs.toFixed(0)}ms for all ${primarina.materialPlan.fabrics.length} fabrics (same print arms every time)`)
