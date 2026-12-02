/** Orchestration for the Lab workspace: fast arms first, SVGnest after, so the page fills in. */
import { YARD_CM } from '../size/sizeMath'
import type { StudioDocument } from '../../types/project'
import type { PaperSize, PrintPiece, ProductionDocument } from '../print/printLayout'
import { BOLT_CM, fabricInstances, templatePieces, toPiece2D, totalArea } from './pieces'
import {
  PRINT_GAP_CM, SIZE_GAP_CM, SIZE_MARGIN_CM, STACK_COLUMNS, blockColumnsFor, contourPrint, contourSize, groupByBin,
  originalPrint, originalSize, printContext, sizeRun, sizeYardFloor, sliceBlock,
  type PrintContext, type PrintRun, type SizeRun,
} from './arms'
import { nestSvgNestPooled } from './svgnestClient'
import { runSparrow, type SparrowOptions, type SparrowSolution } from '../print/sparrowClient'
import { readSparrowCache, sparrowCacheKey, writeSparrowCache } from '../print/sparrow/persist'
import { fromSparrowSolution, toSparrowInstance } from '../print/sparrow/instance'
// Sparrow's mapping moved to the app (`print/sparrow/instance.ts`) when sparrow was promoted out of
// Sparrow's mapping moved to the app (`print/sparrow/instance.ts`) when sparrow was promoted out of
// the lab. Re-exported so existing `runLab` importers (the `_scratch` probes, `lab.test.tsx`) are
// unchanged; new code should import from `print/sparrow/instance` directly.
export { toSparrowInstance, fromSparrowSolution, SPARROW_ORIENTATIONS } from '../print/sparrow/instance'
import { loopDeviation, simplifyLoop, type NestOptions, type OrderingName } from './svgnest/engine'
import type { PoolReport } from './svgnest/pool'
import type { Piece2D, Placement, Point, SvgNestResult } from './types'

/**
 * The SVGnest levers from `app/docs/svgnest-speed-report.md` §2, all off in `BASELINE_TUNING` — a run
 * without `tuning` measures exactly what `/lab` measured before the levers existed. `/lab2` turns
 * them on and folds them into one report. The implementation itself (L3's pool, L4's kept pairs) is
 * not a lever: `nestSvgNestPooled` always runs, so there is one arm and no flag to switch it.
 */
export type SvgNestTuning = {
  /** cm; simplify the loops the packer sees (L1). The audit keeps judging the exact cut loops. */
  simplify: number
  /** Reuse an NFP between identical shapes (L2). */
  dedupeShapes: boolean
  /** Orderings tried per pass (L5); `['area']` is the single pass the baseline runs. */
  orderings: OrderingName[]
  /** Try one yard less, both gravities, before accepting the height that won (L5). */
  polishYards: boolean
  /** Keep the pair NFPs in IndexedDB, so a re-run pays placement only (L4, §3.4). */
  persist: boolean
}

export const BASELINE_TUNING: SvgNestTuning = { simplify: 0, dedupeShapes: false, orderings: ['area'], polishYards: false, persist: false }

/** The arm's name in the tables. */
export const SVG_NEST_ARM = 'svgnest-pool'

/** The sparrow arm's name in the tables — one name for both scales, like `contour`. */
export const SPARROW_ARM = 'sparrow'
/** Fixed so a re-run is comparable; the comparison protocol sweeps seeds through the client itself. */
const SPARROW_SEED = '42'
/** The A/B's fast tier (`sparrow-vs-svgnest-comparison-plan.md`): one explicit budget per arm. */
const SPARROW_SECONDS = 30

/** `tuning.persist` is the only L3/L4 choice left: the pool always runs, keeping the pairs is opt-in. */
/** Which halves of the comparison to run. At least one is always on — there is no "none". */
export type LabScope = 'both' | 'size' | 'print'

