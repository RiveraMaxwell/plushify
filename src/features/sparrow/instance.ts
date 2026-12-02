/**
 * The sparrow ⇄ geometry mapping, promoted out of the archived lab (`runLab.ts`) into the app.
 * These are the only two functions the app's nester needs from the lab, and they are pure: no
 * worker, no wasm, no lab imports — so they run (and test) anywhere.
 *
 * `Piece2D` / `Placement` are defined here rather than imported from `features/lab/types` because
 * the lab is being archived and the app must not depend on it. They are the same three-line shapes
 * the lab used; see the promote-out commit for the original.
 */
import type { SparrowSolution } from './sparrowClient'

/** `points` is the outer loop (what the packer nests); `loops` is every cut loop, holes included. */
export type Piece2D = { key: string; points: [number, number][]; loops?: [number, number][][]; rotation?: number }
export type Placement = { key: string; x: number; y: number; bin: number }

/**
 * Free 90° steps. Measured against nap-locked `[0]` at −21 pages / −1 yard with zero audit
 * regressions, so rotation is always on.
 */
export const SPARROW_ORIENTATIONS = [0, 90, 180, 270]

/**
 * The initial strip width jagua-rs 0.8.3 will compute for this instance.
 *
 * The engine sizes the strip itself: `spp/io/import.rs:49` sets `width = total_item_area /
 * strip_height` (a 100 %-density guess) and `Strip → Container` then deflates that rect by
 * `separation / 2` on every side. A small piece count on a tall strip therefore yields a
 * sub-millimetre sliver; the deflate eats it and `offset_shape_once` bails with **"Offset resulted
 * in an empty polygon"**, which crosses the wasm boundary as a `unreachable` trap — the worker
 * dies, not a recoverable `Err`.
 *
 * Reproduced from a real fixture: grovyle's fourth fabric is two 26.6 cm² pieces on a 148 cm strip,
 * so the engine asks for `53.2 / 148 = 0.36 cm` and then deflates it by 0.5. `rejectsInstance`
 * refuses that input while the caller still has a working fallback.
 */
export function initialStripWidth(pieces: Piece2D[], stripHeight: number): number {
  if (!(stripHeight > 0)) return 0
  const total = pieces.reduce((sum, piece) => sum + Math.abs(loopArea(piece.points)), 0)
  return total / stripHeight
}

/**
 * Does the engine's own initial strip survive the separation deflate? `width − separation` must stay
 * positive, otherwise the container is empty before the solver starts. Callers pass the same
 * `clearance` they hand the bridge, because that is the value that became `offset / 2`.
 */
export function rejectsInstance(pieces: Piece2D[], stripHeight: number, separation: number): boolean {
  return initialStripWidth(pieces, stripHeight) <= separation
}

function loopArea(points: [number, number][]): number {
  return points.reduce((sum, [x, y], index) => {
    const next = points[(index + 1) % points.length]
    return sum + x * next[1] - next[0] * y
  }, 0) / 2
}

/**
 * `ExtSPInstance` for jagua-rs 0.8.3 — the schema the pinned bridge imports. One item per piece
 * with `demand: 1`, so the mapping back to piece keys stays trivial. Free 90° steps
 * (`allowed_orientations: [0, 90, 180, 270]`). Full quality (`min_quality: null`), outer loop only
 * — the outline every other arm packs and the audit judges. Separation is not in the JSON: the
 * bridge takes it as `clearance`.
 */
export function toSparrowInstance(pieces: Piece2D[], stripHeight: number, orientations: number[] = SPARROW_ORIENTATIONS): string {
  return JSON.stringify({
    name: 'lab',
    strip_height: stripHeight,
    items: pieces.map((piece, id) => ({
      id,
      demand: 1,
      allowed_orientations: orientations,
      min_quality: null,
      // The points are swapped, and this is load-bearing: a strip's fixed dimension is its height,
      // so it must carry the axis the sheet *constrains* — across the bolt (or the block), which
      // is the piece's x. The piece's y is the sheet's free axis (the length) and rides the
      // strip's growth. Unswapped, a piece longer than the strip in y — legal on a yard sheet,
      // where y is the length — cannot be placed at all, and every non-square piece comes back
      // transposed. `fromSparrowSolution` swaps the placement back, so the drawn geometry is the
      // piece's own. (dragonite's yard arm caught this: construction failed on exactly such a
      // piece, and the pages numbers were quietly wrong before it.)
      shape: { type: 'simple_polygon', data: piece.points.map(([x, y]) => [y, x]) },
    })),
  })
}

