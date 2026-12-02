/**
 * SVGnest speed survey: where the seconds go and what would buy them back.
 *   part 1  contour complexity per fixture (vertices drive the Minkowski cost)
 *   part 2  size-arm split: NFP vs placement, per fixture (bin = the fitted yard height)
 *   part 3  print-arm split: how many pieces even reach the nester on the document's own paper
 *   part 4  simplification experiment: CleanPolygon tolerances → time and quality
 */
import { readFileSync, readdirSync } from 'node:fs'
import { cpus } from 'node:os'
import { parseProjectData } from '../app/src/persistence/riverifyArchive'
import { toProductionDocument } from '../app/src/features/lab/runLab'
import { BOLT_CM, fabricInstances, templatePieces, toPiece2D } from '../app/src/features/lab/pieces'
import { PRINT_GAP_CM, SIZE_GAP_CM, SIZE_MARGIN_CM, printContext, splitForPages } from '../app/src/features/lab/arms'
import { auditLayout } from '../app/src/features/lab/audit'
import { nestWithSvgNest } from '../app/src/features/lab/svgnest/engine'
import { loadCore } from '../app/src/features/lab/svgnest/core'
import { YARD_CM } from '../app/src/features/size/sizeMath'
import type { Piece2D } from '../app/src/features/lab/types'

// The vendored core attaches itself to `window`/`self`; jsdom provides one in the tests, Node needs it.
;(globalThis as unknown as Record<string, unknown>).self = globalThis
/** Same Clipper build the engine uses, and resolvable from outside `app/`. */
const { ClipperLib } = loadCore()

/** Fitted yard heights measured by `_scratch/ladder-cost.ts` (deterministic). */
const FITTED: Record<string, number> = { agumon: 4, dragonite: 14, grovyle: 2, latias: 7, miltank: 5, primarina: 2, umbreon: 3 }
const SCALE = 1e4

const load = async (name: string) => {
  const { project: document } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
  return toProductionDocument(document)!
}
const usable = BOLT_CM - SIZE_MARGIN_CM * 2
const s = (ms: number) => `${(ms / 1000).toFixed(1)}s`

/** Cross-product sign test: every corner turning the same way. */
const convex = (points: [number, number][]): boolean => {
  let sign = 0
  for (let i = 0; i < points.length; i++) {
    const [ax, ay] = points[i], [bx, by] = points[(i + 1) % points.length], [cx, cy] = points[(i + 2) % points.length]
    const cross = (bx - ax) * (cy - by) - (by - ay) * (cx - bx)
    if (!cross) continue
    const current = cross > 0 ? 1 : -1
    if (sign && sign !== current) return false
    sign = current
  }
  return true
}

/** Clipper's own simplify: drop vertices that sit within `tolerance` cm of the kept loop. */
function simplify(points: [number, number][], tolerance: number): [number, number][] {
  const path = points.map(([x, y]) => ({ X: Math.round(x * SCALE), Y: Math.round(y * SCALE) }))
  const cleaned = ClipperLib.Clipper.CleanPolygon(path, tolerance * SCALE)
  return cleaned.length >= 3 ? cleaned.map(({ X, Y }) => [X / SCALE, Y / SCALE] as [number, number]) : points
}

/** Worst distance from a dropped vertex to the simplified loop, cm — the visible quality cost. */
function deviation(points: [number, number][], simplified: [number, number][]): number {
  const distance = ([px, py]: [number, number], [ax, ay]: [number, number], [bx, by]: [number, number]) => {
    const dx = bx - ax, dy = by - ay, length = dx * dx + dy * dy
    const t = length ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length)) : 0
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
  }
  return Math.max(...points.map((point) => Math.min(...simplified.map((_, index) => distance(point, simplified[index], simplified[(index + 1) % simplified.length])))))
}

const names = readdirSync('test_file').filter((entry) => entry.endsWith('.riverify')).map((entry) => entry.replace(/\.riverify$/, ''))
console.log(`machine: ${cpus().length} cores, ${cpus()[0].model.trim()}`)