export type LabSettings = { fabricId: string; paper: PaperSize; columns: number; svgNest: boolean; sparrow?: boolean; scope?: LabScope; tuning?: SvgNestTuning }
export type LabRun = {
  /** The fabric the yard arms actually packed, after `resolveFabric` — the setting may name another. */
  fabricId: string
  /** Every fabric in this document, so the UI can offer them and name the one it used. */
  fabrics: { id: string; name: string }[]
  polygons: Piece2D[]
  templates: PrintPiece[]
  skipped: string[]
  context: PrintContext
  size: SizeRun[]
  print: PrintRun[]
}
export type LabUpdate = (run: LabRun) => void
export type LabProgress = (text: string) => void

/** Let React paint the busy state before a synchronous arm blocks the thread for a second. */
const yieldToBrowser = () => new Promise((resolve) => setTimeout(resolve, 0))

/**
 * The lab only needs these five fields, and only when the project has actually been cut and planned.
 * `/lab` points at any saved project, so an uncut one has to be refused instead of crashing.
 */
export function toProductionDocument(document: StudioDocument): ProductionDocument | null {
  const { name, sourceMesh, pieceSet, materialPlan, productionProfile } = document
  if (!sourceMesh || !pieceSet?.pieces.length || !materialPlan?.fabrics.length || !productionProfile) return null
  return { name, sourceMesh, pieceSet, materialPlan, productionProfile }
}

/**
 * A yard sheet is one bolt of one fabric, and a document can hold several (the `primarina` fixture
 * packs its Main fabric, Fabric 2 and Fabric 3 as three separate sheets). A batch runs the same
 * fabric id against every document, so a document that does not have that fabric packs its own
 * first one instead of an empty sheet.
 */
function resolveFabric(project: ProductionDocument, fabricId: string): string {
  const fabrics = project.materialPlan.fabrics
  return fabrics.find((fabric) => fabric.id === fabricId)?.id ?? fabrics[0]?.id ?? ''
}

export async function runLab(project: ProductionDocument, settings: LabSettings, update: LabUpdate, progress: LabProgress): Promise<LabRun> {
  const scope = settings.scope ?? 'both'
  const fabricId = resolveFabric(project, settings.fabricId)
  const instances = fabricInstances(project, fabricId)
  const { polygons, skipped } = toPiece2D(instances)
  const templates = templatePieces(project)
  const context = printContext(project, settings.paper)
  const run: LabRun = { fabricId, fabrics: project.materialPlan.fabrics.map(({ id, name }) => ({ id, name })), polygons, templates, skipped, context, size: [], print: [] }

  if (scope !== 'print') {
    progress('Packing the shipped and contour arms…')
    await yieldToBrowser()
    run.size = [originalSize(project, fabricId, polygons), contourSize(polygons)]
    update({ ...run })
  }
  // The oversized pieces are tiled the same way in every per-page arm, so the shipped arm's own
  // pages are the pile the contour and SVGnest arms hand to `printRun`.
  let tiledRows: Placement[][] = []
  if (scope !== 'size') {
    const shipped = originalPrint(project, settings.paper)
    tiledRows = shipped.tiledRows
    run.print = [shipped, contourPrint(templates, context, tiledRows)]
    update({ ...run })
  }
  if (settings.svgNest) {
    const tuning = settings.tuning ?? BASELINE_TUNING
    if (scope !== 'print') {
      progress(`${SVG_NEST_ARM}: searching the yard sheet…`)
      run.size = [...run.size, await runSvgNestSize(polygons, progress, tuning)]
      update({ ...run })
    }
    if (scope !== 'size') {
      progress(`${SVG_NEST_ARM}: packing the page block…`)
      run.print = [...run.print, await runSvgNestStackPrint(templates, context, progress, tuning, settings.columns)]
      update({ ...run })
    }
  }
  if (settings.sparrow) {
    // S7 (`sparrow-speed-plan.md` §3): the two solves are independent — different strip height,
    // different clearance, no shared state — so they run at once and the run joins once. Each still
    // updates as it lands, so the first sparrow row appears at ~1× budget exactly as before; what
    // changes is that the second row arrives at ~1× instead of ~2×.
    const jobs: Promise<void>[] = []
    if (scope !== 'print') {
      jobs.push(runSparrowSize(polygons, progress, SPARROW_BUDGET).then((arm) => {
        run.size = [...run.size, arm]
        update({ ...run })
      }))
    }
    if (scope !== 'size') {
      jobs.push(runSparrowPrint(templates, context, progress, settings.columns, SPARROW_BUDGET).then((arm) => {
        run.print = [...run.print, arm]
        update({ ...run })
      }))
    }
    await Promise.all(jobs)
  }
  return run
}

