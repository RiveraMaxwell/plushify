import { patternScaleFromCalibration, YARD_CM } from '../size/sizeMath'
import { DEFAULT_ADVANCED_PRINT_SETTINGS, DEFAULT_FABRIC_WIDTH_CM, pieceCopyPlan, type AdvancedPrintSettings, type MaterialPlan, type PatternPiece, type ProductionProfile, type SourceMesh, type Vec2 } from '../../types/project'
import { offsetClosedPolygon } from './clipperOffset'
import { getConnectedPatterns, computeSeamMarks, type SeamMark } from './seamMarks'

export const PAPER_SIZES = { A4: [21, 29.7], A3: [29.7, 42], Letter: [21.59, 27.94], Legal: [21.59, 35.56] } as const
export const PRINT_MARGIN_CM = 0.8
export const TILE_OVERLAP_CM = 0.6
const PIECE_GAP_CM = 0.35
const FULL_PATTERN_MARGIN_CM = 1
const FULL_PATTERN_FOOTER_CM = 1.5
const FULL_PATTERN_GAP_CM = 0.5

export type PaperSize = keyof typeof PAPER_SIZES
export type PrintPiece = { id: number; templateId?: number; flipped?: boolean; instance?: number; displayId: number; name: string; copyPlan: string; copies: number; flippedCopies: number; color: string; fabricNumber: number; fabricName: string; seamPaths: string[]; cutPaths: string[]; width: number; height: number; labelAnchor: Vec2; labelRadius: number; seamMarks: SeamMark[]; directionAngle?: number; directionType?: 'stretch' | 'nap' }

export type PrintPlacement = { piece: PrintPiece; x: number; y: number }
export type PrintPage = { index: number; placements: PrintPlacement[]; tile?: { column: number; columns: number; row: number; rows: number } }
export type FullPatternLayout = { width: number; height: number; placements: PrintPlacement[] }
export interface ProductionDocument { name: string; sourceMesh: SourceMesh; pieceSet: { pieces: PatternPiece[] }; materialPlan: MaterialPlan; productionProfile: ProductionProfile }

function documentScale(project: ProductionDocument): number { return project.sourceMesh.modelToPhysicalScale }
function allowanceMm(project: ProductionDocument): number { return project.productionProfile.allowanceMm }

export function resolvedPrintSettings(profile: ProductionProfile): AdvancedPrintSettings {
  const advanced = profile.advanced
  return {
    ...DEFAULT_ADVANCED_PRINT_SETTINGS,
    ...advanced,
    cutLine: { ...DEFAULT_ADVANCED_PRINT_SETTINGS.cutLine, ...advanced?.cutLine },
    stitchLine: { ...DEFAULT_ADVANCED_PRINT_SETTINGS.stitchLine, ...advanced?.stitchLine },
    tileLine: { ...DEFAULT_ADVANCED_PRINT_SETTINGS.tileLine, ...advanced?.tileLine },
  }
}

export function paperDimensions(paperName: PaperSize, settings: AdvancedPrintSettings): [number, number] {
  const [portraitWidth, portraitHeight] = PAPER_SIZES[paperName]
  return settings.orientation === 'landscape' ? [portraitHeight, portraitWidth] : [portraitWidth, portraitHeight]
}

export function createPrintLayout(project: ProductionDocument, paperName: PaperSize) {
  const settings = resolvedPrintSettings(project.productionProfile)
  const [width, height] = paperDimensions(paperName, settings)
  const margin = settings.marginMm / 10, overlap = settings.tileOverlapMm / 10
  const usableWidth = width - margin * 2, usableHeight = height - margin * 2
  const correction = settings.scaleCorrectionPercent / 100
  const scale = patternScaleFromCalibration(project.sourceMesh.model, { modelToPhysicalScale: documentScale(project) }) * correction, allowance = Math.max(0, allowanceMm(project)) / 10 * correction
  const getConnected = getConnectedPatterns(project.sourceMesh.model.faces, project.pieceSet.pieces)
  const pieces = project.pieceSet.pieces.filter((piece) => (piece.templateId ?? piece.id) === piece.id && piece.includeInPrint !== false).flatMap((piece) => buildPiece(project, piece, scale, allowance, getConnected))
  const pages: PrintPage[] = []
  let placements: PrintPlacement[] = [], x = margin, y = margin, rowHeight = 0
  const pushPage = () => { if (placements.length) pages.push({ index: pages.length + 1, placements }); placements = []; x = margin; y = margin; rowHeight = 0 }

  for (const piece of [...pieces].sort((a, b) => Math.max(b.width, b.height) - Math.max(a.width, a.height))) {
    if (piece.width > usableWidth || piece.height > usableHeight) {
      pushPage()
      const stepX = usableWidth - overlap, stepY = usableHeight - overlap
      const columns = Math.max(1, Math.ceil((piece.width - overlap) / stepX)), rows = Math.max(1, Math.ceil((piece.height - overlap) / stepY))
      for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) pages.push({ index: pages.length + 1, placements: [{ piece, x: margin - column * stepX, y: margin - row * stepY }], tile: { column: column + 1, columns, row: row + 1, rows } })
      continue
    }
    if (x + piece.width > width - margin) { x = margin; y += rowHeight + PIECE_GAP_CM; rowHeight = 0 }
    if (y + piece.height > height - margin) pushPage()
    placements.push({ piece, x, y }); x += piece.width + PIECE_GAP_CM; rowHeight = Math.max(rowHeight, piece.height)
  }
  pushPage()
  return { paper: { width, height }, pages, pieces }
}