/**
 * Bridge output → placements. A strip's fixed dimension is its height and it grows along its
 * width, so sheet coordinates are the strip's swapped: `x` across the bolt (or the block), `y`
 * along it. `missing` is every piece the layout never placed; the bridge refuses a layout it
 * cannot construct at all, so a shortfall here is a drop, not an error.
 *
 * The **rotation** is baked into the piece's own points; the **translation stays in the
 * placement**. That split is load-bearing, not a style choice: the audit and the previews all
 * compute `polygon.points + placement`, and the previews take their polygons from the
 * *document*, not from the run — so a translation folded into the points would be invisible to
 * them and every piece would draw at the same offset. `Placement` carries no rotation, so the
 * rotation has to live in the geometry instead, and the caller hands the baked set back for the
 * previews to draw (`pieces` on the result). The instance swaps every point to `(y, x)` (a
 * strip's fixed axis is its height), so the engine rotates in that frame and the sheet point is
 * the transpose of the engine point.
 *
 * Deriving the sign, because getting it backwards is invisible at three of four orientations.
 * jagua's `rot_m` is `[[cos, -sin], [sin, cos]]` (CCW), and `rot_transl_m` composes it with the
 * translation, so an engine-frame point `e` lands at `R·e + T`. With `e = (y, x)` — the transpose
 * `toSparrowInstance` sends — and `R·e = (y·cos − x·sin, y·sin + x·cos)`, the sheet point is
 * `(across + y·cos − x·sin, along + y·sin + x·cos)`. After the translation is pulled out as the
 * placement, the rotation about the piece origin is
 * `x' = x·cosθ + y·sinθ`, `y' = y·cosθ − x·sinθ`.
 *
 * The transposed sin terms are easy to flip, and a flip rotates by −θ instead — which is the
 * identity at 0° and 180° and wrong only at 90°/270°. That is not a cosmetic difference: on
 * miltank it produced 18 overlapping pairs (474 cm² of shared ink) and 8 placements outside the
 * strip, because a mirrored footprint no longer fits where the engine put it.
 * `_scratch/pp-compare.mts` audits both conventions against the engine's own output; only this one
 * reports zero overlaps.
 */
export function fromSparrowSolution(solution: SparrowSolution, pieces: Piece2D[]): { placements: Placement[]; missing: string[]; pieces: Piece2D[] } {
  const placements: Placement[] = []
  const placed: Piece2D[] = []
  for (const item of solution.layout.placed_items) {
    const piece = pieces[item.item_id]
    if (!piece) continue
    // The bridge ships `reflection_axes: []`, so a reflection is a schema surprise, not a layout.
    if (item.transformation.reflected) throw new Error('bridge reported a reflection; the bridge ships reflection_axes: []')
    const radians = (item.transformation.rotation * Math.PI) / 180
    const cos = Math.cos(radians)
    const sin = Math.sin(radians)
    const [along, across] = item.transformation.translation
    // Every loop turns by the same amount about the piece's own origin, so the outer outline and
    // the holes stay in the same relative place. Rotating only `points` would leave a preview
    // showing the unrotated outline while the audit (which reads `points`) stayed clean.
    // Counterclockwise about the piece origin, in the document's frame — see the sign derivation
    // above: the sheet point is the transpose of the engine's, which swaps the sin terms.
    const turn = (loop: [number, number][]): [number, number][] =>
      loop.map(([x, y]): [number, number] => [x * cos + y * sin, y * cos - x * sin])
    placed.push({ ...piece, points: turn(piece.points), loops: piece.loops?.map(turn), rotation: item.transformation.rotation })
    placements.push({ key: piece.key, x: across, y: along, bin: 0 })
  }
  const placedKeys = new Set(placements.map((placement) => placement.key))
  const unplaced = pieces.filter((piece) => !placedKeys.has(piece.key))
  // Unplaced pieces stay in the set so the audit's own `missing` list is the real one.
  return { placements, missing: unplaced.map((piece) => piece.key), pieces: [...placed, ...unplaced] }
}