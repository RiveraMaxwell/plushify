/**
 * The Size workspace, cloned — Node-side wrapper only.
 *
 * `originalSize` / `contourSize` / `sizeRun` are re-exported from `app/src/features/lab/arms.ts`,
 * which is the canonical copy the Lab workspace runs. What stays here is the SVGnest arm: it needs
 * the `vm` sandbox in `svgnest.ts`, which has no browser equivalent (the app uses a Web Worker).
 *
 * What "clone" means: the *policy* the workspace applies to a nester — bolt width, gap, margin,
 * "fewest whole yards that fit" — and the number it shows the user. The React widgets are not
 * copied; `CuttingPreview` / `SizeEditor` are untouched. The original arm calls the app's own
 * `fitYardLayout`, so this file cannot drift from the shipped packer.
 */
import { YARD_CM } from '../../app/src/features/size/sizeMath'
import { BOLT_CM, totalArea } from './pieces'
import { nestWithSvgNest, type Piece2D, type Point, type SvgNestResult } from './svgnest'
import { SIZE_GAP_CM, SIZE_MARGIN_CM, sizeRun, type SizeRun } from '../../app/src/features/lab/arms'

export { SIZE_GAP_CM, SIZE_MARGIN_CM, contourSize, originalSize, type SizeRun } from '../../app/src/features/lab/arms'

/**
 * SVGnest needs a fixed bin, so the yard count is searched upward from the area floor. The
 * NFP cache is shared across heights: part-to-part NFPs do not depend on the bin, only the
 * bin NFPs do. If nothing fits within the ladder, the arm keeps bin 0 and reports the rest
 * as unplaced rather than pretending two bins are one sheet.
 */
export function svgnestSize(pieces: Piece2D[], options: { orderings?: ('area' | 'height' | 'longest' | 'width')[]; started?: number } = {}): SizeRun {
  const started = options.started ?? performance.now()
  const usable = BOLT_CM - SIZE_MARGIN_CM * 2
  const floor = Math.max(1, Math.ceil(totalArea(pieces) / (usable * YARD_CM)))
  const cache: Record<string, Point[][]> = {}
  let yards = floor
  let run: SvgNestResult | null = null
  for (let attempt = floor; attempt <= floor + 8; attempt++) {
    yards = attempt
    if (process.env.LAB_PROGRESS) console.error(`  size height ${attempt} yd`)
    run = nestWithSvgNest(pieces, { binWidth: usable, binHeight: attempt * YARD_CM - SIZE_MARGIN_CM * 2, gap: SIZE_GAP_CM, gravity: 'length', orderings: options.orderings, cache })
    if (!run.unplaced.length && run.binCount === 1) break
  }
  if (!run) throw new Error('SVGnest produced no result')
  const placements = run.placements
    .filter((placement) => placement.bin === 0)
    .map((placement) => ({ ...placement, x: placement.x + SIZE_MARGIN_CM, y: placement.y + SIZE_MARGIN_CM }))
  const unplaced = [...run.unplaced, ...run.placements.filter((placement) => placement.bin > 0).map((placement) => placement.key)]
  return sizeRun('svgnest', yards, placements, unplaced, performance.now() - started, pieces)
}
