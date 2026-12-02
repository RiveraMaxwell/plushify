/**
 * Workspace input cloning: the exact piece set the Size / Print workspaces feed their nester,
 * produced by the app's own geometry builder (`createYardLayout` → `buildPiece`).
 *
 * Nothing here re-derives contours. `createYardLayout(project, fabric, bolt, 99)` is asked for an
 * absurdly tall sheet purely so every instance is returned; the positions are thrown away and
 * only the `PrintPiece` geometry is used. That keeps the lab honest: if the app's allowance /
 * scale correction / mirror handling changes, the lab follows.
 */
import { createFullPatternLayout, createYardLayout, type PrintPiece, type ProductionDocument } from '../print/printLayout'
import type { Piece2D } from './types'

export const BOLT_CM = 150
/** Tall enough that the shelf packer parks every instance and reports none as unplaced. */
const ALL_INSTANCES_YARDS = 99

export function fabricInstances(project: ProductionDocument, fabricId: string): PrintPiece[] {
  return createYardLayout(project, fabricId, BOLT_CM, ALL_INSTANCES_YARDS).placements.map(({ piece }) => piece)
}

/**
 * Print's piece population: **one footprint per template**, as `createPrintLayout` builds it.
 * Copies and mirror-copies are a label (`copy 2, flip-copy 2`), not extra footprints — that is
 * why the Print path prints fewer pages than the yard path packs pieces.
 */
export function templatePieces(project: ProductionDocument): PrintPiece[] {
  return createFullPatternLayout(project).placements.map(({ piece }) => piece)
}

/** Stable across arms and unique per instance: template + copy index + mirror flag. */
export const pieceKey = (piece: PrintPiece): string =>
  `${piece.templateId ?? piece.id}:${piece.instance ?? 0}${piece.flipped ? 'F' : ''}`

const parsePath = (d: string): [number, number][] =>
  [...d.matchAll(/[ML]\s*(-?[\d.]+)[ ,]+(-?[\d.]+)/g)].map((match) => [Number(match[1]), Number(match[2])])

export function toPiece2D(pieces: PrintPiece[]): { polygons: Piece2D[]; skipped: string[] } {
  const polygons: Piece2D[] = []
  const skipped: string[] = []
  pieces.forEach((piece) => {
    // Footprint = the largest cut loop, the same rule buildPiece uses for `outerIndex`.
    // `cutPaths[0]` happens to be the outer loop today, but a hole would nest as a piece.
    // Every loop is kept as well, because PrintStudio draws all of them (a hole is a hole).
    const loops: [number, number][][] = []
    for (const path of piece.cutPaths) {
      const candidate = parsePath(path)
      if (candidate.length >= 3 && areaOf(candidate) > 0.01) loops.push(candidate)
    }
    loops.sort((left, right) => areaOf(right) - areaOf(left))
    const points = loops[0]
    if (!points) { skipped.push(pieceKey(piece)); return }
    polygons.push({ key: pieceKey(piece), points, loops })
  })
  return { polygons, skipped }
}

/** `contourNest.ts` takes `Vec2[][]` (outer + holes); these fixtures only need the outer. */
export const toNestPieces = (pieces: Piece2D[]) => pieces.map(({ key, points }) => ({ key, contours: [points] }))

export function areaOf(points: [number, number][]): number {
  let sum = 0
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i], [nx, ny] = points[(i + 1) % points.length]
    sum += x * ny - nx * y
  }
  return Math.abs(sum) / 2
}

export const totalArea = (pieces: Piece2D[]): number => pieces.reduce((sum, piece) => sum + areaOf(piece.points), 0)