/** `Piece2D.points` are tuples; the engine's geometry helpers take `{x, y}`. */
const toPoints = (points: [number, number][]): Point[] => points.map(([x, y]) => ({ x, y }))

/** L1: the packer sees simplified loops; everything else keeps the cut loops. */
const simplifyPieces = (pieces: Piece2D[], tolerance: number): Piece2D[] =>
  tolerance ? pieces.map((piece) => ({ ...piece, points: simplifyLoop(toPoints(piece.points), tolerance).map(({ x, y }) => [x, y] as [number, number]) })) : pieces

/** What a run's levers were and what they cost in cut-line error — the review's quality number. */
function describe(tuning: SvgNestTuning, gravity: string, result: SvgNestResult, exact: Piece2D[], nested: Piece2D[], tally?: PoolTally): string {
  const deviation = tuning.simplify
    ? Math.max(...exact.map((piece, index) => loopDeviation(toPoints(piece.points), toPoints(nested[index].points))))
    : 0
  const loops = tuning.simplify ? `loops @${tuning.simplify} cm, worst cut-line error ${deviation.toFixed(3)} cm` : 'exact loops'
  const order = tuning.orderings.length > 1 ? `${tuning.orderings.length} orders` : `order ${result.ordering}`
  return `${loops}; ${order} × ${gravity}; ${result.nfpCount} NFPs${tally ? `; ${describePool(tally)}` : ''}`
}

/** What the pool and the persistent cache did for one arm, summed over the yard ladder's attempts. */
type PoolTally = { attempts: number; workers: number; pairs: number; fromDisk: number; computed: number; failed: number }

const addPool = (tally: PoolTally, pool: PoolReport) => {
  tally.attempts++
  tally.workers = Math.max(tally.workers, pool.workers)
  tally.pairs += pool.pairs
  tally.fromDisk += pool.fromDisk
  tally.computed += pool.computed
  tally.failed += pool.failed
}

/**
 * §3.3/§3.4 in one line: attempts and workers, then the pairs the pool paid for versus the ones the
 * session or IndexedDB already had. `pairs` counts slots, so it grows with the ladder; what matters
 * is that the computed side stops growing — that is L4 working.
 */
const describePool = (tally: PoolTally): string =>
  `pool ${tally.workers}w × ${tally.attempts} attempt${tally.attempts === 1 ? '' : 's'}: ${tally.computed} computed + ${tally.fromDisk} cached of ${tally.pairs} pair slots${tally.failed ? `, ${tally.failed} worker(s) failed` : ''}`

/**
 * SVGnest needs a fixed bin, so the yard count is searched upward from the area floor. The NFP
 * cache is shared across heights: part-to-part NFPs do not depend on the bin, only the bin NFPs do.
 * `gravity: 'length'` because the bolt's 148 cm of usable width is fixed and the yards are what is
 * paid for — upstream's default squeezes the width instead and leaves the right of the bolt empty.
 *
 * With tuning, the climb runs one pass per ordering (the engine keeps the best of the orderings it
 * is given, and "does it fit" is a per-ordering property, not a fitness one), then re-searches one
 * yard shorter with both gravities: a yard saved is the only thing the user pays for.
 */
