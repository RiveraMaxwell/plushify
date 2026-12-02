/**
 * SVGnest, headless, in one process — no browser, no workers, no GA.
 *
 * What is reused verbatim from `nesting/SVGnest`:
 *  - `clipper.js`, `geometryutil.js`, `placementworker.js` (loaded into a `vm` context), and
 *  - the `p.map` NFP callback, extracted from `svgnest.js` source exactly like
 *    `test/offline-worker.test.js` does. That callback is the expensive, load-bearing part
 *    (minkowskiDifference / noFitPolygon), so it is not re-typed here.
 *
 * What is NOT reused: the browser bits (`svgparser.js` needs a DOM) and the genetic
 * algorithm. Input is already cut contours, so there is nothing to parse; the GA only
 * searches piece *order*, which the caller supplies (upstream seeds it area-descending).
 * `orderings` re-runs placement for extra orders, reusing one NFP cache.
 *
 * Gap is enforced as upstream does it: every part is inflated `gap/2` and the bin inset
 * `gap/2`, so "no NFP overlap" means "real outlines are `gap` apart".
 */
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const SVG_ROOT = 'nesting/SVGnest'
const CORE_FILES = ['clipper.js', 'geometryutil.js', 'placementworker.js']
/** Clipper integer scale for the offset path (1 µm). The NFP callback hardcodes 1e7. */
const OFFSET_SCALE = 1e4

/**
 * The same gravity swap the app applies in `app/src/features/lab/svgnest/core.ts`: upstream scores a
 * candidate by the bounding box of everything placed so far, weighing the *width* 2×, which is
 * backwards on a bolt (fixed width, length is what you pay for). Patched into the text handed to the
 * sandbox, so `nesting/SVGnest/util/placementworker.js` stays as upstream shipped it.
 */
const UPSTREAM_SCORE = 'rectbounds.width*2 + rectbounds.height'
const SCORE = `(self.config.gravity === 'length' ? rectbounds.width + rectbounds.height*2 : ${UPSTREAM_SCORE})`

function gravityPatch(source: string): string {
  if (!source.includes(UPSTREAM_SCORE)) throw new Error('placementworker.js: gravity score not found')
  return source.replace(UPSTREAM_SCORE, SCORE)
}

export type Point = { x: number; y: number }
/** `points` is the outer loop (what the nesters pack); `loops` is every cut loop, holes included. */
export type Piece2D = { key: string; points: [number, number][]; loops?: [number, number][][] }
export type Placement = { key: string; x: number; y: number; bin: number }
export type SvgNestResult = {
  placements: Placement[]
  unplaced: string[]
  binCount: number
  fitness: number
  ordering: string
  nfpCount: number
  nfpMs: number
  placeMs: number
}

type Sandbox = Record<string, any>
type Core = { sandbox: Sandbox; runPair: (pair: unknown, env: { searchEdges: boolean; useHoles: boolean }) => Point[][] | null }

let core: Core | null = null

function loadCore(): Core {
  if (core) return core
  const sandbox: Sandbox = { console, navigator: { userAgent: 'node', appName: 'Netscape' } }
  vm.createContext(sandbox)
  sandbox.window = sandbox
  sandbox.self = sandbox
  sandbox.global = sandbox
  for (const file of CORE_FILES) {
    const source = readFileSync(`${SVG_ROOT}/util/${file}`, 'utf8')
    vm.runInContext(file === 'placementworker.js' ? gravityPatch(source) : source, sandbox, { filename: file })
  }
  const runPair = vm.runInContext(
    `(function(callback){ return function(pair, env){ global.env = env; return callback(pair) } })(${extractMapCallback()})`,
    sandbox,
    { filename: 'nfp-callback.js' },
  ) as Core['runPair']
  core = { sandbox, runPair }
  return core
}

/** Brace-walk `p.map(function(pair){ ... })` out of svgnest.js — same trick as its offline test. */
function extractMapCallback(): string {
  const source = readFileSync(`${SVG_ROOT}/svgnest.js`, 'utf8')
  const open = source.indexOf('p.map(function(pair){')
  if (open < 0) throw new Error('svgnest.js: p.map callback not found')
  const braceStart = source.indexOf('{', open)
  let depth = 0, end = -1
  for (let i = braceStart; i < source.length; i++) {
    if (source[i] === '{') depth++
    else if (source[i] === '}' && --depth === 0) { end = i; break }
  }
  if (end < 0) throw new Error('svgnest.js: p.map callback does not close')
  return source.slice(open + 'p.map('.length, end + 1)
}

