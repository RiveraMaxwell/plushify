/**
 * Page-stack probe: what does Print cost because a page is a fixed bin, and what would nesting
 * into a *block* of pages (one tall `height: 'auto'` sheet, then sliced) recover?
 *
 *   app/node_modules/.bin/vite-node nesting/lab/stack-probe.ts
 *
 * Read-only. Two block modes are measured against the same pieces `compare.ts` uses:
 *   - `fitting` — only pieces that fit a page; oversized pieces keep their tiling pages
 *   - `WHOLE`   — every piece, so tiling disappears and the stack cuts them like anything else
 *
 * Findings and the resulting proposal: `app/docs/print-page-stack-plan.md`.
 */
import { readFileSync } from 'node:fs'
import { parseProjectData } from '../../app/src/persistence/riverifyArchive'
import { nestContours } from '../../app/src/features/print/contourNest'
import { resolvedPrintSettings } from '../../app/src/features/print/printLayout'
import { templatePieces, toNestPieces, toPiece2D, areaOf } from './pieces'
import { printContext, splitForPages, PRINT_GAP_CM, STACK_COLUMNS, stackPrint } from './workspace-print'

const bboxOf = (points: [number, number][]) => points.reduce((box, [x, y]) => ({ minX: Math.min(box.minX, x), maxX: Math.max(box.maxX, x), minY: Math.min(box.minY, y), maxY: Math.max(box.maxY, y) }), { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity })

for (const name of ['agumon', 'umbreon', 'miltank']) {
  const { project } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
  const overlap = resolvedPrintSettings(project.productionProfile).tileOverlapMm / 10
  const a3 = printContext(project, 'A3')
  // A2 is not in PAPER_SIZES yet (only A4/A3/Letter/Legal), so it is hypothetical.
  const a2 = { ...a3, width: 42, height: 59.4, usableWidth: 42 - 1.6, usableHeight: 59.4 - 1.6 }
  const contexts = [
    ['A4', printContext(project, 'A4')],
    ['A3', a3],
    ['Letter', printContext(project, 'Letter')],
    ['Legal', printContext(project, 'Legal')],
    ['A2*', a2],
  ] as const

  for (const [label, context] of contexts) {
    const { fitting, oversized } = splitForPages(templatePieces(project), context)
    const { polygons } = toPiece2D(fitting)
    const area = polygons.reduce((sum, polygon) => sum + areaOf(polygon.points), 0)
    const cell = context.usableWidth * context.usableHeight
    const stepY = context.usableHeight - overlap
    // Mirrors printLayout's tiled branch (a step of usable page minus tile overlap): oversized
    // pieces are sliced into those pages, and every per-page arm inherits them as `tiledRows`.
    const stepX = context.usableWidth - overlap
    const tiled = oversized.reduce((sum, piece) => sum + Math.max(1, Math.ceil((piece.width - overlap) / stepX)) * Math.max(1, Math.ceil((piece.height - overlap) / stepY)), 0)
    const pageBin = nestContours({ pieces: toNestPieces(polygons), bin: { width: context.usableWidth, height: context.usableHeight }, gap: PRINT_GAP_CM })
    const dropped = pageBin.unplaced.length ? `, ${pageBin.unplaced.length} unplaced` : ''
    console.log(`${name.padEnd(8)} ${label.padEnd(6)} usable ${context.usableWidth.toFixed(1)}×${context.usableHeight.toFixed(1)}  pieces ${String(polygons.length).padStart(2)} fit (${oversized.length} oversized → ${tiled} tiled pg)  area ${area.toFixed(0)} cm²  floor ${(area / cell).toFixed(1)} cells`)
    console.log(`         per-page bins: ${pageBin.binCount} pages, fill ${((area / (pageBin.binCount * cell)) * 100).toFixed(1)}%${dropped}  → total ${pageBin.binCount + tiled} pages`)

    for (const columns of [1, 2, 3]) {
      const binWidth = columns * context.usableWidth
      const result = nestContours({ pieces: toNestPieces(polygons), bin: { width: binWidth, height: 'auto' }, gap: PRINT_GAP_CM })
      if (result.unplaced.length) { console.log(`         block ${columns}c: ${result.unplaced.length} unplaced`); continue }
      const rows = Math.max(1, Math.ceil((result.usedHeight - overlap) / stepY))
      const touched = new Set<string>()
      let cut = 0
      for (const placement of result.placements) {
        const polygon = polygons.find((candidate) => candidate.key === placement.key)!
        const box = bboxOf(polygon.points)
        const left = placement.x + box.minX, right = placement.x + box.maxX
        const top = placement.y + box.minY, bottom = placement.y + box.maxY
        for (let column = 0; column < columns; column++) for (let row = 0; row < rows; row++) {
          const x0 = column * context.usableWidth, y0 = row * stepY
          if (right > x0 && left < x0 + context.usableWidth && bottom > y0 && top < y0 + stepY) touched.add(`${column}:${row}`)
        }
        let straddles = false
        for (let column = 1; column < columns; column++) { const x = column * context.usableWidth; if (left < x - overlap / 2 && right > x + overlap / 2) straddles = true }
        for (let row = 1; row < rows; row++) { const y = row * stepY; if (top < y + overlap / 2 && bottom > y + overlap / 2) straddles = true }
        if (straddles) cut++
      }
      console.log(`         block ${columns}c (${binWidth.toFixed(1)} cm): ${result.usedHeight.toFixed(1)} cm tall, ${rows} rows, ${touched.size} cells of ${columns * rows}, fill ${((area / (columns * rows * cell)) * 100).toFixed(1)}%, pieces cut ${cut}/${polygons.length}`)
    }

    // ---- The whole document in one block: no piece is "oversized", so no tiling pages at all.
    // Uses the arm itself (`stackPrint`), so the probe cannot drift from what compare.ts measures.
    const everyPiece = toPiece2D(templatePieces(project)).polygons
    const widest = Math.max(...everyPiece.map((polygon) => { const box = bboxOf(polygon.points); return box.maxX - box.minX }))
    const minColumns = Math.max(1, Math.ceil((widest - overlap) / stepX))
    const allArea = everyPiece.reduce((sum, polygon) => sum + areaOf(polygon.points), 0)
    for (const columns of [minColumns, STACK_COLUMNS]) {
      const run = stackPrint(templatePieces(project), context, columns)
      console.log(`         WHOLE block ${run.arm.replace('stack-', '')}c: ${run.pages} pages, ${(run.pages / (run.columns ?? columns)).toFixed(1)} rows, block ${run.sheet!.width.toFixed(0)} × ${run.sheet!.height.toFixed(0)} cm, fill ${((allArea / (run.pages * cell)) * 100).toFixed(1)}%, pieces cut ${run.cut}/${run.pieces}, unplaced ${run.missing}  → ${run.pages} pages total`)
    }
  }
}