export async function runSvgNestSize(polygons: Piece2D[], progress: LabProgress, tuning: SvgNestTuning = BASELINE_TUNING): Promise<SizeRun> {
  const started = performance.now()
  const usable = BOLT_CM - SIZE_MARGIN_CM * 2
  const floor = sizeYardFloor(polygons)
  const nested = simplifyPieces(polygons, tuning.simplify)
  // The tolerance belongs in the key: the shared cache holds one geometry's NFPs, not two.
  const cacheKey = `size:${tuning.simplify}:${nested.map((piece) => piece.key).join('|')}`
  const fits = (result: SvgNestResult | null): result is SvgNestResult => !!result && !result.unplaced.length && result.binCount === 1
  // L3/L4: every pass goes through the pool, seeded with what its workers computed and what L4 kept.
  const tally: PoolTally = { attempts: 0, workers: 0, pairs: 0, fromDisk: 0, computed: 0, failed: 0 }
  const nest = async (options: NestOptions): Promise<SvgNestResult> => {
    const { result, pool } = await nestSvgNestPooled(nested, { ...options, persist: tuning.persist })
    addPool(tally, pool)
    return result
  }
  const search = async (yards: number, gravities: ('length' | 'width')[]) => {
    let best: SvgNestResult | null = null
    for (const gravity of gravities) for (const ordering of tuning.orderings) {
      progress(`${SVG_NEST_ARM}: ${yards} yd sheet, ${ordering} × ${gravity}…`)
      const result = await nest({ binWidth: usable, binHeight: yards * YARD_CM - SIZE_MARGIN_CM * 2, gap: SIZE_GAP_CM, gravity, orderings: [ordering], dedupeShapes: tuning.dedupeShapes, cacheKey })
      if (!best || result.fitness < best.fitness) best = result
      if (fits(result)) return { result, gravity }
    }
    return { result: best, gravity: gravities[0] }
  }
  let yards = floor
  let hit = await search(yards, ['length'])
  while (!fits(hit.result) && yards < floor + 8) { yards++; hit = await search(yards, ['length']) }
  // L5 polish: a height that fits is not the shortest sheet the packer can fill.
  if (tuning.polishYards && fits(hit.result) && yards > 1) {
    const shorter = await search(yards - 1, ['length', 'width'])
    if (fits(shorter.result)) { yards -= 1; hit = shorter }
  }
  const result = hit.result
  if (!result) throw new Error('SVGnest produced nothing.')
  const placements = result.placements
    .filter((placement) => placement.bin === 0)
    .map((placement) => ({ ...placement, x: placement.x + SIZE_MARGIN_CM, y: placement.y + SIZE_MARGIN_CM }))
  const unplaced = [...result.unplaced, ...result.placements.filter((placement) => placement.bin > 0).map((placement) => placement.key)]
  return sizeRun(SVG_NEST_ARM, yards, placements, unplaced, performance.now() - started, polygons, describe(tuning, hit.gravity, result, polygons, nested, tally))
}

/**
 * SVGnest into the page block: the *whole* workbook on one sheet `columns` pages wide, then sliced
 * into pages — measured in `app/docs/svgnest-stack-print-report.md` at 645 → 576 pages against
 * contour's stack-10 on the seven fixtures, at the cost of a cold NFP pass the pool and L4 amortise.
 *
 * Nothing is tiled here (a piece bigger than a page is cut, like everything else), so the arm
 * reports no tiled pile and no audit: a sliced piece deliberately hangs outside its page rect.
 *
 * SVGnest needs a fixed bin, so §6/§7's `height: 'auto'` — "the block size is an output;
 * `columns` is the only knob" — becomes a search: start at the area floor with no slack and add one
 * row at a time until the block is one bin. The estimate strategy this replaced (floor + 2 rows,
 * doubling on spill) ran beside it as an A/B and tied exactly on all seven fixtures — same pages,
 * same block (agumon 194 × 124 cm, dragonite 194 × 460, grovyle 194 × 135, latias 194 × 361,
 * miltank 194 × 213, primarina 194 × 219, umbreon 194 × 98) — because SVGnest only packs tighter
 * when the bin is tighter, and the tightest bin that seats everything is the one the estimate
 * already landed on; past it a taller bin is *worse* (grovyle: 34 pages at the seating height, 36
 * one row later). The search won on time alone: 3–7 passes against the estimate's 1–2, but the
 * estimate's passes are the dearer ones — its doublings overshoot into bins well past the seating
 * height, and a taller bin is a more expensive bin (measured 730 s against 51 s over the seven
 * fixtures, ~14×). The overshoot costs no pages either way, because `sliceBlock` counts only the
 * rows the pieces actually reach. Record: `app/docs/svgnest-stack-print-report.md`; reproduce with
 * `_scratch/ladder.ts`.
 *
 * A bin that turns out too short does not make the packer drop pieces: it opens a *second* bin, and
 * every bin restarts at the origin — so a spilled piece lands on the block's first row, on top of
 * what is already there, while `unplaced` stays empty. The block is therefore one bin or it is not
 * a block: the spill is the signal to grow by, and anything still unseated at the end is reported as
 * missing rather than drawn. `sliceBlock` counts the rows the pieces actually reach, so a bin grown
 * past what was needed costs placement time and no pages.
 */