/**
 * Page grid for an already-packed free-size sheet on paper. Shared by
 * tileSheetToPages and the lab sheet overlay so cuts/numbers always match.
 */
export function sheetTileGrid(sheetWidth: number, sheetHeight: number, paperName: PaperSize, settings: AdvancedPrintSettings) {
  const [width, height] = paperDimensions(paperName, settings)
  const margin = settings.marginMm / 10, overlap = settings.tileOverlapMm / 10
  const usableWidth = width - margin * 2, usableHeight = height - margin * 2
  const stepX = usableWidth - overlap, stepY = usableHeight - overlap
  const columns = Math.max(1, Math.ceil((sheetWidth - overlap) / stepX)), rows = Math.max(1, Math.ceil((sheetHeight - overlap) / stepY))
  return { width, height, margin, overlap, usableWidth, usableHeight, stepX, stepY, columns, rows }
}

/**
 * Tiles an already-packed free-size sheet (live shelf or lab nest) onto paper
 * pages with the same margin/overlap math as the oversized branch above, so the
 * lab can show page previews identical to PrintStudio and prove fewer pages.
 */
export function tileSheetToPages(sheet: FullPatternLayout, paperName: PaperSize, settings: AdvancedPrintSettings): { paper: { width: number; height: number }; pages: PrintPage[] } {
  const grid = sheetTileGrid(sheet.width, sheet.height, paperName, settings)
  const { width, height, margin, stepX, stepY, columns, rows } = grid
  if (!sheet.placements.length) return { paper: { width, height }, pages: [] }
  const tiled = columns > 1 || rows > 1
  const pages: PrintPage[] = []
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++)
    pages.push({
      index: pages.length + 1,
      placements: sheet.placements.map(({ piece, x, y }) => ({ piece, x: x + margin - column * stepX, y: y + margin - row * stepY })),
      ...(tiled ? { tile: { column: column + 1, columns, row: row + 1, rows } } : {}),
    })
  return { paper: { width, height }, pages }
}