/** Rectangle with optional inset, wound the way SVGnest expects (negative area). */
export function binPolygon(width: number, height: number, inset = 0): Point[] & { id?: number; width?: number; height?: number } {
  return [
    { x: inset, y: inset }, { x: width - inset, y: inset },
    { x: width - inset, y: height - inset }, { x: inset, y: height - inset },
  ]
}

/** Patched instance shared with the SVGnest sandbox, so audits use the same Clipper. */
export function clipperLib(): any {
  return loadCore().sandbox.ClipperLib
}

/** Outward offset by `distance` cm; keeps the largest loop (same contract as the app's nester). */
/**
 * Outward offset by `distance` cm; keeps the largest loop (same contract as the app's nester).
 * `round: true` joins corners with a true arc instead of a miter spike — that is what the
 * audit needs, because a miter tip can reach `2 × distance` past a sharp corner and would
 * report a gap shortfall that is not there.
 */
export function offsetLoop(points: Point[], distance: number, options: { round?: boolean } = {}): Point[] {
  if (!distance) return points
  const { ClipperLib } = loadCore().sandbox
  const path = points.map(({ x, y }) => ({ X: Math.round(x * OFFSET_SCALE), Y: Math.round(y * OFFSET_SCALE) }))
  const arcTolerance = (options.round ? 0.01 : 0.25) * OFFSET_SCALE
  const offsetter = new ClipperLib.ClipperOffset(2, arcTolerance)
  offsetter.AddPath(path, options.round ? ClipperLib.JoinType.jtRound : ClipperLib.JoinType.jtMiter, ClipperLib.EndType.etClosedPolygon)
  const output: { X: number; Y: number }[][] = []
  offsetter.Execute(output, distance * OFFSET_SCALE)
  if (!output.length) return points
  const largest = output.reduce((best, candidate) => Math.abs(ClipperLib.Clipper.Area(candidate)) > Math.abs(ClipperLib.Clipper.Area(best)) ? candidate : best)
  return largest.map(({ X, Y }) => ({ x: X / OFFSET_SCALE, y: Y / OFFSET_SCALE }))
}

/** The extracted callback returns `{key, value}` (see svgnest.js); the cache wants `value`. */
const nfpValue = (result: any): Point[][] | null => {
  const value = result && typeof result === 'object' && 'value' in result ? result.value : result
  return value && value.length ? value : null
}

const ORDERINGS: Record<string, (a: Piece2D, b: Piece2D) => number> = {
  area: (a, b) => area(b.points) - area(a.points),
  height: (a, b) => span(b.points, 1) - span(a.points, 1),
  longest: (a, b) => Math.max(span(b.points, 0), span(b.points, 1)) - Math.max(span(a.points, 0), span(a.points, 1)),
  width: (a, b) => span(b.points, 0) - span(a.points, 0),
}

function area(points: [number, number][]): number {
  let sum = 0
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i], [nx, ny] = points[(i + 1) % points.length]
    sum += x * ny - nx * y
  }
  return Math.abs(sum) / 2
}

function span(points: [number, number][], axis: 0 | 1): number {
  const values = points.map((point) => point[axis])
  return Math.max(...values) - Math.min(...values)
}

