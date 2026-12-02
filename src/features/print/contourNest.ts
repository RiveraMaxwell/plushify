import ClipperLib from 'clipper-lib'
import type { Vec2 } from '../../types/project'

/**
 * Contour-accurate bottom-left nesting.
 *
 * Why not no-fit polygons: `GeometryUtil.noFitPolygon` and
 * `Clipper.MinkowskiDiff` both cost 43–2 100 ms per pair on these contours
 * (8–124 vertices, concave), and a 31-piece layout needs ~496 pairs — 20–40 s
 * per evaluation. Measured: `node nesting/bench/nfp-cost.mjs`. This module
 * replaces the primitive with Clipper *intersection* and even so ties the yard
 * counts the old SVGnest GA produced on all three real fixtures.
 * Reproduce: `node nesting/bench/bench.mjs`.
 *
 * The gap is enforced **by construction**: every piece is inflated by `gap / 2`
 * once, so "the inflated contours do not intersect" is exactly "the real gap is
 * at least gap".
 *
 * ponytail: greedy first-fit descent, not a search. Measured parity with the GA
 * on the real fixtures; the upgrade path if a document ever loses a yard to
 * ordering is N seeded orderings through this same function, not a GA.
 */

/**
 * Clipper works in integers. 1e4 units/cm is 1 µm — five orders finer than the
 * 0.5 cm audited gap, and 4–5× faster than the 1e6 the offset path uses
 * (measured: 2.3 s vs 7.4 s on the largest fixture). At 1e4 a 150 cm bolt is 1.5e6
 * units, far below 2^31, so clipper-lib's 32-bit `~~` cast bug (patched for 1e6 in
 * `clipperOffset.ts`) cannot trigger here — this module imports the lib directly.
 */
const SCALE = 1e4
const MITER_LIMIT = 2
/** Any positive intersection is a collision; bigger than integer-rounding dust, smaller than a real sliver. */
const MIN_OVERLAP_CM2 = 1e-5

export interface NestPiece {
  /** Stable identity for the caller's mapping; also the deterministic tiebreak. */
  key: string
  /** Cut contours in piece-local cm. `[0]` is the footprint; holes are ignored. */
  contours: Vec2[][]
}

export interface NestInput {
  pieces: NestPiece[]
  /** `height: 'auto'` grows without bound and reports `usedHeight` (bolt/yards).
   *  A number opens another bin when a piece fits nowhere (paper/pages). */
  bin: { width: number; height: number | 'auto' }
  /** Required clearance between two piece outlines, cm. */
  gap: number
  /** Required clearance between a piece and the bin walls, cm. */
  margin?: number
}

export interface NestPlacement {
  key: string
  /** Translation to apply to the piece's own coordinates. */
  x: number
  y: number
  /** Bin index; 0 for every piece when `height` is `'auto'`. */
  bin: number
}

export interface NestResult {
  placements: NestPlacement[]
  /** Keys that never fitted: degenerate, non-finite, or wider/taller than the bin. */
  unplaced: string[]
  /** Deepest occupied y plus margin, cm. Meaningful for `height: 'auto'`. */
  usedHeight: number
  /** Number of bins opened. Always 1 for `height: 'auto'`. */
  binCount: number
}

type Path = { X: number; Y: number }[]
type Placed = { key: string; points: Vec2[]; box: Box }
type Box = { minX: number; minY: number; maxX: number; maxY: number }

const toPath = (points: Vec2[]): Path => points.map(([x, y]) => ({ X: Math.round(x * SCALE), Y: Math.round(y * SCALE) }))

function bounds(points: Vec2[]): Box {
  const box: Box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  for (const [x, y] of points) {
    if (x < box.minX) box.minX = x
    if (y < box.minY) box.minY = y
    if (x > box.maxX) box.maxX = x
    if (y > box.maxY) box.maxY = y
  }
  return box
}

function polygonArea(points: Vec2[]): number {
  let sum = 0
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i], [nx, ny] = points[(i + 1) % points.length]
    sum += x * ny - nx * y
  }
  return Math.abs(sum) / 2
}

