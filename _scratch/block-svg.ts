/** Feasibility: SVGnest-pool pack all templates into a block `columns` pages wide, fixed page height, then sliceBlock. */
import { readFileSync } from 'fs'
import { parseProjectData } from '../app/src/persistence/riverifyArchive'
import { templatePieces, toPiece2D } from '../app/src/features/lab/pieces'
import { printContext, sliceBlock, PRINT_GAP_CM, STACK_COLUMNS } from '../app/src/features/lab/arms'
import { nestWithSvgNest } from '../app/src/features/lab/svgnest/engine'
import { YARD_CM } from '../app/src/features/size/sizeMath'

// core.ts evaluates the vendored clipper/geometry/svgnest in a worker-like `self` scope.
;(globalThis as any).self = globalThis

const FIXTURES = ['agumon', 'dragonite', 'grovyle', 'latias', 'miltank', 'primarina', 'umbreon']
const seconds = (ms: number) => (ms < 10000 ? `${(ms / 1000).toFixed(2)} s` : `${Math.round(ms / 1000)} s`)
const areaOf = (points: [number, number][]) => {
  let sum = 0
  for (let i = 0; i < points.length; i++) { const [x, y] = points[i], [nx, ny] = points[(i + 1) % points.length]; sum += x * ny - nx * y }
  return Math.abs(sum) / 2
}
const bboxW = (points: [number, number][]) => Math.max(...points.map(([x]) => x)) - Math.min(...points.map(([x]) => x))

for (const name of FIXTURES) {
  const { project } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
  const templates = templatePieces(project)
  const context = printContext(project, project.productionProfile.paper)
  const { polygons, skipped } = toPiece2D(templates)
  const stepX = context.usableWidth - context.overlap
  const widest = Math.max(...polygons.map((p) => bboxW(p.points)))
  const blockColumns = Math.max(STACK_COLUMNS, Math.ceil((widest - context.overlap) / stepX), 1)
  const allArea = polygons.reduce((sum, p) => sum + areaOf(p.points), 0)

  for (const columns of [STACK_COLUMNS, blockColumns]) {
    const sheetW = columns * context.usableWidth
    // Fixed-height bin: place page-rows worth of height. Try rows = ceil(polygons*cell/sheet) area floor + slack.
    const cell = context.usableWidth * context.usableHeight
    const rows = Math.max(1, Math.ceil(allArea / (sheetW * context.usableHeight)) + 2)
    const sheetH = rows * context.usableHeight
    const started = performance.now()
    const result = nestWithSvgNest(polygons, { binWidth: sheetW, binHeight: sheetH, gap: PRINT_GAP_CM, gravity: 'length', cacheKey: `block:${name}:${columns}` , orderings: ['area']})
    const placements = result.placements
    // usedHeight from the placements' real extent
    const used = placements.length ? Math.max(...placements.map((p) => p.y + Math.max(...Object.values({})))) : 0
    const sliced = sliceBlock(placements, polygons, { ...context, columns, usedHeight: resultBucketsUsed(placements, polygons) })
    console.log(`${name.padEnd(10)} ${columns}c bin ${sheetW.toFixed(0)}×${sheetH.toFixed(0)}: ${result.nfpCount} NFPs ${seconds(result.nfpMs)}, bins ${result.binCount}/${rows}, unplaced ${result.unplaced.length} + ${skipped.length}, cells ${sliced.cells}, cut ${sliced.cut}/${polygons.length} → ${sliced.cells} pages ${seconds(performance.now() - started)}`)
  }
}

function resultBucketsUsed(placements: { key: string; x: number; y: number }[], polygons: { key: string; points: [number, number][] }[]): number {
  const boxes = new Map(polygons.map((p) => [p.key, { minY: Math.min(...p.points.map(([, y]) => y)), maxY: Math.max(...p.points.map(([, y]) => y)) }]))
  let used = 0
  for (const placement of placements) { const b = boxes.get(placement.key); if (b) used = Math.max(used, placement.y + b.maxY) }
  return used
}