export async function runSvgNestStackPrint(pieces: PrintPiece[], context: PrintContext, progress: LabProgress, tuning: SvgNestTuning, columns = STACK_COLUMNS): Promise<PrintRun> {
  const started = performance.now()
  const { polygons, skipped } = toPiece2D(pieces)
  const nested = simplifyPieces(polygons, tuning.simplify)
  const blockColumns = blockColumnsFor(nested, context, columns)
  const sheetWidth = blockColumns * context.usableWidth
  const area = totalArea(nested)
  // Pairs are a function of the pieces, not of the block, so this arm is keyed for L4 too (§3.4).
  const cacheKey = `block:${tuning.simplify}:${nested.map((piece) => piece.key).join('|')}`
  const tally: PoolTally = { attempts: 0, workers: 0, pairs: 0, fromDisk: 0, computed: 0, failed: 0 }
  const nest = async (rows: number) => {
    const { result, pool } = await nestSvgNestPooled(nested, {
      binWidth: sheetWidth, binHeight: rows * context.usableHeight, gap: PRINT_GAP_CM,
      gravity: 'length', orderings: tuning.orderings, dedupeShapes: tuning.dedupeShapes, cacheKey, persist: tuning.persist,
    })
    addPool(tally, pool)
    return result
  }
  /** What the too-short bin pushed into a bin of its own: same coordinates, wrong sheet. */
  const spilled = (result: SvgNestResult): Placement[] => result.placements.filter((placement) => placement.bin > 0)
  /**
   * One bin and nothing dropped. A spill lands pieces on top of each other; `unplaced` makes them
   * vanish outright — and either reads as a page-count win, which is the same failure the
   * `blockColumns` clamp above guards across the block's width. Measured on grovyle and umbreon,
   * where a bin one row short of the seating height reports `spill 0, unplaced 2` and looks like a
   * 7-page saving: `_scratch/ladder.ts` walks the heights and prints `<< INCOMPLETE` on each.
   */
  const complete = (result: SvgNestResult): boolean => spilled(result).length === 0 && result.unplaced.length === 0
  const floor = Math.max(1, Math.ceil(area / (sheetWidth * context.usableHeight)))
  // §6's "the block size is an output": start at the floor with no slack and grow one row at a time.
  let rows = floor
  progress(`${SVG_NEST_ARM}: ${nested.length} pieces on a ${blockColumns}-page block…`)
  let result = await nest(rows)
  // One row at a time rather than a doubling guess: the height only shapes the search, and the rows
  // the pieces reach are what get counted. grovyle seats at floor + 2, so 24 rows of headroom is an
  // order of magnitude past anything measured.
  // ponytail: a fixed ceiling, not a search for the tallest piece; raise it if a document ever
  // reports missing with an empty `unplaced`.
  const attempts = 24
  for (let attempt = 0; attempt < attempts && !complete(result); attempt++) { rows++; result = await nest(rows) }
  const seated = result.placements.filter((placement) => placement.bin === 0)
  const spill = spilled(result)
  const usedHeight = blockUsedHeight(seated, nested)
  const sliced = sliceBlock(seated, nested, { ...context, columns: blockColumns, usedHeight })
  return {
    arm: `svgnest-stack-${blockColumns}`,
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
    missing: result.unplaced.length + spill.length + skipped.length,
    columns: blockColumns,
    sheet: { width: sheetWidth, height: usedHeight },
    note: `block ${sheetWidth.toFixed(0)} × ${usedHeight.toFixed(0)} cm (auto height); ${result.nfpCount} NFPs; ${describePool(tally)}`,
  }
}

