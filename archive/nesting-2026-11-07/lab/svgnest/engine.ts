/** `nesting/lab/svgnest.ts`, ported to run inside a browser worker. */
import { loadCore, type Point } from './core'
import type { Piece2D, Placement, SvgNestResult } from '../types'

/** Clipper integer scale for the offset path (1 µm). The NFP callback hardcodes 1e7. */
const OFFSET_SCALE = 1e4

export type NestOptions = {
  binWidth: number
  binHeight: number
  gap: number
  orderings?: OrderingName[]
  /**
   * Which axis the packer compresses (upstream weighs width 2×). `'length'` is what a bolt wants:
   * the width is fixed and the length is what the user pays for. Defaults to upstream's `'width'`.
   */
  gravity?: 'width' | 'length'
  /** Reuse pair NFPs across bins: they depend on the pieces, not on the bin. */
  cacheKey?: string
  /**
   * cm; simplify each loop before nesting (Clipper `CleanPolygon` — upstream's `curveTolerance`, which
   * is dead config because we hand over cut loops instead of parsing SVG). `0` — the default — nests
   * the exact loop. 0.05–0.1 cm buys ~2×, 0.3 cm ~13×, at a cut-line error `loopDeviation` reports.
   * `app/docs/svgnest-speed-report.md` §3.1.
   */
  simplify?: number
  /** Fingerprint the inflated loops so a copy or mirror-copy pays one NFP per *shape* pair (§3.2). */
  dedupeShapes?: boolean
  /**
   * Pair NFPs the caller already has — computed by a pool (§3.3) or read back from IndexedDB (§3.4).
   * The pass uses them instead of computing them, so what it returns is what the serial pass returned.
   */
  seedCache?: Record<string, Point[][]>
  /** Keep this pass's pair NFPs for the next one with the same `nfpCacheKey` (§3.4). */
  persist?: boolean
  onProgress?: (nfpCount: number) => void
}

export type OrderingName = 'area' | 'height' | 'longest' | 'width'

/** Rectangle with optional inset, wound the way SVGnest expects (negative area). */
export function binPolygon(width: number, height: number, inset = 0): Point[] & { id?: number; width?: number; height?: number } {
  return [
    { x: inset, y: inset }, { x: width - inset, y: inset },
    { x: width - inset, y: height - inset }, { x: inset, y: height - inset },
  ]
}

/**
 * Outward offset by `distance` cm; keeps the largest loop (same contract as the app's nester).
 * A miter join is what SVGnest itself uses when it inflates parts, so holes stay sharp.
 */
export function offsetLoop(points: Point[], distance: number): Point[] {
  if (!distance) return points
  const { ClipperLib } = loadCore()
  const path = points.map(({ x, y }) => ({ X: Math.round(x * OFFSET_SCALE), Y: Math.round(y * OFFSET_SCALE) }))
  const offsetter = new ClipperLib.ClipperOffset(2, 0.25 * OFFSET_SCALE)
  offsetter.AddPath(path, ClipperLib.JoinType.jtMiter, ClipperLib.EndType.etClosedPolygon)
  const output: ClipperLib.Paths = []
  offsetter.Execute(output, distance * OFFSET_SCALE)
  if (!output.length) return points
  const largest = output.reduce((best, candidate) => Math.abs(ClipperLib.Clipper.Area(candidate)) > Math.abs(ClipperLib.Clipper.Area(best)) ? candidate : best)
  return largest.map(({ X, Y }) => ({ x: X / OFFSET_SCALE, y: Y / OFFSET_SCALE }))
}

/** The extracted callback returns `{key, value}` (see svgnest.js); the cache wants `value`. */
const nfpValue = (result: { value?: Point[][] } | null): Point[][] | null => (result?.value?.length ? result.value : null)

/**
 * Clipper `CleanPolygon`: drops every vertex that sits within `tolerance` cm of the line it is on.
 * The piece is dropped entirely by a loop that collapses, so a fallback keeps the exact input.
 */
export function simplifyLoop(points: Point[], tolerance: number): Point[] {
  if (!tolerance) return points
  const { ClipperLib } = loadCore()
  const path = points.map(({ x, y }) => ({ X: Math.round(x * OFFSET_SCALE), Y: Math.round(y * OFFSET_SCALE) }))
  const cleaned = ClipperLib.Clipper.CleanPolygon(path, tolerance * OFFSET_SCALE)
  if (cleaned.length < 3) return points
  return cleaned.map(({ X, Y }) => ({ x: X / OFFSET_SCALE, y: Y / OFFSET_SCALE }))
}