function signedArea(points: Vec2[]): number {
  let sum = 0
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i], [nx, ny] = points[(i + 1) % points.length]
    sum += x * ny - nx * y
  }
  return sum / 2
}

/**
 * Clipper offsets *outward* only for counter-clockwise input. Mirrored pieces carry
 * the reversed winding of their source, so a positive delta would shrink them and
 * silently lose the gap — measured as 0.02 cm on agumon before this normalisation.
 */
const counterClockwise = (points: Vec2[]): Vec2[] => (signedArea(points) < 0 ? [...points].reverse() : points)

/** Outward offset by `distance` cm. Returns the largest loop, or the input unchanged. */
function inflate(points: Vec2[], distance: number): Vec2[] {
  if (distance <= 0) return points
  const offsetter = new ClipperLib.ClipperOffset(MITER_LIMIT, 0.25 * SCALE)
  offsetter.AddPath(toPath(points), ClipperLib.JoinType.jtMiter, ClipperLib.EndType.etClosedPolygon)
  const output: ClipperLib.Paths = []
  offsetter.Execute(output, distance * SCALE)
  if (!output.length) return points
  const largest = output.reduce((best, candidate) => Math.abs(ClipperLib.Clipper.Area(candidate)) > Math.abs(ClipperLib.Clipper.Area(best)) ? candidate : best)
  return largest.map(({ X, Y }) => [X / SCALE, Y / SCALE] as Vec2)
}

const translate = (points: Vec2[], dx: number, dy: number): Vec2[] => points.map(([x, y]) => [x + dx, y + dy])

/**
 * Intersection of two contours, if it exceeds a sliver. Returns the overlap's top
 * edge so the caller can drop the piece straight above it instead of nudging.
 */
function collision(a: Vec2[], b: Vec2[]): { top: number } | null {
  const clipper = new ClipperLib.Clipper()
  clipper.AddPaths([toPath(a)], ClipperLib.PolyType.ptSubject, true)
  clipper.AddPaths([toPath(b)], ClipperLib.PolyType.ptClip, true)
  const output: ClipperLib.Paths = []
  if (!clipper.Execute(ClipperLib.ClipType.ctIntersection, output, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero)) return null
  let area = 0, top = -Infinity
  for (const path of output) {
    area += Math.abs(ClipperLib.Clipper.Area(path))
    for (const { Y } of path) top = Math.max(top, Y / SCALE)
  }
  return area > MIN_OVERLAP_CM2 * SCALE * SCALE ? { top } : null
}

/**
 * Lowest legal drop for one piece into one bin: try every x where a wall or a
 * placed piece ends, fall until nothing collides, keep the lowest y (then the
 * left-most x). Descending by penetration depth is what makes a concave notch
 * usable — a shelf packer can never see it.
 */
function drop(placed: Placed[], local: Vec2[], box: Box, binWidth: number, binHeight: number, margin: number): { x: number; y: number } | null {
  const width = box.maxX - box.minX, height = box.maxY - box.minY
  if (width > binWidth || height > binHeight) return null
  /** Top of the deepest overlap for a piece translated to (dx, y), or null when clear. */
  const overlapTop = (dx: number, y: number): number | null => {
    const moved = translate(local, dx, y)
    let top: number | null = null
    for (const piece of placed) {
      if (piece.box.maxX <= box.minX + dx || piece.box.minX >= box.minX + dx + width) continue
      const hit = collision(moved, piece.points)
      if (hit && (top === null || hit.top > top)) top = hit.top
    }
    return top
  }
  const candidates = new Set<number>([margin])
  for (const piece of placed) candidates.add(piece.box.maxX)
  let best: { x: number; y: number } | null = null
  /** Lower bound on y at this x: the highest placed piece the span crosses. */
  const yFloor = (x: number): number => {
    let floor = margin
    for (const piece of placed) if (piece.box.maxX > x && piece.box.minX < x + width) floor = Math.max(floor, piece.box.maxY)
    return floor
  }
  for (const x of [...candidates].sort((a, b) => a - b)) {
    if (x + width > margin + binWidth) continue
    // Cheap bbox bound first: this is what keeps a 100-copy document interactive.
    // Both sides are global y: translation `best.y` puts the piece's top at box.minY + best.y.
    if (best && yFloor(x) >= box.minY + best.y - 1e-9) continue
    const dx = x - box.minX
    let y = margin - box.minY
    let settled = false
    // Fall until clear. The cap is a safety net against a pathological chain of
    // notches; an unsettled piece is rejected below rather than placed in a clash.
    for (let attempt = 0; attempt < 80; attempt++) {
      const top = overlapTop(dx, y)
      if (top === null) { settled = true; break }
      y = top - box.minY + 0.01
    }
    if (!settled) continue
    if (box.minY + y + height > margin + binHeight) continue
    if (!best || y < best.y - 1e-9 || (Math.abs(y - best.y) <= 1e-9 && x < best.x)) best = { x: dx, y }
    // Nothing can beat resting on the floor, and the candidate list only grows.
    if (best.y <= margin - box.minY + 1e-9) break
  }
  return best
}

