import { patternScaleFromCalibration } from '../size/sizeMath'
import { pieceCopyPlan, type MaterialPlan, type PatternPiece, type ProductionProfile, type SourceMesh, type Vec2 } from '../../types/project'
import { offsetClosedPolygon } from './clipperOffset'

export const PAPER_SIZES = { A4: [21, 29.7], A3: [29.7, 42], Letter: [21.59, 27.94], Legal: [21.59, 35.56] } as const
export const PRINT_MARGIN_CM = 0.8
export const TILE_OVERLAP_CM = 0.6
const PIECE_GAP_CM = 0.35
const FULL_PATTERN_MARGIN_CM = 1
const FULL_PATTERN_FOOTER_CM = 1.5
const FULL_PATTERN_GAP_CM = 0.5

export type PaperSize = keyof typeof PAPER_SIZES
export type PrintPiece = { id: number; displayId: number; name: string; copyPlan: string; color: string; seamPaths: string[]; cutPaths: string[]; width: number; height: number }
export type PrintPlacement = { piece: PrintPiece; x: number; y: number }
export type PrintPage = { index: number; placements: PrintPlacement[]; tile?: { column: number; columns: number; row: number; rows: number } }
export type FullPatternLayout = { width: number; height: number; placements: PrintPlacement[] }
export interface ProductionDocument { name: string; sourceMesh: SourceMesh; pieceSet: { pieces: PatternPiece[] }; materialPlan: MaterialPlan; productionProfile: ProductionProfile }

function documentScale(project: ProductionDocument): number { return project.sourceMesh.modelToPhysicalScale }
function allowanceMm(project: ProductionDocument): number { return project.productionProfile.allowanceMm }

export function createPrintLayout(project: ProductionDocument, paperName: PaperSize) {
  const [width, height] = PAPER_SIZES[paperName]
  const usableWidth = width - PRINT_MARGIN_CM * 2, usableHeight = height - PRINT_MARGIN_CM * 2
  const scale = patternScaleFromCalibration(project.sourceMesh.model, { modelToPhysicalScale: documentScale(project) }), allowance = Math.max(0, allowanceMm(project)) / 10
  const pieces = project.pieceSet.pieces.filter((piece) => (piece.templateId ?? piece.id) === piece.id).flatMap((piece) => buildPiece(project, piece, scale, allowance))
  const pages: PrintPage[] = []
  let placements: PrintPlacement[] = [], x = PRINT_MARGIN_CM, y = PRINT_MARGIN_CM, rowHeight = 0
  const pushPage = () => { if (placements.length) pages.push({ index: pages.length + 1, placements }); placements = []; x = PRINT_MARGIN_CM; y = PRINT_MARGIN_CM; rowHeight = 0 }

  for (const piece of [...pieces].sort((a, b) => Math.max(b.width, b.height) - Math.max(a.width, a.height))) {
    if (piece.width > usableWidth || piece.height > usableHeight) {
      pushPage()
      const stepX = usableWidth - TILE_OVERLAP_CM, stepY = usableHeight - TILE_OVERLAP_CM
      const columns = Math.max(1, Math.ceil((piece.width - TILE_OVERLAP_CM) / stepX)), rows = Math.max(1, Math.ceil((piece.height - TILE_OVERLAP_CM) / stepY))
      for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) pages.push({ index: pages.length + 1, placements: [{ piece, x: PRINT_MARGIN_CM - column * stepX, y: PRINT_MARGIN_CM - row * stepY }], tile: { column: column + 1, columns, row: row + 1, rows } })
      continue
    }
    if (x + piece.width > width - PRINT_MARGIN_CM) { x = PRINT_MARGIN_CM; y += rowHeight + PIECE_GAP_CM; rowHeight = 0 }
    if (y + piece.height > height - PRINT_MARGIN_CM) pushPage()
    placements.push({ piece, x, y }); x += piece.width + PIECE_GAP_CM; rowHeight = Math.max(rowHeight, piece.height)
  }
  pushPage()
  return { paper: { width, height }, pages, pieces }
}