export function createFullPatternLayout(project: ProductionDocument, fabricId?: string): FullPatternLayout {
  const correction = resolvedPrintSettings(project.productionProfile).scaleCorrectionPercent / 100
  const scale = patternScaleFromCalibration(project.sourceMesh.model, { modelToPhysicalScale: documentScale(project) }) * correction
  const allowance = Math.max(0, allowanceMm(project)) / 10 * correction
  const getConnected = getConnectedPatterns(project.sourceMesh.model.faces, project.pieceSet.pieces)
  const pieces = project.pieceSet.pieces
    .filter((piece) => (piece.templateId ?? piece.id) === piece.id && piece.includeInPrint !== false && (fabricId === undefined || piece.colorId === fabricId))
    .flatMap((piece) => buildPiece(project, piece, scale, allowance, getConnected))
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

export interface YardSheet { width: number; height: number; yards: number; placements: PrintPlacement[]; unplaced: PrintPiece[] }

/**
 * Fixed bolt-width sheet: width = bolt (X), height = yards × YARD_CM (Y,
 * grows down). Same buildPiece geometry, shelf-packed to the fixed bolt
 * width. Overflow lands in unplaced, never scaled.
 * ponytail: shelf-pack ceiling = wasteful vs true nesting.
 */
export function createYardLayout(project: ProductionDocument, fabricId: string, boltWidthCm: number, yards: number): YardSheet {
  const bolt = Number.isFinite(boltWidthCm) && boltWidthCm > 0 ? Math.min(boltWidthCm, 1000) : DEFAULT_FABRIC_WIDTH_CM
  const count = Number.isFinite(yards) && yards > 0 ? Math.min(Math.floor(yards), 99) : 1
  const width = bolt, height = count * YARD_CM
  const correction = resolvedPrintSettings(project.productionProfile).scaleCorrectionPercent / 100
  const scale = patternScaleFromCalibration(project.sourceMesh.model, { modelToPhysicalScale: documentScale(project) }) * correction
  const allowance = Math.max(0, allowanceMm(project)) / 10 * correction
  const getConnected = getConnectedPatterns(project.sourceMesh.model.faces, project.pieceSet.pieces)
  const pieces = project.pieceSet.pieces
    .filter((piece) => (piece.templateId ?? piece.id) === piece.id && piece.includeInPrint !== false && piece.colorId === fabricId)
    .flatMap((piece) => buildYardInstances(project, piece, scale, allowance, getConnected))
    .sort((a, b) => Math.max(b.width, b.height) - Math.max(a.width, a.height))

  const placements: PrintPlacement[] = [], unplaced: PrintPiece[] = []
  let x = FULL_PATTERN_MARGIN_CM, y = FULL_PATTERN_MARGIN_CM, rowHeight = 0
  const innerWidth = width - FULL_PATTERN_MARGIN_CM, innerHeight = height - FULL_PATTERN_MARGIN_CM
  for (const piece of pieces) {
    if (piece.width + FULL_PATTERN_MARGIN_CM * 2 > width || piece.height + FULL_PATTERN_MARGIN_CM * 2 > height) { unplaced.push(piece); continue }
    if (x > FULL_PATTERN_MARGIN_CM && x + piece.width > innerWidth) { x = FULL_PATTERN_MARGIN_CM; y += rowHeight + FULL_PATTERN_GAP_CM; rowHeight = 0 }
    if (y + piece.height > innerHeight) { unplaced.push(piece); continue }
    placements.push({ piece, x, y })
    x += piece.width + FULL_PATTERN_GAP_CM
    rowHeight = Math.max(rowHeight, piece.height)
  }
  return { width, height, yards: count, placements, unplaced }
}

/**
 * Fewest yards that actually pack every instance. Area math undercounts
 * packing waste, so grow the sheet until unplaced drains. Width-overflow
 * never heals with more yards (sheet only grows taller), so bail early
 * instead of rebuilding 99 layouts.
 */
export function fitYardLayout(project: ProductionDocument, fabricId: string, boltWidthCm: number, minYards: number): YardSheet {
  const base = Number.isFinite(minYards) && minYards > 0 ? Math.min(Math.floor(minYards), 99) : 1
  let current = createYardLayout(project, fabricId, boltWidthCm, base)
  if (!current.unplaced.length) return current
  const bolt = Number.isFinite(boltWidthCm) && boltWidthCm > 0 ? Math.min(boltWidthCm, 1000) : 0
  if (current.unplaced.some((piece) => piece.width + 2 > bolt)) return current
  let stale = 0
  for (let yards = base + 1; yards <= 99 && current.unplaced.length > 0; yards++) {
    const next = createYardLayout(project, fabricId, boltWidthCm, yards)
    if (next.unplaced.length >= current.unplaced.length) { stale += 1; if (stale >= 3) break; continue }
    stale = 0
    current = next
  }
  return current
}

function buildPiece(project: ProductionDocument, piece: PatternPiece, scale: number, allowance: number, getConnected: (uvIdx: number) => number[]): PrintPiece[] {
  const loops = boundaryLoops(project, piece)
  if (!loops.length) return []
  const angle = piece.rotation || 0
  let seamLoops = loops.map((loop) => loop.map(({ point }) => rotate([point[0], -point[1]], angle)))
  const minX = Math.min(...seamLoops.flatMap((loop) => loop.map((point) => point[0]))), minY = Math.min(...seamLoops.flatMap((loop) => loop.map((point) => point[1])))
  seamLoops = seamLoops.map((loop) => loop.map(([x, y]) => [(x - minX) * scale, (y - minY) * scale] as Vec2))
  const outerIndex = seamLoops.reduce((best, loop, index) => Math.abs(signedArea(loop)) > Math.abs(signedArea(seamLoops[best])) ? index : best, 0)
  let cutLoops = seamLoops.map((loop, index) => offsetPolygon(loop, index === outerIndex ? allowance : -allowance))
  const allPoints = [...seamLoops, ...cutLoops].flat()
  const cutMinX = Math.min(...allPoints.map((point) => point[0])), cutMinY = Math.min(...allPoints.map((point) => point[1]))
  seamLoops = seamLoops.map((loop) => loop.map(([x, y]) => [x - cutMinX, y - cutMinY] as Vec2)); cutLoops = cutLoops.map((loop) => loop.map(([x, y]) => [x - cutMinX, y - cutMinY] as Vec2))
  const translated = [...seamLoops, ...cutLoops].flat()
  let width = Math.max(...translated.map((point) => point[0])), height = Math.max(...translated.map((point) => point[1]))
  let turned = false
  if (width > height) { const turn = (loop: Vec2[]) => loop.map(([x, y]) => [height - y, x] as Vec2); seamLoops = seamLoops.map(turn); cutLoops = cutLoops.map(turn); [width, height] = [height, width]; turned = true }
  const getR = getConnected
  const pieceDisplayIds = project.pieceSet.pieces.map((p) => String(p.displayId))
  const seamMarks = computeSeamMarks(
    loops.map((loop, li) => loop.map((v, vi) => ({ idx: v.idx, point: seamLoops[li][vi] }))),
    getR, allowance, 0, 0, pieceDisplayIds,
  )
  const copyPlan = pieceCopyPlan(project.pieceSet.pieces, piece.id)
  const fabricIndex = project.materialPlan.fabrics.findIndex((color) => color.id === piece.colorId)
  const fabric = fabricIndex >= 0 ? project.materialPlan.fabrics[fabricIndex] : undefined
  const { anchor: labelAnchor, radius: labelRadius } = largestInscribedCircle(cutLoops[outerIndex] ?? cutLoops[0] ?? [], width, height)
  return [{ id: piece.id, templateId: piece.templateId ?? piece.id, flipped: piece.mirrored === true, instance: 0, displayId: piece.displayId, name: piece.name || `Piece ${piece.displayId}`, copyPlan: copyPlan.label, copies: copyPlan.copies, flippedCopies: copyPlan.flippedCopies, color: fabric?.value ?? '#ddd', fabricNumber: fabricIndex + 1, fabricName: fabric?.name ?? '', seamPaths: seamLoops.map(svgPath), cutPaths: cutLoops.map(svgPath), width, height, labelAnchor, labelRadius, seamMarks, directionAngle: directionAngle(piece.direction, angle, turned), directionType: piece.direction ? (piece.directionType ?? 'nap') : undefined }]
}

/**
 * Yard-only instance expansion: one footprint per cut (copies + flip-copies
 * from pieceCopyPlan). Regular instances build from the template's own faces;
 * flipped instances build from the mirrored copy's own faces (true mirrored
 * contour + seam marks). copyCount 0 → []. Print/full-pattern keep buildPiece.
 */
function buildYardInstances(project: ProductionDocument, template: PatternPiece, scale: number, allowance: number, getConnected: (uvIdx: number) => number[]): PrintPiece[] {
  const plan = pieceCopyPlan(project.pieceSet.pieces, template.id)
  if (plan.copies + plan.flippedCopies <= 0) return []
  const regular = buildPiece(project, template, scale, allowance, getConnected)[0]
  const instances: PrintPiece[] = []
  for (let k = 0; k < plan.copies; k++) {
    if (!regular) continue
    instances.push({ ...regular, id: template.id * 1000 + k, templateId: template.id, flipped: false, instance: k })
  }
  if (plan.flippedCopies > 0) {
    const mirror = project.pieceSet.pieces.find((candidate) => (candidate.templateId ?? candidate.id) === template.id && candidate.mirrored)
    const flipped = mirror ? buildPiece(project, mirror, scale, allowance, getConnected)[0] : undefined
    const base = flipped ? { ...flipped, directionAngle: regular?.directionAngle ?? flipped.directionAngle, directionType: regular?.directionType ?? flipped.directionType } : regular
    for (let k = 0; k < plan.flippedCopies; k++) {
      if (!base) continue
      instances.push({ ...base, id: template.id * 1000 + plan.copies + k, templateId: template.id, flipped: true, instance: plan.copies + k })
    }
  }
  return instances
}

/**
 * Angle (radians, SVG y-down) of the piece's direction line after the same
 * transforms the geometry gets: UV negate-Y, piece rotation, and the width>height
 * 90° turn. Uniform scale and translation don't affect angle, so they're skipped.
 */
function directionAngle(direction: PatternPiece['direction'], angle: number, turned: boolean): number | undefined {
  if (!direction) return undefined
  let vec: Vec2 = [direction[1][0] - direction[0][0], -(direction[1][1] - direction[0][1])] // negate Y
  vec = rotate(vec, angle)
  if (turned) vec = [-vec[1], vec[0]] // the +90° linear part of the turn map
  if (!vec[0] && !vec[1]) return undefined
  return Math.atan2(vec[1], vec[0])
}


/**
 * Largest circle that fits inside the piece: binary-search the inward-offset
 * distance where the eroded polygon still exists, and take that polygon's
 * centroid as the anchor. A disk of `radius` at `anchor` is inside the shape,
 * so any label fit within it cannot overflow the piece.
 * ponytail: centroid of the near-collapsed eroded polygon is a heuristic incenter
 * (exact for convex, close enough for concave); the 0.8 label margin absorbs slack.
 */
export function largestInscribedCircle(polygon: Vec2[], width: number, height: number): { anchor: Vec2; radius: number } {
  if (polygon.length < 3) return { anchor: [width / 2, height / 2], radius: 0 }
  let low = 0, high = Math.min(width, height) / 2, best = polygon
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2
    const eroded = offsetPolygon(polygon, -mid)
    if (eroded.length >= 3) { low = mid; best = eroded } else { high = mid }
  }
  // Every vertex of the eroded polygon is inside the original with `low` clearance.
  // The area-centroid can fall in a reflex notch (e.g. an L-shape), so anchor to the
  // eroded vertex nearest that centroid: guaranteed inside, still roughly central.
  const [mx, my] = centroid(best)
  const anchor = best.reduce((best, point) => ((point[0] - mx) ** 2 + (point[1] - my) ** 2 < (best[0] - mx) ** 2 + (best[1] - my) ** 2 ? point : best), best[0])
  return { anchor, radius: low }
}

