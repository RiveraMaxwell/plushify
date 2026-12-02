/** How many of the NFP pairs are the same two shapes twice (copies and mirror-copies)? */
import { readFileSync, readdirSync } from 'node:fs'
import { parseProjectData } from '../app/src/persistence/riverifyArchive'
import { toProductionDocument } from '../app/src/features/lab/runLab'
import { fabricInstances, toPiece2D } from '../app/src/features/lab/pieces'
import { offsetLoop } from '../app/src/features/lab/svgnest/engine'
import { SIZE_GAP_CM } from '../app/src/features/lab/arms'

;(globalThis as unknown as Record<string, unknown>).self = globalThis

/** Shoelace, same sign convention the engine uses to normalise winding. */
const area2 = (points: { x: number; y: number }[]): number => {
  let sum = 0
  for (let i = 0; i < points.length; i++) { const a = points[i], b = points[(i + 1) % points.length]; sum += a.x * b.y - b.x * a.y }
  return sum / 2
}

/** Geometry fingerprint: the inflated loop, rounded to 1 µm. Translation-independent. */
const shape = (points: { x: number; y: number }[]): string => {
  const minX = Math.min(...points.map((point) => point.x)), minY = Math.min(...points.map((point) => point.y))
  const normalised = points.map(({ x, y }) => `${Math.round((x - minX) * 1e4)},${Math.round((y - minY) * 1e4)}`)
  // Winding and start vertex do not change the shape, so rotate to the lexicographically smallest start.
  const smallest = normalised.reduce((best, _, index) => Math.min(best, index), 0)
  return [...normalised.slice(smallest), ...normalised.slice(0, smallest)].join(' ')
}

const names = readdirSync('test_file').filter((entry) => entry.endsWith('.riverify')).map((entry) => entry.replace(/\.riverify$/, ''))
for (const name of names) {
  const { project: document } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
  const project = toProductionDocument(document)!
  const { polygons } = toPiece2D(fabricInstances(project, project.materialPlan.fabrics[0].id))
  const shapes = polygons.map((piece) => {
    const raw = piece.points.map(([x, y]) => ({ x, y }))
    return shape(offsetLoop(area2(raw) > 0 ? raw.slice().reverse() : raw, SIZE_GAP_CM / 2))
  })
  const distinct = new Set(shapes)
  const pairs = new Set<string>()
  for (let i = 0; i < shapes.length; i++) for (let j = 0; j < i; j++) pairs.add(shapes[j] < shapes[i] ? `${shapes[j]}|${shapes[i]}` : `${shapes[i]}|${shapes[j]}`)
  const idPairs = polygons.length * (polygons.length - 1) / 2
  console.log(`${name.padEnd(10)} ${String(polygons.length).padStart(3)} cuts = ${String(distinct.size).padStart(3)} distinct shapes → ${String(pairs.size).padStart(5)} distinct NFP pairs vs ${String(idPairs).padStart(5)} id pairs (${(idPairs / pairs.size).toFixed(1)}× dedupe)`)
}
