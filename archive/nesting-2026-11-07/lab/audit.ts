import { intersectionArea, offsetLoop } from './clipper'
import type { Piece2D, Placement, Point } from './types'

/**
 * A crossing must be this big to count. Two outlines placed exactly `gap` apart touch after
 * inflation; integer rounding at 1e-4 cm leaves sub-mm dust, which this drops.
 */
const MIN_AREA_CM2 = 1e-3
/** The audited gap is `gap - tolerance`, so "ok" means "at least 0.49 cm" for a 0.5 cm rule. */
const GAP_TOLERANCE_CM = 0.01

export type Audit = {
  placed: number
  missing: string[]
  outside: string[]
  overlaps: number
  gapViolations: number
  /** Worst few offenders, biggest crossing first — a count alone is not actionable. */
  samples: { a: string; b: string; area: number; kind: 'overlap' | 'gap' }[]
}

/**
 * Audits one placement set against the invariant the workspaces need: every piece is inside the
 * sheet, no two outlines cross, and no two outlines are closer than `gap`. The gap test inflates
 * both partners by `gap / 2`, so "no intersection" is exactly "at least `gap` apart" — the same
 * construction the nesters use to place.
 */
export function auditLayout({ pieces, placements, gap, width, height }: {
  pieces: Piece2D[]
  placements: Placement[]
  gap: number
  width: number
  height?: number
}): Audit {
  const byKey = new Map(pieces.map((piece) => [piece.key, piece.points]))
  const buckets = new Map<number, { key: string; points: Point[]; padded: Point[] }[]>()
  const outside: string[] = []
  for (const placement of placements) {
    const points = byKey.get(placement.key)
    if (!points) continue
    const placed = points.map(([x, y]) => ({ x: x + placement.x, y: y + placement.y }))
    const minX = Math.min(...placed.map((point) => point.x)), maxX = Math.max(...placed.map((point) => point.x))
    const minY = Math.min(...placed.map((point) => point.y)), maxY = Math.max(...placed.map((point) => point.y))
    if (minX < -1e-6 || minY < -1e-6 || maxX > width + 1e-6 || (height !== undefined && maxY > height + 1e-6)) outside.push(placement.key)
    const bucket = buckets.get(placement.bin) ?? []
    const padding = Math.max(0, gap - GAP_TOLERANCE_CM) / 2
    bucket.push({ key: placement.key, points: placed, padded: padding ? offsetLoop(placed, padding, { round: true }) : placed })
    buckets.set(placement.bin, bucket)
  }

  // Pieces on different pages cannot clash, so every comparison stays inside its bin.
  let overlaps = 0, gapViolations = 0
  const samples: Audit['samples'] = []
  for (const moved of buckets.values()) {
    for (let i = 0; i < moved.length; i++) {
      for (let j = i + 1; j < moved.length; j++) {
        const crossing = intersectionArea(moved[i].points, moved[j].points)
        if (crossing > MIN_AREA_CM2) { overlaps++; samples.push({ a: moved[i].key, b: moved[j].key, area: crossing, kind: 'overlap' }); continue }
        const padded = intersectionArea(moved[i].padded, moved[j].padded)
        if (padded > MIN_AREA_CM2) { gapViolations++; samples.push({ a: moved[i].key, b: moved[j].key, area: padded, kind: 'gap' }) }
      }
    }
  }
  samples.sort((left, right) => right.area - left.area)
  const placedKeys = new Set(placements.map((placement) => placement.key))
  return {
    placed: placements.length,
    missing: pieces.filter((piece) => !placedKeys.has(piece.key)).map((piece) => piece.key),
    outside,
    overlaps,
    gapViolations,
    samples: samples.slice(0, 5),
  }
}
