/** One-shot check: the dev endpoint + parsing + the lab's guard, for every fixture. */
import { parseProjectData } from '../app/src/persistence/riverifyArchive'
import { toProductionDocument } from '../app/src/features/lab/runLab'

const list = await (await fetch('http://localhost:5199/__lab/fixtures')).json() as string[]
if (!list.length) throw new Error('no fixtures')
for (const name of list) {
  const response = await fetch(`http://localhost:5199/__lab/fixtures?name=${encodeURIComponent(name)}`)
  if (!response.ok) throw new Error(`${name}: ${response.status}`)
  const { project } = await parseProjectData(await response.arrayBuffer())
  const production = toProductionDocument(project)
  if (!production) throw new Error(`${name}: not a production document`)
  console.log(`${name}: ${production.pieceSet.pieces.length} pieces, ${production.materialPlan.fabrics.length} fabrics, ${production.productionProfile.paper}`)
}
console.log(`ok - ${list.length} fixtures read through /__lab/fixtures`)