export function nestWithSvgNest(pieces: Piece2D[], options: {
  binWidth: number
  binHeight: number
  gap: number
  /** Which axis the packer compresses; `'length'` is what a bolt wants (see `gravityPatch`). */
  gravity?: 'width' | 'length'
  orderings?: (keyof typeof ORDERINGS | ((a: Piece2D, b: Piece2D) => number))[]
  /** Optional NFP cache shared across bins: pair NFPs depend on the pieces, not the bin. */
  cache?: Record<string, Point[][]>
}): SvgNestResult {
  const { sandbox, runPair } = loadCore()
  const gap = Math.max(0, options.gap)
  const inset = gap / 2
  const env = { searchEdges: false, useHoles: false }
  const config = { clipperScale: 1e7, curveTolerance: 0.3, spacing: 0, rotations: 0, populationSize: 10, mutationRate: 10, useHoles: false, exploreConcave: false, gravity: options.gravity ?? 'width' }

  const bin = binPolygon(options.binWidth, options.binHeight, inset)
  bin.id = -1
  bin.width = options.binWidth
  bin.height = options.binHeight

  // Inflate once per piece: parts and bin carry half the gap, so the outlines cannot touch.
  const parts = pieces.map((piece, index) => {
    const raw = piece.points.map(([x, y]) => ({ x, y }))
    const wound = sandbox.GeometryUtil.polygonArea(raw) > 0 ? raw.slice().reverse() : raw
    const padded = offsetLoop(wound, inset)
    const polygon = (sandbox.GeometryUtil.polygonArea(padded) > 0 ? padded.slice().reverse() : padded) as Point[] & { id: number; rotation: number }
    polygon.id = index
    polygon.rotation = 0
    return { piece, polygon }
  })

  const nfpCache: Record<string, Point[][]> = options.cache ? Object.create(options.cache) : {}
  const shared = options.cache
  let computed = 0
  const nfpStarted = performance.now()
  const ensureNfp = (order: typeof parts) => {
    for (let i = 0; i < order.length; i++) {
      const binKey = { A: -1, B: order[i].polygon.id, inside: true, Arotation: 0, Brotation: 0 }
      if (!nfpCache[JSON.stringify(binKey)]) {
        const nfp = nfpValue(runPair({ A: bin, B: order[i].polygon, key: binKey }, env))
        if (nfp) nfpCache[JSON.stringify(binKey)] = nfp
        computed++
      }
      for (let j = 0; j < i; j++) {
        const key = { A: order[j].polygon.id, B: order[i].polygon.id, inside: false, Arotation: 0, Brotation: 0 }
        const serialized = JSON.stringify(key)
        if (nfpCache[serialized]) continue
        const nfp = nfpValue(runPair({ A: order[j].polygon, B: order[i].polygon, key }, env))
        if (!nfp) continue
        if (shared) shared[serialized] = nfp
        else nfpCache[serialized] = nfp
        computed++
        if (process.env.LAB_PROGRESS && computed % 25 === 0) console.error(`  nfp ${computed} (${Math.round(performance.now() - nfpStarted)} ms)`)
      }
    }
  }

  const requested = options.orderings?.length ? options.orderings : ['area' as const]
  const orders = requested.map((entry) => {
    const compare = typeof entry === 'function' ? entry : ORDERINGS[entry]
    const name = typeof entry === 'function' ? 'custom' : entry
    const order = [...parts].sort((a, b) => compare(a.piece, b.piece) || a.polygon.id - b.polygon.id)
    ensureNfp(order)
    return { name, order }
  })
  const nfpMs = performance.now() - nfpStarted
  // `placePaths` reads its world from `global.env.self` (that is how the upstream worker is fed).
  sandbox.env = { self: { binPolygon: bin, nfpCache, config }, searchEdges: env.searchEdges, useHoles: env.useHoles }

  let best: { name: string; result: any } | null = null
  const placeStarted = performance.now()
  for (const { name, order } of orders) {
    const paths = order.map(({ polygon }) => polygon)
    const worker = new sandbox.PlacementWorker(bin, paths, paths.map((path: any) => path.id), paths.map(() => 0), config, nfpCache)
    const result = worker.placePaths(paths.slice())
    if (!result) continue
    const better = !best || result.fitness < best.result.fitness - 1e-9
      || (Math.abs(result.fitness - best.result.fitness) <= 1e-9 && result.placements.length < best.result.placements.length)
    if (better) best = { name, result }
  }
  const placeMs = performance.now() - placeStarted
  if (!best) throw new Error('SVGnest placement returned nothing')

  const placements: Placement[] = []
  best.result.placements.forEach((bins: any[], binIndex: number) => {
    for (const placement of bins) {
      const piece = placement ? pieces[placement.id] : undefined
      if (piece) placements.push({ key: piece.key, x: placement.x, y: placement.y, bin: binIndex })
    }
  })
  const placed = new Set(placements.map((placement) => placement.key))
  return {
    placements,
    unplaced: pieces.filter((piece) => !placed.has(piece.key)).map((piece) => piece.key),
    binCount: best.result.placements.length,
    fitness: best.result.fitness,
    ordering: best.name,
    nfpCount: computed,
    nfpMs,
    placeMs,
  }
}