/** One sparrow run's budget: the wall clock the engine gets and the seed it starts from. */
export type SparrowBudget = { seconds: number; seed: string }
/** The lab's default — the A/B's fast tier and a fixed seed, so a re-run is comparable. */
const SPARROW_BUDGET: SparrowBudget = { seconds: SPARROW_SECONDS, seed: SPARROW_SEED }

/** What a sparrow run cost, for the arm's Levers cell. `cached` keeps `run_time_sec` — the engine's
 *  real cost, which the comparison tables depend on — and says the layout was read back instead. */
const sparrowNote = (solution: SparrowSolution, budget: SparrowBudget, cached = false): string =>
  `${budget.seconds} s, seed ${budget.seed}, standard preset; density ${(solution.layout.density * 100).toFixed(1)}%; solved in ${solution.run_time_sec} s${cached ? ' (cached)' : ''}`

/**
 * L2: a solved layout is a pure function of its inputs, so it is read back before it is paid for
 * again (`sparrow-speed-plan.md` §4). The write is fire-and-forget: a cache that fails is a cache
 * that misses, and the arm has already produced its answer by then.
 */
const solveSparrow = async (instance: string, options: SparrowOptions): Promise<{ solution: SparrowSolution; cached: boolean }> => {
  const key = sparrowCacheKey(instance, options)
  const stored = await readSparrowCache(key)
  if (stored) return { solution: stored, cached: true }
  const solution = await runSparrow(instance, options)
  void writeSparrowCache(key, solution)
  return { solution, cached: false }
}

/**
 * Sparrow on the yard sheet: an SPP strip of the bolt's usable width whose minimised length is
 * what gets paid for. The strip's width is the length the pieces reach, so the yard count is that
 * width plus both margins — exactly the sheet `sizeRun` audits the placements against.
 */
export async function runSparrowSize(polygons: Piece2D[], progress: LabProgress, budget: SparrowBudget = SPARROW_BUDGET): Promise<SizeRun> {
  const started = performance.now()
  const usable = BOLT_CM - SIZE_MARGIN_CM * 2
  progress(`${SPARROW_ARM}: ${usable} cm strip, ${budget.seconds} s budget…`)
  const options: SparrowOptions = { ...budget, clearance: SIZE_GAP_CM, preset: 'standard' }
  const { solution, cached } = await solveSparrow(toSparrowInstance(polygons, usable), options)
  return sparrowSizeRun(solution, polygons, budget, performance.now() - started, cached)
}

/**
 * The yard arm without its transport: the comparison probe drives the wasm directly (Node has no
 * `Worker`), so the mapping — strip width → yards, the axis swap, the audit — stays this one
 * function both paths share.
 */
export function sparrowSizeRun(solution: SparrowSolution, polygons: Piece2D[], budget: SparrowBudget, ms: number, cached = false): SizeRun {
  const { placements, missing, pieces } = fromSparrowSolution(solution, polygons)
  const yards = Math.max(1, Math.ceil((solution.strip_width + SIZE_MARGIN_CM * 2) / YARD_CM))
  const shifted = placements.map((placement) => ({ ...placement, x: placement.x + SIZE_MARGIN_CM, y: placement.y + SIZE_MARGIN_CM }))
  const run = sizeRun(SPARROW_ARM, yards, shifted, missing, ms, pieces, sparrowNote(solution, budget, cached))
  // The previews draw the document's polygons unless the arm says otherwise; a rotated layout has
  // to hand back the geometry it actually solved, or the panel draws the unrotated outline.
  return { ...run, polygons: pieces }
}