const distanceToSegment = (point: Point, a: Point, b: Point): number => {
  const dx = b.x - a.x, dy = b.y - a.y
  const length = dx * dx + dy * dy
  const t = length ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length)) : 0
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy))
}

/**
 * Worst distance from a dropped vertex to the loop that replaced it, cm: the cut-line error
 * simplification buys speed with. An audit of the *simplified* loops cannot see this by design.
 */
export function loopDeviation(points: Point[], simplified: Point[]): number {
  let worst = 0
  for (const point of points) {
    let nearest = Infinity
    for (let i = 0; i < simplified.length; i++) nearest = Math.min(nearest, distanceToSegment(point, simplified[i], simplified[(i + 1) % simplified.length]))
    worst = Math.max(worst, nearest)
  }
  return worst
}

/**
 * Shape identity of an inflated loop, for §3.2's dedupe: piece ids are ignored and the loop is
 * normalised to its own min corner, so a copy and its original fingerprint alike. Mirrors are
 * reflected, so they keep a fingerprint of their own unless the shape is symmetric.
 */
function shapeKey(points: Point[]): string {
  let minX = Infinity, minY = Infinity
  for (const { x, y } of points) { if (x < minX) minX = x; if (y < minY) minY = y }
  return points.map(({ x, y }) => `${Math.round((x - minX) * OFFSET_SCALE)},${Math.round((y - minY) * OFFSET_SCALE)}`).join(' ')
}

const ORDERINGS: Record<OrderingName, (a: Piece2D, b: Piece2D) => number> = {
  area: (a, b) => area(b.points) - area(a.points),
  height: (a, b) => span(b.points, 1) - span(a.points, 1),
  longest: (a, b) => Math.max(span(b.points, 0), span(b.points, 1)) - Math.max(span(a.points, 0), span(a.points, 1)),
  width: (a, b) => span(b.points, 0) - span(a.points, 0),
}

/** Every ordering the engine can run — what a caller passes to try them all (§3.5). */
export const ORDERING_NAMES = Object.keys(ORDERINGS) as OrderingName[]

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

/** Pair NFPs cached across calls with the same key (one line per nesting search). */
const caches = new Map<string, Record<string, Point[][]>>()

/**
 * Forgets every in-process NFP line. The page-level half of "start cold": IndexedDB can be cleared
 * on its own (`persist.ts`), but a run in the same tab would still read this map and look warm.
 */
export const clearNfpCaches = (): void => { caches.clear() }

/** Bump when a stored cache key's meaning changes: it is part of every persisted key (§3.4). */
export const NFP_CACHE_VERSION = 1

/**
 * Key for the pair NFPs of one piece set (§3.4). Pairs depend on the geometry, the gap the loops
 * were inflated by and the simplify tolerance — not on the bin, the yard height, the order or the
 * gravity — so a cache stored under this key is only read back by a pass that would compute it.
 *
 * `ponytail:` the caller's `cacheKey` is what names the geometry (piece keys, one line per search);
 * hash the loops themselves only if two documents can share piece keys with different outlines.
 */
export const nfpCacheKey = (options: NestOptions, pieceCount: number): string =>
  `${NFP_CACHE_VERSION}:${options.gap}:${options.simplify ?? 0}:${pieceCount}:${options.cacheKey ?? ''}`

/** The key format the vendored placement worker looks up: ids, not geometry. */
const pairKey = (a: number, b: number) => JSON.stringify({ A: a, B: b, inside: false, Arotation: 0, Brotation: 0 })
const binKey = (id: number) => JSON.stringify({ A: -1, B: id, inside: true, Arotation: 0, Brotation: 0 })

/** Bin NFPs belong to one bin height, so they never outlive the pass that computed them. */
export const isPairKey = (serialized: string): boolean => !serialized.startsWith('{"A":-1')

/**
 * Every pair NFPs a pass can look up, `a < b` — orderings are permutations of one piece set, so the
 * work list does not depend on them and a pool (§3.3) can split it by index. Keys only carry ids, so
 * this needs the piece count, not the geometry.
 */
export function svgNestPairKeys(pieceCount: number): string[] {
  const keys: string[] = []
  for (let b = 1; b < pieceCount; b++) for (let a = 0; a < b; a++) keys.push(pairKey(a, b))
  return keys
}