console.log('\n=== 1. contour complexity (yard instances of each document\'s first fabric)')
const polygonsByName = new Map<string, Piece2D[]>()
for (const name of names) {
  const project = await load(name)
  const { polygons } = toPiece2D(fabricInstances(project, project.materialPlan.fabrics[0].id))
  polygonsByName.set(name, polygons)
  const counts = polygons.map((piece) => piece.points.length).sort((a, b) => a - b)
  const convexCount = polygons.filter((piece) => convex(piece.points)).length
  console.log(`${name.padEnd(10)} ${String(polygons.length).padStart(3)} pieces, ${String(counts.reduce((a, b) => a + b, 0)).padStart(6)} vertices (min ${counts[0]}, med ${counts[Math.floor(counts.length / 2)]}, max ${counts.at(-1)}), convex ${convexCount}/${polygons.length}, pairs ${polygons.length * (polygons.length - 1) / 2}`)
}

console.log('\n=== 2. size arm: NFP vs placement (fitted bin, cold NFP cache)')
for (const name of ['primarina', 'grovyle', 'dragonite']) {
  const polygons = polygonsByName.get(name)!
  const binHeight = FITTED[name] * YARD_CM - SIZE_MARGIN_CM * 2
  const result = nestWithSvgNest(polygons, { binWidth: usable, binHeight, gap: SIZE_GAP_CM, gravity: 'length', cacheKey: `survey:${name}` })
  const audit = auditLayout({ pieces: polygons, placements: result.placements, gap: SIZE_GAP_CM, width: usable, height: binHeight })
  console.log(`${name.padEnd(10)} ${String(result.nfpCount).padStart(4)} NFPs ${s(result.nfpMs).padStart(7)} (${(result.nfpMs / result.nfpCount).toFixed(0)}ms each) | place ${s(result.placeMs).padStart(6)} (${(result.placeMs / (result.nfpMs + result.placeMs) * 100).toFixed(0)}% of the pass) | bins ${result.binCount}, unplaced ${result.unplaced.length}, ${audit.overlaps} overlap`)
}

console.log('\n=== 3. print arm: pieces that reach the nester on the document\'s own paper')
for (const name of ['grovyle', 'dragonite']) {
  const project = await load(name)
  const context = printContext(project, project.productionProfile.paper)
  const templates = templatePieces(project)
  const { fitting, oversized } = splitForPages(templates, context)
  const { polygons } = toPiece2D(fitting)
  const result = nestWithSvgNest(polygons, { binWidth: context.usableWidth, binHeight: context.usableHeight, gap: PRINT_GAP_CM })
  console.log(`${name.padEnd(10)} paper ${project.productionProfile.paper} ${context.width}×${context.height}: ${templates.length} templates → ${fitting.length} nested, ${oversized.length} tiled | ${result.nfpCount} NFPs ${s(result.nfpMs)}, place ${s(result.placeMs)}, bins ${result.binCount}`)
}

console.log('\n=== 4. simplification (Clipper CleanPolygon on the raw cut contours, grovyle size arm)')
{
  const polygons = polygonsByName.get('grovyle')!
  const binHeight = FITTED.grovyle * YARD_CM - SIZE_MARGIN_CM * 2
  const before = polygons.reduce((sum, piece) => sum + piece.points.length, 0)
  for (const tolerance of [0, 0.05, 0.1, 0.3, 1]) {
    const simplified = tolerance ? polygons.map((piece) => ({ ...piece, points: simplify(piece.points, tolerance) })) : polygons
    const after = simplified.reduce((sum, piece) => sum + piece.points.length, 0)
    const worst = tolerance ? Math.max(...polygons.map((piece, index) => deviation(piece.points, simplified[index].points))) : 0
    const started = performance.now()
    const result = nestWithSvgNest(simplified, { binWidth: usable, binHeight, gap: SIZE_GAP_CM, gravity: 'length', cacheKey: `simplify:${tolerance}` })
    const audit = auditLayout({ pieces: simplified, placements: result.placements, gap: SIZE_GAP_CM, width: usable, height: binHeight })
    console.log(`tolerance ${String(tolerance).padEnd(5)} cm: ${String(before).padStart(6)} → ${String(after).padStart(5)} vertices (${(after / before * 100).toFixed(0)}%), worst dropped vertex ${worst.toFixed(3)} cm | ${String(result.nfpCount).padStart(4)} NFPs ${s(result.nfpMs).padStart(7)}, place ${s(result.placeMs).padStart(6)}, total ${s(performance.now() - started).padStart(7)} | bins ${result.binCount}, unplaced ${result.unplaced.length}, ${audit.overlaps} overlap / ${audit.gapViolations} gap / ${audit.outside.length} outside`)
  }
}