function isUsableContour(points: Vec2[] | undefined): points is Vec2[] {
  return !!points && points.length >= 3
    && points.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
    && polygonArea(points) > 1e-9
}

export function nestContours({ pieces, bin, gap, margin = 0 }: NestInput): NestResult {
  const binWidth = Math.max(0, bin.width - margin * 2)
  const binHeight = bin.height === 'auto' ? Infinity : Math.max(0, bin.height - margin * 2)
  const unplaced: string[] = []
  const prepared: { key: string; points: Vec2[]; box: Box; rawBox: Box; area: number }[] = []

  for (const piece of pieces) {
    const outer = piece.contours[0]
    if (!isUsableContour(outer)) { unplaced.push(piece.key); continue }
    // Inflate once: the half-gap on each piece sums to a full gap between pieces.
    const points = inflate(counterClockwise(outer), Math.max(0, gap) / 2)
    prepared.push({ key: piece.key, points, box: bounds(points), rawBox: bounds(outer), area: polygonArea(outer) })
  }

  // Tallest first, then largest, then key: a total order, so runs are identical.
  prepared.sort((a, b) => {
    const height = (b.box.maxY - b.box.minY) - (a.box.maxY - a.box.minY)
    if (Math.abs(height) > 1e-9) return height
    const area = b.area - a.area
    if (Math.abs(area) > 1e-9) return area
    return a.key < b.key ? -1 : a.key > b.key ? 1 : 0
  })

  const placements: NestPlacement[] = []
  const bins: Placed[][] = []
  let usedHeight = 0

  for (const piece of prepared) {
    let target = bins.at(-1)
    let spot = target ? drop(target, piece.points, piece.box, binWidth, binHeight, margin) : null
    if (!spot) {
      // Nowhere in the open bin. A fixed-height bin starts another (a new page);
      // the auto-height bin grows forever, so a failure there is final.
      if (binHeight !== Infinity && target) {
        target = []
        bins.push(target)
        spot = drop(target, piece.points, piece.box, binWidth, binHeight, margin)
      } else if (!target) {
        target = []
        bins.push(target)
        spot = drop(target, piece.points, piece.box, binWidth, binHeight, margin)
      }
    }
    if (!spot) { unplaced.push(piece.key); continue }
    // Report the translation for the caller's own (un-inflated) contour: `spot` was
    // solved for the padded one, which sits gap/2 outside it.
    const x = spot.x + (piece.box.minX - piece.rawBox.minX)
    const y = spot.y + (piece.box.minY - piece.rawBox.minY)
    const points = translate(piece.points, spot.x, spot.y)
    const box = bounds(points)
    target!.push({ key: piece.key, points, box })
    placements.push({ key: piece.key, x, y, bin: bins.indexOf(target!) })
    usedHeight = Math.max(usedHeight, box.maxY)
  }

  return {
    placements,
    unplaced,
    usedHeight: placements.length ? usedHeight + margin : 0,
    binCount: bins.filter((bin) => bin.length).length,
  }
}