/**
 * One nesting pass. Gap is enforced as upstream does it: every part is inflated `gap/2` and the
 * bin inset `gap/2`, so "no NFP overlap" means "real outlines are `gap` apart".
 *
 * `orderings` re-runs placement for extra piece orders, reusing one NFP cache; the best fitness
 * wins. The GA is not ported: the input is already cut contours, so there is nothing to parse and
 * the only free variable is order.
 */
type Prepared = {
  core: ReturnType<typeof loadCore>
  bin: Point[] & { id?: number; width?: number; height?: number }
  parts: { piece: Piece2D; polygon: Point[] & { id: number; rotation: number } }[]
  config: Record<string, unknown>
  env: { searchEdges: boolean; useHoles: boolean }
}

/** What a pass needs that no ordering changes: the bin, the inflated parts, the vendored config. */
function prepare(pieces: Piece2D[], options: NestOptions): Prepared {
  const core = loadCore()
  const inset = Math.max(0, options.gap) / 2
  const config: Record<string, unknown> = { clipperScale: 1e7, curveTolerance: 0.3, spacing: 0, rotations: 0, populationSize: 10, mutationRate: 10, useHoles: false, exploreConcave: false, gravity: options.gravity ?? 'width' }
  const bin = binPolygon(options.binWidth, options.binHeight, inset)
  bin.id = -1
  bin.width = options.binWidth
  bin.height = options.binHeight
  // Inflate once per piece: parts and bin carry half the gap, so the outlines cannot touch.
  const parts = pieces.map((piece, index) => {
    const exact = piece.points.map(([x, y]) => ({ x, y }))
    const raw = options.simplify ? simplifyLoop(exact, options.simplify) : exact
    const wound = core.GeometryUtil.polygonArea(raw) > 0 ? raw.slice().reverse() : raw
    const padded = offsetLoop(wound, inset)
    const polygon = (core.GeometryUtil.polygonArea(padded) > 0 ? padded.slice().reverse() : padded) as Point[] & { id: number; rotation: number }
    polygon.id = index
    polygon.rotation = 0
    return { piece, polygon }
  })
  return { core, bin, parts, config, env: { searchEdges: false, useHoles: false } }
}

/** Piece orders for `orderings`: a sort, so it costs no NFP — a pool can run it before its pairs. */
function ordersFor(prepared: Prepared, requested: OrderingName[]) {
  return requested.map((entry) => ({ name: entry, order: [...prepared.parts].sort((a, b) => ORDERINGS[entry](a.piece, b.piece) || a.polygon.id - b.polygon.id) }))
}

/**
 * The NFP computer for one cache: `pair` and `bin` fill it and count the work in `state.computed`
 * (a key that is already there costs 0). §3.2's shape memo lives here, so it covers a pool worker's
 * slice of the pair list too.
 */
function nfpComputer(prepared: Prepared, cache: Record<string, Point[][]>, dedupeShapes: boolean) {
  const { core, env, parts } = prepared
  // §3.2 dedupe: an NFP is a function of the two *shapes*, and a plush pattern is full of copies, so
  // most id pairs are one shape pair paid for twice. The fingerprint ignores position and id and the
  // value still lands under every id-pair key the placement worker looks up, so the result is the
  // one the id-keyed pass would have computed. Mirrors fingerprint differently unless symmetric.
  const shapes = dedupeShapes ? parts.map(({ polygon }) => shapeKey(polygon)) : null
  const byShape = new Map<string, Point[][] | null>()
  const state = { computed: 0 }
  const compute = (shape: string | null, run: () => Point[][] | null): Point[][] | null => {
    if (shape !== null && byShape.has(shape)) return byShape.get(shape) ?? null
    const value = run()
    state.computed++
    if (shape !== null) byShape.set(shape, value)
    return value
  }
  const fill = (serialized: string, shape: string | null, run: () => Point[][] | null) => {
    if (cache[serialized]) return
    const value = compute(shape, run)
    if (value) cache[serialized] = value
  }
  return {
    state,
    pair: (a: number, b: number) => fill(pairKey(a, b), shapes && `${shapes[a]}|${shapes[b]}`,
      () => nfpValue(core.runPair({ A: parts[a].polygon, B: parts[b].polygon, key: { A: a, B: b, inside: false, Arotation: 0, Brotation: 0 } }, env))),
    bin: (id: number) => fill(binKey(id), shapes && `bin:${shapes[id]}`,
      () => nfpValue(core.runPair({ A: prepared.bin, B: parts[id].polygon, key: { A: -1, B: id, inside: true, Arotation: 0, Brotation: 0 } }, env))),
  }
}