function centroid(points: Vec2[]): Vec2 {
  let area = 0, cx = 0, cy = 0
  for (let i = 0; i < points.length; i++) {
    const [x0, y0] = points[i], [x1, y1] = points[(i + 1) % points.length]
    const cross = x0 * y1 - x1 * y0
    area += cross; cx += (x0 + x1) * cross; cy += (y0 + y1) * cross
  }
  if (!area) { const n = points.length || 1; return [points.reduce((sum, p) => sum + p[0], 0) / n, points.reduce((sum, p) => sum + p[1], 0) / n] }
  area /= 2
  return [cx / (6 * area), cy / (6 * area)]
}

/**
 * SVG transform placing the piece label at its safe interior anchor and shrinking
 * it (max 1×) so its content stays inside the inscribed circle with a 20% margin.
 * Children are authored around (width/2, height/2); this maps that center to the
 * anchor. ponytail: label content radius is a monospace-advance heuristic (~0.6em),
 * upgrade to measured text metrics if labels ever clip.
 */
export function labelTransform(piece: PrintPiece, settings: AdvancedPrintSettings): string {
  const natural = labelContentRadius(piece, settings)
  const scale = natural > 0 && piece.labelRadius > 0 ? Math.min(1, 0.8 * piece.labelRadius / natural) : 1
  const [ax, ay] = piece.labelAnchor
  return `translate(${ax.toFixed(3)} ${ay.toFixed(3)}) scale(${scale.toFixed(4)}) translate(${(-piece.width / 2).toFixed(3)} ${(-piece.height / 2).toFixed(3)})`
}

