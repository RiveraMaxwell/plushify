/**
 * The lab's arms, minus SVGnest (that one runs in a worker — see `runLab.ts`).
 *
 * Every arm keeps the *policy* of the workspace it imitates (bolt width, gap, margin, "one bin =
 * one page"), not its React UI. The `original` arms call the app's own packers, so their numbers
 * cannot drift from what ships.
 */
import { YARD_CM } from '../size/sizeMath'
import { createPrintLayout, fitYardLayout, paperDimensions, resolvedPrintSettings, type PaperSize, type PrintPiece, type ProductionDocument } from '../print/printLayout'
import { nestContours } from '../print/contourNest'
import { auditLayout, type Audit } from './audit'
import { BOLT_CM, pieceKey, toNestPieces, toPiece2D, totalArea } from './pieces'
import type { Piece2D, Placement } from './types'

/** Mirrors `FULL_PATTERN_GAP_CM` / `FULL_PATTERN_MARGIN_CM` in printLayout.ts (private there). */
export const SIZE_GAP_CM = 0.5
export const SIZE_MARGIN_CM = 1
/** Mirrors `PIECE_GAP_CM` in printLayout.ts (private there). */
export const PRINT_GAP_CM = 0.35
/** Default block width in pages for the stack arm: 10 across, as many rows as it needs. */
export const STACK_COLUMNS = 10

export type SizeRun = {
  arm: string
  yards: number
  placements: Placement[]
  unplaced: string[]
  ms: number
  audit: Audit
  /** The geometry the placements offset, when the arm transformed it (sparrow's rotation bake).
   *  The previews fall back to the document's polygons when an arm leaves this unset. */
  polygons?: Piece2D[]
  /** What the arm's levers were, when it has any (SVGnest tuning; `runLab.ts` builds it). */
  note?: string
}

export type PrintContext = { width: number; height: number; margin: number; usableWidth: number; usableHeight: number; overlap: number }

export type PrintRun = {
  arm: string
  pages: number
  tiled: number
  bins: number
  pieces: number
  ms: number
  placements: Placement[]
  /** Every page the arm reports, packed pages first, so the preview draws exactly what it counts. */
  pageRows: Placement[][]
  /** The tiled pile on its own: one row per page of an oversized piece. Identical in every per-page
   *  arm (nesting cannot shrink a piece), which is why it is handed to them instead of re-derived. */
  tiledRows: Placement[][]
  audit?: Audit
  /** The geometry the placements offset, when the arm transformed it (sparrow's rotation bake).
   *  The previews fall back to the document's polygons when an arm leaves this unset. */
  polygons?: Piece2D[]
  /** Pieces a page seam cuts in two, i.e. pieces that need gluing (block arm only). */
  cut?: number
  /** Pieces that never fitted, when the arm has no audit to report them (block arm only). */
  missing?: number
  /** Block width in pages (block arm only), so the preview can draw the block's real shape. */
  columns?: number
  /** Assembled block size in cm (block arm only): what the user actually has to tape together. */
  sheet?: { width: number; height: number }
  /** What this arm's levers cost it (the SVGnest arms: NFPs, and what a pool saved on them). */
  note?: string
}

/** The Size workspace's input: every instance of one fabric, as `createYardLayout` builds them. */
export function sizePieces(instances: PrintPiece[]): { pieces: PrintPiece[]; polygons: Piece2D[]; skipped: string[] } {
  const { polygons, skipped } = toPiece2D(instances)
  return { pieces: instances, polygons, skipped }
}

/** Closes a size arm: audit against the yard sheet it claims to fill. */
export function sizeRun(arm: string, yards: number, placements: Placement[], unplaced: string[], ms: number, pieces: Piece2D[], note?: string): SizeRun {
  return {
    arm,
    yards,
    placements,
    unplaced,
    ms,
    audit: auditLayout({ pieces, placements, gap: SIZE_GAP_CM, width: BOLT_CM, height: yards * YARD_CM }),
    note,
  }
}

/** Shipped packer, straight from the app. */
export function originalSize(project: ProductionDocument, fabricId: string, pieces: Piece2D[], started = performance.now()): SizeRun {
  const sheet = fitYardLayout(project, fabricId, BOLT_CM, 1)
  const placements = sheet.placements.map(({ piece, x, y }) => ({ key: pieceKey(piece), x, y, bin: 0 }))
  return sizeRun('original', sheet.yards, placements, sheet.unplaced.map(pieceKey), performance.now() - started, pieces)
}

export function contourSize(pieces: Piece2D[], started = performance.now()): SizeRun {
  const result = nestContours({ pieces: toNestPieces(pieces), bin: { width: BOLT_CM, height: 'auto' }, gap: SIZE_GAP_CM, margin: SIZE_MARGIN_CM })
  const yards = Math.max(1, Math.ceil((result.usedHeight || 0) / YARD_CM))
  return sizeRun('contour', yards, result.placements, result.unplaced, performance.now() - started, pieces)
}

