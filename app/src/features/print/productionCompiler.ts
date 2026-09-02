import type { Vec2 } from '../../types/project'
import { boundaryLoops, createFullPatternLayout, createPrintLayout, offsetPolygon, type PaperSize, type ProductionDocument } from './printLayout'

export interface ProductionIssue { stage: 'geometry' | 'allowance' | 'nesting' | 'tiling'; message: string; pieceId?: number }
export interface ProductionIntermediate {
  contours: ReturnType<typeof boundaryLoops>[]
  allowedContours: ReturnType<typeof boundaryLoops>[]
  sheet: ReturnType<typeof createFullPatternLayout>
  pages: ReturnType<typeof createPrintLayout>['pages']
  issues: ProductionIssue[]
}

export interface AllowanceStrategy { offset(contour: Vec2[], distanceCm: number): Vec2[] }
export interface NestingStrategy { nest(project: ProductionDocument): ReturnType<typeof createFullPatternLayout> }
export interface TilingStrategy { tile(project: ProductionDocument, paper: PaperSize): ReturnType<typeof createPrintLayout>['pages'] }
export interface ProductionStrategies { allowance: AllowanceStrategy; nesting: NestingStrategy; tiling: TilingStrategy }

export const DEFAULT_PRODUCTION_STRATEGIES: ProductionStrategies = {
  allowance: { offset: offsetPolygon },
  nesting: { nest: createFullPatternLayout },
  tiling: { tile: (project, paper) => createPrintLayout(project, paper).pages },
}

/** Staged, deterministic compiler boundary. Rendering consumes this IR rather than owning geometry policy. */
export function compileProduction(project: ProductionDocument, paper: PaperSize, strategies: ProductionStrategies = DEFAULT_PRODUCTION_STRATEGIES): ProductionIntermediate {
  const templates = project.pieceSet.pieces.filter((piece) => (piece.templateId ?? piece.id) === piece.id && piece.includeInPrint !== false)
  const contours = templates.map((piece) => boundaryLoops(project, piece))
  const issues: ProductionIssue[] = contours.flatMap((loops, index) => loops.length ? [] : [{ stage: 'geometry' as const, pieceId: templates[index].id, message: 'Piece has no closed production contour.' }])
  const allowance = project.productionProfile.allowanceMm / 10
  const allowedContours = contours.map((loops, pieceIndex) => loops.map((loop) => {
    const offset = strategies.allowance.offset(loop.map((v) => v.point), allowance)
    if (!isUsableContour(offset)) issues.push({ stage: 'allowance', pieceId: templates[pieceIndex].id, message: 'Allowance produced a non-finite, collapsed, or self-intersecting contour.' })
    return offset
  }))
  const sheet = strategies.nesting.nest(project), pages = strategies.tiling.tile(project, paper)
  if (sheet.placements.some(({ x, y }) => !Number.isFinite(x) || !Number.isFinite(y))) issues.push({ stage: 'nesting', message: 'Nesting produced a non-finite placement.' })
  if (pages.some((page) => page.placements.some(({ x, y }) => !Number.isFinite(x) || !Number.isFinite(y)))) issues.push({ stage: 'tiling', message: 'Tiling produced a non-finite placement.' })
  return { contours, allowedContours, sheet, pages, issues }
}

export function isUsableContour(points: Vec2[]): boolean {
  return points.length >= 3 && points.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)) && Math.abs(signedArea(points)) > 1e-9 && !hasSelfIntersection(points)
}

function signedArea(points: Vec2[]): number { return points.reduce((sum, [x, y], index) => { const next = points[(index + 1) % points.length]; return sum + x * next[1] - next[0] * y }, 0) / 2 }
function hasSelfIntersection(points: Vec2[]): boolean {
  for (let a = 0; a < points.length; a++) for (let b = a + 1; b < points.length; b++) {
    if (a === b || (a + 1) % points.length === b || a === (b + 1) % points.length) continue
    if (segmentsIntersect(points[a], points[(a + 1) % points.length], points[b], points[(b + 1) % points.length])) return true
  }
  return false
}
function segmentsIntersect(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const cross = (p: Vec2, q: Vec2, r: Vec2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
  const abC = cross(a, b, c), abD = cross(a, b, d), cdA = cross(c, d, a), cdB = cross(c, d, b)
  return abC * abD < 0 && cdA * cdB < 0
}