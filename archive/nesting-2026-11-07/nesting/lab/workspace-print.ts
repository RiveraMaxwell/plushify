/**
 * The Print workspace, cloned — Node-side wrapper only.
 *
 * `printContext` / `originalPrint` / `contourPrint` / `stackPrint` come from
 * `app/src/features/lab/arms.ts` (the canonical copy the Lab workspace runs). What stays here is
 * the SVGnest arm, which needs the `vm` sandbox in `svgnest.ts`.
 *
 * Same contract as `workspace-size.ts`: the *policy* is cloned (paper size, margin, piece gap,
 * "one bin = one page"), not the React UI. The original arm is the app's own `createPrintLayout`,
 * so page counting cannot drift from shipped behaviour.
 *
 * The `contour` and `svgnest` arms only swap the packing of pieces that fit a page; the tiling of
 * oversized pieces is identical in both, because nesting cannot shrink a piece — so the tiled rows
 * they draw are the ones `originalPrint` produced (`PrintRun.tiledRows`), not a second copy of the
 * tiling rule. The `stack` arm changes the shape of the problem instead: nothing is oversized, the
 * whole workbook is nested into one sheet of pages and sliced, so tiling disappears with it.
 */
import type { PrintPiece } from '../../app/src/features/print/printLayout'
import { nestWithSvgNest } from './svgnest'
import { toPiece2D } from './pieces'
import { PRINT_GAP_CM, printRun, splitForPages, type PrintContext, type PrintRun } from '../../app/src/features/lab/arms'
import type { Placement } from '../../app/src/features/lab/types'

export {
  PRINT_GAP_CM, STACK_COLUMNS, contourPrint, groupByBin, originalPrint, printContext, sliceBlock, splitForPages, stackPrint,
  type PrintContext, type PrintRun,
} from '../../app/src/features/lab/arms'

export function svgnestPrint(pieces: PrintPiece[], context: PrintContext, tiledRows: Placement[][], started = performance.now()): PrintRun {
  const { fitting, oversized } = splitForPages(pieces, context)
  const { polygons, skipped } = toPiece2D(fitting)
  const result = nestWithSvgNest(polygons, { binWidth: context.usableWidth, binHeight: context.usableHeight, gap: PRINT_GAP_CM })
  const placements = result.placements.map((placement) => ({ ...placement, x: placement.x + context.margin, y: placement.y + context.margin }))
  return printRun('svgnest', placements, [...result.unplaced, ...skipped], oversized, tiledRows, polygons, result.binCount, context, started)
}