/** Area floor for a fixed-height search: no sheet below this can hold the pieces. */
export function sizeYardFloor(pieces: Piece2D[]): number {
  const usable = BOLT_CM - SIZE_MARGIN_CM * 2
  return Math.max(1, Math.ceil(totalArea(pieces) / (usable * YARD_CM)))
}

export function printContext(project: ProductionDocument, paper: PaperSize): PrintContext {
  const settings = resolvedPrintSettings(project.productionProfile)
  const [width, height] = paperDimensions(paper, settings)
  const margin = settings.marginMm / 10
  return { width, height, margin, usableWidth: width - margin * 2, usableHeight: height - margin * 2, overlap: settings.tileOverlapMm / 10 }
}

export function originalPrint(project: ProductionDocument, paper: PaperSize, started = performance.now()): PrintRun {
  const layout = createPrintLayout(project, paper)
  // Pages in print order: packed sheets first, then the slices of each oversized piece. The tiled
  // pile is split out because every per-page arm inherits it (`printRun`).
  const rows = layout.pages.map((page, bin) => ({ tiled: !!page.tile, rows: page.placements.map(({ piece, x, y }) => ({ key: pieceKey(piece), x, y, bin })) }))
  const packed = rows.filter((row) => !row.tiled).map((row) => row.rows)
  const tiledRows = rows.filter((row) => row.tiled).map((row) => row.rows)
  return {
    arm: 'original',
    pages: layout.pages.length,
    tiled: tiledRows.length,
    bins: packed.length,
    pieces: layout.pieces.length,
    ms: performance.now() - started,
    placements: [],
    pageRows: [...packed, ...tiledRows],
    tiledRows,
  }
}

export function contourPrint(pieces: PrintPiece[], context: PrintContext, tiledRows: Placement[][], started = performance.now()): PrintRun {
  const { fitting, oversized } = splitForPages(pieces, context)
  const { polygons, skipped } = toPiece2D(fitting)
  const result = nestContours({ pieces: toNestPieces(polygons), bin: { width: context.usableWidth, height: context.usableHeight }, gap: PRINT_GAP_CM })
  const placements = result.placements.map((placement) => ({ ...placement, x: placement.x + context.margin, y: placement.y + context.margin }))
  return printRun('contour', placements, [...result.unplaced, ...skipped], oversized, tiledRows, polygons, result.binCount, context, started)
}

/**
 * Clamped block width in pages: wide enough for the widest piece, or the nester drops it and the
 * page count reads as a win. One guard for every block arm (`stackPrint`, SVGnest's, sparrow's) —
 * the comparison's fairness control (`sparrow-vs-svgnest-comparison-plan.md` §7.3) demands the
 * engines share the width.
 */
export function blockColumnsFor(polygons: Piece2D[], context: PrintContext, columns = STACK_COLUMNS): number {
  const stepX = context.usableWidth - context.overlap
  const widest = polygons.reduce((wide, polygon) => Math.max(wide, Math.max(...polygon.points.map(([x]) => x)) - Math.min(...polygon.points.map(([x]) => x))), 0)
  // ponytail: clamp instead of searching. 10 columns is plenty for every document measured.
  return Math.max(columns, Math.ceil((widest - context.overlap) / stepX), 1)
}

/**
 * The block ("page stack") arm: nest the *whole* workbook into a sheet `columns` pages wide that
 * grows as tall as it needs, then slice the sheet into pages with the tile overlap — the same
 * mechanism the app already uses for oversized pieces, applied to every piece.
 *
 * Nothing is oversized here, so there are no tiling pages to pay for; a piece bigger than a page
 * is simply cut, which is what tiling does too, but packed against its neighbours instead of
 * alone. The cost is that a piece can straddle a seam, in which case it prints twice and must be
 * glued; `cut` counts those pieces so the caller can say so before printing.
 */
export function stackPrint(pieces: PrintPiece[], context: PrintContext, columns = STACK_COLUMNS, started = performance.now()): PrintRun {
  const { polygons, skipped } = toPiece2D(pieces)
  const blockColumns = blockColumnsFor(polygons, context, columns)
  const result = nestContours({ pieces: toNestPieces(polygons), bin: { width: blockColumns * context.usableWidth, height: 'auto' }, gap: PRINT_GAP_CM })
  const sliced = sliceBlock(result.placements, polygons, { ...context, columns: blockColumns, usedHeight: result.usedHeight })
  return {
    arm: `stack-${blockColumns}`,
    pages: sliced.cells,
    tiled: 0,
    tiledRows: [],
    bins: sliced.cells,
    // Pieces, not page slices: a piece cut by a seam is still one piece.
    pieces: pieces.length,
    ms: performance.now() - started,
    placements: sliced.placements,
    pageRows: groupByBin(sliced.placements),
    cut: sliced.cut,
    missing: result.unplaced.length + skipped.length,
    columns: blockColumns,
    sheet: { width: blockColumns * context.usableWidth, height: result.usedHeight },
    // No audit: a sliced piece deliberately hangs outside its page rect (that is the cut), so
    // `outside` would fire on every seam. Geometry already comes from the audited nester.
  }
}