export function createFullPatternLayout(project: ProductionDocument): FullPatternLayout {
  const scale = patternScaleFromCalibration(project.sourceMesh.model, { modelToPhysicalScale: documentScale(project) })
  const allowance = Math.max(0, allowanceMm(project)) / 10
  const pieces = project.pieceSet.pieces
    .filter((piece) => (piece.templateId ?? piece.id) === piece.id)
    .flatMap((piece) => buildPiece(project, piece, scale, allowance))
    .sort((a, b) => Math.max(b.width, b.height) - Math.max(a.width, a.height))

  if (!pieces.length) return { width: 7, height: FULL_PATTERN_FOOTER_CM + FULL_PATTERN_MARGIN_CM * 2, placements: [] }

  const totalArea = pieces.reduce((sum, piece) => sum + (piece.width + FULL_PATTERN_GAP_CM) * (piece.height + FULL_PATTERN_GAP_CM), 0)
  const widestPiece = Math.max(...pieces.map((piece) => piece.width))
  const targetWidth = Math.max(widestPiece, Math.sqrt(totalArea * 1.35))
  const placements: PrintPlacement[] = []
  let x = FULL_PATTERN_MARGIN_CM, y = FULL_PATTERN_MARGIN_CM, rowHeight = 0, usedWidth = 0

  for (const piece of pieces) {
    if (x > FULL_PATTERN_MARGIN_CM && x + piece.width > FULL_PATTERN_MARGIN_CM + targetWidth) {
      x = FULL_PATTERN_MARGIN_CM
      y += rowHeight + FULL_PATTERN_GAP_CM
      rowHeight = 0
    }
    placements.push({ piece, x, y })
    usedWidth = Math.max(usedWidth, x + piece.width)
    x += piece.width + FULL_PATTERN_GAP_CM
    rowHeight = Math.max(rowHeight, piece.height)
  }

  return {
    width: Math.max(7, usedWidth + FULL_PATTERN_MARGIN_CM),
    height: y + rowHeight + FULL_PATTERN_FOOTER_CM + FULL_PATTERN_MARGIN_CM,
    placements,
  }
}

function buildPiece(project: ProductionDocument, piece: PatternPiece, scale: number, allowance: number): PrintPiece[] {
  const loops = boundaryLoops(project, piece)
  if (!loops.length) return []
  const angle = piece.rotation || 0
  let seamLoops = loops.map((loop) => loop.map(([x, y]) => rotate([x, -y], angle)))
  const minX = Math.min(...seamLoops.flatMap((loop) => loop.map((point) => point[0]))), minY = Math.min(...seamLoops.flatMap((loop) => loop.map((point) => point[1])))
  seamLoops = seamLoops.map((loop) => loop.map(([x, y]) => [(x - minX) * scale, (y - minY) * scale] as Vec2))
  const outerIndex = seamLoops.reduce((best, loop, index) => Math.abs(signedArea(loop)) > Math.abs(signedArea(seamLoops[best])) ? index : best, 0)
  let cutLoops = seamLoops.map((loop, index) => offsetPolygon(loop, index === outerIndex ? allowance : -allowance))
  const allPoints = [...seamLoops, ...cutLoops].flat()
  const cutMinX = Math.min(...allPoints.map((point) => point[0])), cutMinY = Math.min(...allPoints.map((point) => point[1]))
  seamLoops = seamLoops.map((loop) => loop.map(([x, y]) => [x - cutMinX, y - cutMinY] as Vec2)); cutLoops = cutLoops.map((loop) => loop.map(([x, y]) => [x - cutMinX, y - cutMinY] as Vec2))
  const translated = [...seamLoops, ...cutLoops].flat()
  let width = Math.max(...translated.map((point) => point[0])), height = Math.max(...translated.map((point) => point[1]))
  if (width > height) { const turn = (loop: Vec2[]) => loop.map(([x, y]) => [height - y, x] as Vec2); seamLoops = seamLoops.map(turn); cutLoops = cutLoops.map(turn); [width, height] = [height, width] }
  return [{ id: piece.id, displayId: piece.displayId, name: piece.name || `Piece ${piece.displayId}`, copyPlan: pieceCopyPlan(project.pieceSet.pieces, piece.id).label, color: project.materialPlan.fabrics.find((color) => color.id === piece.colorId)?.value ?? '#ddd', seamPaths: seamLoops.map(svgPath), cutPaths: cutLoops.map(svgPath), width, height }]
}

export function offsetPolygon(points: Vec2[], distance: number): Vec2[] {
  return offsetClosedPolygon(points, distance)
}

export function boundaryLoops(project: ProductionDocument, piece: PatternPiece): Vec2[][] {
  const edges: [number, number][] = []
  piece.faceIds.forEach((id) => { const face = project.sourceMesh.model.faces[id]; if (!face) return; for (let edge = 0; edge < 3; edge++) if (face.seamMask & (1 << edge)) edges.push([face.uvs[edge], face.uvs[(edge + 1) % 3]]) })
  const loops: Vec2[][] = []
  while (edges.length) {
    const [start, next] = edges.shift()!, ids = [start, next]
    while (ids.at(-1) !== start) { const end = ids.at(-1)!, index = edges.findIndex(([a, b]) => a === end || b === end); if (index < 0) break; const [a, b] = edges.splice(index, 1)[0]; ids.push(a === end ? b : a) }
    if (ids.at(-1) === start && ids.length > 3) loops.push(ids.slice(0, -1).map((id) => project.sourceMesh.model.uvs[id]))
  }
  return loops
}

function svgPath(points: Vec2[]): string { return `${points.map(([x, y], index) => `${index ? 'L' : 'M'}${x.toFixed(3)} ${y.toFixed(3)}`).join(' ')} Z` }
function signedArea(points: Vec2[]): number { return points.reduce((sum, [x, y], index) => { const next = points[(index + 1) % points.length]; return sum + x * next[1] - next[0] * y }, 0) / 2 }
function rotate([x, y]: Vec2, angle: number): Vec2 { return [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)] }