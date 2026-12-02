/** How many yard-ladder attempts each fixture's SVGnest size arm would pay for (area floor → fitted). */
import { readFileSync, readdirSync } from 'node:fs'
import { parseProjectData } from '../app/src/persistence/riverifyArchive'
import { runLab, toProductionDocument } from '../app/src/features/lab/runLab'
import { sizeYardFloor } from '../app/src/features/lab/arms'
import { YARD_CM } from '../app/src/features/size/sizeMath'

const names = readdirSync('test_file').filter((entry) => entry.endsWith('.riverify')).map((entry) => entry.replace(/\.riverify$/, ''))
for (const name of names) {
  const { project: document } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
  const project = toProductionDocument(document)!
  const run = await runLab(project, { fabricId: '', paper: project.productionProfile.paper, columns: 10, svgNest: false }, () => {}, () => {})
  const floor = sizeYardFloor(run.polygons)
  const fitted = run.size[0].yards
  const pairs = run.polygons.length * (run.polygons.length - 1) / 2
  // The size arm climbs from the area floor and stops at the first height that holds everything.
  console.log(`${name.padEnd(10)} ${String(run.polygons.length).padStart(3)} cuts, ${String(pairs).padStart(5)} pair NFPs | floor ${floor} yd → fitted ${fitted} yd = up to ${fitted - floor + 1} ladder attempt(s), ${YARD_CM} cm per yard`)
}