/**
 * Maps sheet coordinates to page-local ones, one placement per cell a piece touches. Pure, so a
 * test can pin the seam behaviour without a document.
 */
export function sliceBlock(placements: { key: string; x: number; y: number }[], polygons: Piece2D[], sheet: { columns: number; usableWidth: number; usableHeight: number; margin: number; overlap: number; usedHeight: number }): { placements: Placement[]; cells: number; cut: number } {
  const stepX = sheet.usableWidth - sheet.overlap
  const stepY = sheet.usableHeight - sheet.overlap
  const rows = Math.max(1, Math.ceil(((sheet.usedHeight || 0) - sheet.overlap) / stepY))
  const boxes = new Map(polygons.map((polygon) => {
    const xs = polygon.points.map(([x]) => x), ys = polygon.points.map(([, y]) => y)
    return [polygon.key, { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }]
  }))
  const pagePlacements: Placement[] = []
  const cells = new Set<number>()
  let cut = 0
  for (const placement of placements) {
    const box = boxes.get(placement.key)
    if (!box) continue
    const left = placement.x + box.minX, right = placement.x + box.maxX
    const top = placement.y + box.minY, bottom = placement.y + box.maxY
    if (straddles(left, right, top, bottom, sheet, rows)) cut++
    for (let column = 0; column < sheet.columns; column++) for (let row = 0; row < rows; row++) {
      const x0 = column * sheet.usableWidth, y0 = row * stepY
      if (right <= x0 || left >= x0 + sheet.usableWidth || bottom <= y0 || top >= y0 + stepY) continue
      const bin = row * sheet.columns + column
      cells.add(bin)
      pagePlacements.push({ key: placement.key, bin, x: placement.x + sheet.margin - column * stepX, y: placement.y + sheet.margin - row * stepY })
    }
  }
  return { placements: pagePlacements, cells: cells.size, cut }
}

/** Crosses a seam by more than the overlap, so the two slices would not meet. */
function straddles(left: number, right: number, top: number, bottom: number, sheet: { columns: number; usableWidth: number; usableHeight: number; overlap: number }, rows: number): boolean {
  for (let column = 1; column < sheet.columns; column++) {
    const x = column * sheet.usableWidth
    if (left < x - sheet.overlap / 2 && right > x + sheet.overlap / 2) return true
  }
  for (let row = 1; row < rows; row++) {
    const y = row * (sheet.usableHeight - sheet.overlap)
    if (top < y + sheet.overlap / 2 && bottom > y + sheet.overlap / 2) return true
  }
  return false
}

/** Splits the workspace's piece list the way createPrintLayout does: page-sized vs tiled. */
export function splitForPages(pieces: PrintPiece[], context: PrintContext) {
  const fits = (piece: PrintPiece) => piece.width <= context.usableWidth && piece.height <= context.usableHeight
  return { fitting: pieces.filter(fits), oversized: pieces.filter((piece) => !fits(piece)) }
}

/**
 * Closes a print arm. Oversized pieces are never handed to the nester, so their pages have to come
 * in from the shipped layout (`originalPrint.tiledRows`) — the arm cannot invent them, and a page
 * the arm counts but cannot draw is a page the preview silently drops. `oversized` is the input
 * count only; the pile is the pages.
 */
export function printRun(arm: string, placements: Placement[], unplaced: string[], oversized: PrintPiece[], tiledRows: Placement[][], polygons: Piece2D[], bins: number, context: PrintContext, started: number, note?: string): PrintRun {
  return {
    arm,
    pages: bins + tiledRows.length,
    tiled: tiledRows.length,
    bins,
    pieces: placements.length + unplaced.length + oversized.length,
    ms: performance.now() - started,
    placements,
    pageRows: [...groupByBin(placements), ...tiledRows],
    tiledRows,
    note,
    audit: auditLayout({ pieces: polygons, placements, gap: PRINT_GAP_CM, width: context.width, height: context.height }),
  }
}

/** Page-ordered placement rows for the preview; bins are the arm's own page indices. */
export function groupByBin(placements: Placement[]): Placement[][] {
  const bins = new Map<number, Placement[]>()
  for (const placement of placements) bins.set(placement.bin, [...(bins.get(placement.bin) ?? []), placement])
  return [...bins.keys()].sort((left, right) => left - right).map((bin) => bins.get(bin)!)
}
