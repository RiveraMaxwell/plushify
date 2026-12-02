/**
 * SVGnest's expensive part — the no-fit-polygon callback — loaded without a bundler shim.
 *
 * The upstream files are plain browser scripts that attach themselves to `window`/`self`, so the
 * worker evaluates them as-is (`new Function`) instead of re-typing them. Same trick the Node
 * harness uses with `vm`; `nesting/lab/svgnest.ts` is the reference implementation.
 *
 * `clipper.js` is skipped: the app already ships the same Clipper 6.4.2 through `clipper-lib`,
 * and `geometryutil.js` only needs a global to find it.
 */
import ClipperLib from 'clipper-lib'
import geometrySource from './vendor/geometryutil.js?raw'
import placementSource from './vendor/placementworker.js?raw'
import svgnestSource from './vendor/svgnest.js?raw'

export type Point = { x: number; y: number }
export type SvgNestCore = {
  ClipperLib: typeof ClipperLib
  GeometryUtil: { polygonArea: (polygon: Point[]) => number }
  PlacementWorker: new (bin: Point[], paths: Point[][], ids: number[], rotations: number[], config: Record<string, unknown>, cache: Record<string, Point[][]>) => { placePaths: (paths: Point[][]) => { placements: { id: number; x: number; y: number }[][]; fitness: number } | null }
  /** `(pair, env) => { key, value }`: the `p.map` callback extracted from `svgnest.js`. */
  runPair: (pair: unknown, env: { searchEdges: boolean; useHoles: boolean }) => { key: string; value: Point[][] } | null
}

let core: SvgNestCore | null = null

export function loadCore(): SvgNestCore {
  if (core) return core
  const scope = globalThis as unknown as Record<string, unknown>
  scope.ClipperLib = ClipperLib
  // `PlacementWorker.placePaths` reads its world from `global.env`; that is how upstream feeds it.
  scope.global = scope
  // One shared scope for both files, because `rotatePolygon` is a plain top-level function in
  // `placementworker.js` and the `p.map` callback calls it as a global. `new Function` keeps
  // declarations local to the body, so splitting the files would lose it.
  const factory = new Function('__nfpSource', `
    var log = function(){};
    ${geometrySource}
    ${gravityPatch()}
    var __runPair = eval('(' + __nfpSource + ')');
    return {
      GeometryUtil: (typeof window !== 'undefined' ? window : self).GeometryUtil,
      PlacementWorker: (typeof window !== 'undefined' ? window : self).PlacementWorker,
      runPair: function(pair, env){ self.env = env; return __runPair(pair) }
    }
  `)
  core = {
    ClipperLib,
    ...(factory(extractMapCallback()) as Omit<SvgNestCore, 'ClipperLib'>),
  }
  return core
}


/**
 * Upstream scores each candidate position by the bounding box of everything placed so far, weighing
 * the *width* 2× ("weigh width more, to help compress in direction of gravity") — it compresses
 * sideways. On a bolt that is the axis that costs nothing: the bolt is a fixed 150 cm wide and the
 * *length* is what you buy, so a pass can ask for `gravity: 'length'` and get the weights swapped.
 * A source swap instead of a fork keeps the vendored file byte-identical to
 * `nesting/SVGnest/util/placementworker.js` — compare with `fc /b`.
 */
const UPSTREAM_SCORE = 'rectbounds.width*2 + rectbounds.height'
const SCORE = `(self.config.gravity === 'length' ? rectbounds.width + rectbounds.height*2 : ${UPSTREAM_SCORE})`

function gravityPatch(): string {
  if (!placementSource.includes(UPSTREAM_SCORE)) throw new Error('placementworker.js: gravity score not found')
  return placementSource.replace(UPSTREAM_SCORE, SCORE)
}

/** Brace-walk `p.map(function(pair){ ... })` out of svgnest.js — same trick as its offline test. */
function extractMapCallback(): string {
  const open = svgnestSource.indexOf('p.map(function(pair){')
  if (open < 0) throw new Error('svgnest.js: p.map callback not found')
  const braceStart = svgnestSource.indexOf('{', open)
  let depth = 0, end = -1
  for (let i = braceStart; i < svgnestSource.length; i++) {
    if (svgnestSource[i] === '{') depth++
    else if (svgnestSource[i] === '}' && --depth === 0) { end = i; break }
  }
  if (end < 0) throw new Error('svgnest.js: p.map callback does not close')
  return svgnestSource.slice(open + 'p.map('.length, end + 1)
}