/** Cutting-sheet ID text: base ID only; flipped tag renders as its own line. */
export function yardIdLabel(piece: PrintPiece): string {
  return `ID#${piece.displayId}`
}

/** ID font size in sheet cm: sized for the SCALE=4 overview zoom (~8px), not true print size. */
export const YARD_ID_FONT = 2
export const YARD_ID_FLIP_DY = 2.2

/**
 * ID-only label transform for the cutting sheet: centers the ID at the
 * inscribed-circle anchor. Scale stays 1 — the overview font below is already
 * exaggerated for the SCALE=4 zoom, so shrinking to fit would turn IDs into
 * sub-pixel dust. Translate only, so flipped pieces keep upright text.
 * ponytail: overview labels overflow small pieces by design (readability over
 * print-size accuracy); shrink-to-fit returns if the sheet ever zooms.
 */
export function yardLabelTransform(piece: PrintPiece): string {
  const [ax, ay] = piece.labelAnchor
  return `translate(${ax.toFixed(3)} ${ay.toFixed(3)}) scale(1.0000) translate(${(-piece.width / 2).toFixed(3)} ${(-piece.height / 2).toFixed(3)})`
}

const MONO_ADVANCE = 0.6 // monospace glyph advance per em

/** Grain arrow geometry, shared by the label renderer and the label-fitting radius. */
export const DIRECTION_ARROW = { length: 2.5, head: .35, gap: .3, fontSize: .35 }