/**
 * The cache a pass reads and writes: the module-level line for its `cacheKey` (so the yard ladder
 * reuses one attempt's pairs for the next), plus whatever the caller already has — `seedCache` is how
 * a pool (§3.3) and IndexedDB (§3.4) hand work forward. `shared` is what the pass adds its new pairs
 * to; bin NFPs never go in it (see the writeback in `nestWithSvgNest`).
 */
function seededCache(options: NestOptions): { cache: Record<string, Point[][]>; shared: Record<string, Point[][]> | null } {
  const shared = options.cacheKey ? caches.get(options.cacheKey) ?? {} : null
  if (shared && options.cacheKey) caches.set(options.cacheKey, shared)
  const cache = shared ? Object.assign(Object.create(shared) as Record<string, Point[][]>, options.seedCache ?? {}) : { ...options.seedCache }
  return { cache, shared }
}

/**
 * The pair NFPs named by `keys`, computed into `cache`: one pool worker's slice of the work list
 * (§3.3). `keys` come from `svgNestPairKeys` over the same pieces, so the values land under exactly
 * the keys `nestWithSvgNest` looks up — a pass seeded with them places identically, not merely well.
 */
export function svgNestComputeKeys(pieces: Piece2D[], options: NestOptions, keys: string[], cache: Record<string, Point[][]>): number {
  const nfp = nfpComputer(prepare(pieces, options), cache, !!options.dedupeShapes)
  for (const serialized of keys) {
    const { A, B } = JSON.parse(serialized) as { A: number; B: number }
    nfp.pair(A, B)
  }
  return nfp.state.computed
}

export function nestWithSvgNest(pieces: Piece2D[], options: NestOptions): SvgNestResult {
  const prepared = prepare(pieces, options)
  const { core, bin, config } = prepared
  const requested = options.orderings?.length ? options.orderings : ['area' as const]
  const { cache: nfpCache, shared } = seededCache(options)
  const nfp = nfpComputer(prepared, nfpCache, !!options.dedupeShapes)
  const orders = ordersFor(prepared, requested)
  const nfpStarted = performance.now()
  for (const { order } of orders) {
    for (let i = 0; i < order.length; i++) {
      nfp.bin(order[i].polygon.id)
      for (let j = 0; j < i; j++) {
        nfp.pair(order[j].polygon.id, order[i].polygon.id)
        if (nfp.state.computed % 25 === 0) options.onProgress?.(nfp.state.computed)
      }
    }
  }
  const computed = nfp.state.computed
  const nfpMs = performance.now() - nfpStarted
  ;(globalThis as unknown as Record<string, unknown>).env = { self: { binPolygon: bin, nfpCache, config }, searchEdges: prepared.env.searchEdges, useHoles: prepared.env.useHoles }

  type PlacementResult = { placements: { id: number; x: number; y: number }[][]; fitness: number }
  let best: { name: string; result: PlacementResult } | null = null
  const placeStarted = performance.now()
  for (const { name, order } of orders) {
    const paths = order.map(({ polygon }) => polygon)
    const worker = new core.PlacementWorker(bin, paths, paths.map((path) => path.id), paths.map(() => 0), config, nfpCache)
    const result = worker.placePaths(paths.slice()) as PlacementResult | null
    if (!result) continue
    const better = !best || result.fitness < best.result.fitness - 1e-9
      || (Math.abs(result.fitness - best.result.fitness) <= 1e-9 && result.placements.length < best.result.placements.length)
    if (better) best = { name, result }
  }
  const placeMs = performance.now() - placeStarted
  if (!best) throw new Error('SVGnest placement returned nothing')
  // Only *pair* NFPs go into the shared cache. A bin NFP is a function of the bin height, and the
  // yard search changes that on every attempt, so caching one across attempts would confine the
  // taller bin's placements to the shorter bin's shape.
  if (shared) for (const key of Object.keys(nfpCache)) if (isPairKey(key)) shared[key] = nfpCache[key]

  const placements: Placement[] = []
  best.result.placements.forEach((bins: { id: number; x: number; y: number }[], binIndex: number) => {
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
