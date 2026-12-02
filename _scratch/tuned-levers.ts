/**
 * The levers `/lab2` turns on (`app/docs/svgnest-speed-report.md` §2), measured through the shipped
 * options — L1 `simplify` and L2 `dedupeShapes` in `svgnest/engine.ts`. The audit still judges the
 * **exact** cut loops (§3.1 mitigation b), so a simplification that really clashes shows up.
 */
import { readFileSync } from 'node:fs'
import { parseProjectData } from '../app/src/persistence/riverifyArchive'
import { toProductionDocument } from '../app/src/features/lab/runLab'
import { BOLT_CM, fabricInstances, toPiece2D } from '../app/src/features/lab/pieces'
import { SIZE_GAP_CM, SIZE_MARGIN_CM } from '../app/src/features/lab/arms'
import { auditLayout } from '../app/src/features/lab/audit'
import { loopDeviation, nestWithSvgNest, simplifyLoop } from '../app/src/features/lab/svgnest/engine'
import { YARD_CM } from '../app/src/features/size/sizeMath'
import type { Piece2D } from '../app/src/features/lab/types'

// The vendored core attaches itself to `window`/`self`; jsdom provides one in the tests, Node needs it.
;(globalThis as unknown as Record<string, unknown>).self = globalThis

/** Fitted yard heights from `_scratch/ladder-cost.ts` (deterministic, so the bin is fixed here). */
const FITTED: Record<string, number> = { agumon: 4, dragonite: 14, grovyle: 2, latias: 7, miltank: 5, primarina: 2, umbreon: 3 }
// The engine takes `{x, y}`; `Piece2D.points` are tuples, exactly as `runLab.ts` bridges them.
const toPoints = (points: [number, number][]) => points.map(([x, y]) => ({ x, y }))
const s = (ms: number) => `${(ms / 1000).toFixed(1)}s`
const usable = BOLT_CM - SIZE_MARGIN_CM * 2

const load = async (name: string): Promise<Piece2D[]> => {
  const { project } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
  const document = toProductionDocument(project)!
  return toPiece2D(fabricInstances(document, document.materialPlan.fabrics[0].id)).polygons
}

/** Worst cut-line error of one variant's nested loops against the loops the user cuts. */
const worstDeviation = (exact: Piece2D[], tolerance: number): number =>
  tolerance ? Math.max(...exact.map((piece) => loopDeviation(toPoints(piece.points), simplifyLoop(toPoints(piece.points), tolerance)))) : 0

const VARIANTS: [string, { simplify?: number; dedupeShapes?: boolean }][] = [
  ['exact   ', {}],
  ['dedupe  ', { dedupeShapes: true }],
  ['+0.05 cm', { dedupeShapes: true, simplify: 0.05 }],
  ['+0.1 cm ', { dedupeShapes: true, simplify: 0.1 }],
  ['+0.3 cm ', { dedupeShapes: true, simplify: 0.3 }],
]

console.log('=== L1 + L2 as shipped: fitted bin, cold NFP cache, audit against the exact cut loops')
for (const name of ['primarina', 'grovyle', 'miltank']) {
  const polygons = await load(name)
  const binHeight = FITTED[name] * YARD_CM - SIZE_MARGIN_CM * 2
  console.log(`\n${name} — ${polygons.length} cuts, pairs ${polygons.length * (polygons.length - 1) / 2}, ${FITTED[name]} yd bin`)
  for (const [label, options] of VARIANTS) {
    const started = performance.now()
    const result = nestWithSvgNest(polygons, { binWidth: usable, binHeight, gap: SIZE_GAP_CM, gravity: 'length', cacheKey: `levers:${name}:${label.trim()}`, ...options })
    const total = performance.now() - started
    // The judge gets the *exact* outlines: this is the gate that keeps simplification answerable.
    const audit = auditLayout({ pieces: polygons, placements: result.placements, gap: SIZE_GAP_CM, width: usable, height: binHeight })
    console.log(`  ${label} ${String(result.nfpCount).padStart(4)} NFPs, NFP ${s(result.nfpMs).padStart(6)} (total ${s(total).padStart(6)}) | bins ${result.binCount}, unplaced ${result.unplaced.length} | exact-outline audit: ${audit.overlaps} overlap, ${audit.gapViolations} gap, ${audit.outside.length} outside | worst cut-line error ${worstDeviation(polygons, options.simplify ?? 0).toFixed(3)} cm`)
  }
}