/** Half-width of the ID/name line, the widest label row; the grain arrow sits left of it. */
export function labelNameHalfWidth(piece: PrintPiece): number { return `ID ${piece.displayId} / ${piece.name}`.length * 0.28 * MONO_ADVANCE / 2 }

export function labelContentRadius(piece: PrintPiece, settings: AdvancedPrintSettings): number {
  let dx = 0, up = 0.14, down = 0.14 // ID/name line half-height around its baseline
  if (settings.colorGuideMode === 'swatches') { up = Math.max(up, 0.65 + 0.18); dx = Math.max(dx, 0.18) }
  else { const text = settings.colorTextMode === 'id' ? `color#${piece.fabricNumber}` : piece.fabricName; up = Math.max(up, 0.59 + 0.1); dx = Math.max(dx, text.length * 0.2 * MONO_ADVANCE / 2) }
  dx = Math.max(dx, labelNameHalfWidth(piece))
  if (piece.directionAngle !== undefined) { dx = Math.max(dx, labelNameHalfWidth(piece) + DIRECTION_ARROW.gap + DIRECTION_ARROW.length); up = Math.max(up, DIRECTION_ARROW.length / 2 + 0.14); down = Math.max(down, DIRECTION_ARROW.length / 2 + 0.14) }

  if (settings.copyPlan && settings.showCopyPlan) { down = Math.max(down, 0.42 + 0.105); dx = Math.max(dx, piece.copyPlan.length * 0.21 * MONO_ADVANCE / 2) }
  if (settings.copyPlan && settings.showChecklist) { const { width, bottom } = checklistExtent(piece); down = Math.max(down, 0.72 + bottom); dx = Math.max(dx, width) }
  return Math.hypot(dx, Math.max(up, down))
}

function checklistExtent(piece: PrintPiece): { width: number; bottom: number } {
  const counts = [...(piece.copies > 0 ? [piece.copies] : []), ...(piece.flippedCopies > 0 ? [piece.flippedCopies] : [])]
  const box = 0.18, gap = 0.08
  let bottom = 0, maxCols = 0
  for (const count of counts) {
    const gridRows = Math.ceil(Math.sqrt(count)), gridCols = Math.ceil(count / gridRows)
    maxCols = Math.max(maxCols, gridCols)
    bottom += gridRows * box + (gridRows - 1) * gap + 0.1
  }
  return { width: 0.12 + maxCols * (box + gap), bottom }
}

export function offsetPolygon(points: Vec2[], distance: number): Vec2[] {
  return offsetClosedPolygon(points, distance)
}

export function boundaryLoops(project: ProductionDocument, piece: PatternPiece): { idx: number; point: Vec2 }[][] {
  const edges: [number, number][] = []
  piece.faceIds.forEach((id) => { const face = project.sourceMesh.model.faces[id]; if (!face) return; for (let edge = 0; edge < 3; edge++) if (face.seamMask & (1 << edge)) edges.push([face.uvs[edge], face.uvs[(edge + 1) % 3]]) })
  const loops: { idx: number; point: Vec2 }[][] = []
  while (edges.length) {
    const [start, next] = edges.shift()!, ids = [start, next]
    while (ids.at(-1) !== start) { const end = ids.at(-1)!, index = edges.findIndex(([a, b]) => a === end || b === end); if (index < 0) break; const [a, b] = edges.splice(index, 1)[0]; ids.push(a === end ? b : a) }
    if (ids.at(-1) === start && ids.length > 3) loops.push(ids.slice(0, -1).map((id) => ({ idx: id, point: project.sourceMesh.model.uvs[id] })))
  }
  return loops
}

function svgPath(points: Vec2[]): string { return `${points.map(([x, y], index) => `${index ? 'L' : 'M'}${x.toFixed(3)} ${y.toFixed(3)}`).join(' ')} Z` }
function signedArea(points: Vec2[]): number { return points.reduce((sum, [x, y], index) => { const next = points[(index + 1) % points.length]; return sum + x * next[1] - next[0] * y }, 0) / 2 }
function rotate([x, y]: Vec2, angle: number): Vec2 { return [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)] }