/**
 * Sparrow on the page block: one strip `columns` pages wide (its height) whose minimised length
 * becomes the block's height, then sliced into pages — the block arm's shape with sparrow as the
 * packer. Nothing is tiled (a piece bigger than a page is cut, like every block arm) and there is
 * no audit: a sliced piece deliberately hangs outside its page rect.
 */
/**
 * The block arm's geometry: the polygons to pack and the clamped strip height — the same width
 * every block arm gets (`blockColumnsFor`), so the engines are compared on the same sheet.
 */
export function sparrowBlock(pieces: PrintPiece[], context: PrintContext, columns = STACK_COLUMNS): { polygons: Piece2D[]; skipped: string[]; blockColumns: number; sheetWidth: number } {
  const { polygons, skipped } = toPiece2D(pieces)
  const blockColumns = blockColumnsFor(polygons, context, columns)
  return { polygons, skipped, blockColumns, sheetWidth: blockColumns * context.usableWidth }
}

export async function runSparrowPrint(pieces: PrintPiece[], context: PrintContext, progress: LabProgress, columns = STACK_COLUMNS, budget: SparrowBudget = SPARROW_BUDGET): Promise<PrintRun> {
  const started = performance.now()
  const block = sparrowBlock(pieces, context, columns)
  progress(`${SPARROW_ARM}: ${block.sheetWidth.toFixed(0)} cm block, ${budget.seconds} s budget…`)
  const options: SparrowOptions = { ...budget, clearance: PRINT_GAP_CM, preset: 'standard' }
  const { solution, cached } = await solveSparrow(toSparrowInstance(block.polygons, block.sheetWidth), options)
  return sparrowPrintRun(solution, block, context, budget, performance.now() - started, cached)
}

/** The block arm without its transport — see `sparrowSizeRun`. */
export function sparrowPrintRun(solution: SparrowSolution, block: { polygons: Piece2D[]; skipped: string[]; blockColumns: number; sheetWidth: number }, context: PrintContext, budget: SparrowBudget, ms: number, cached = false): PrintRun {
  const { polygons, skipped, blockColumns, sheetWidth } = block
  const { placements, missing, pieces } = fromSparrowSolution(solution, polygons)
  // `sliceBlock` adds the page margin itself, so it takes the strip's raw coordinates.
  const sliced = sliceBlock(placements, pieces, { ...context, columns: blockColumns, usedHeight: solution.strip_width })
  return {
    arm: SPARROW_ARM,
    pages: sliced.cells,
    tiled: 0,
    tiledRows: [],
    bins: sliced.cells,
    // Pieces, not page slices: a piece cut by a seam is still one piece.
    pieces: polygons.length + skipped.length,
    ms,
    placements: sliced.placements,
    pageRows: groupByBin(sliced.placements),
    cut: sliced.cut,
    missing: missing.length + skipped.length,
    columns: blockColumns,
    sheet: { width: sheetWidth, height: solution.strip_width },
    note: sparrowNote(solution, budget, cached),
    // See `sparrowSizeRun`: the previews need the geometry the placements actually offset.
    polygons: pieces,
  }
}

/** Real extent of a block: the last row's lower edge, which is what `sliceBlock` needs to count rows. */
function blockUsedHeight(placements: { key: string; x: number; y: number }[], polygons: Piece2D[]): number {
  const boxes = new Map(polygons.map((polygon) => {
    const ys = polygon.points.map(([, y]) => y)
    return [polygon.key, { minY: Math.min(...ys), maxY: Math.max(...ys) }]
  }))
  let used = 0
  for (const placement of placements) { const box = boxes.get(placement.key); if (box) used = Math.max(used, placement.y + box.maxY) }
  return used
}
