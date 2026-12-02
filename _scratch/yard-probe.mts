/**
 * Diagnostic for the Size/yard path, driven through the REAL app adapter
 * (`nestYardSheet` → `computeNestYardSheet` → `toSparrowInstance`/`fromSparrowSolution`),
 * not the lab's imitation — the yard twin of `pp-direct.mts`.
 *
 * Node has no Web Worker and no IndexedDB, so only those two transports are replaced:
 *   - `Worker` becomes a stand-in running the same vendored glue `sparrow/worker.ts` runs.
 *   - IndexedDB stays absent, so `readSparrowCache` answers null. The L2 (persistent) hit rate is
 *     therefore NOT measurable here; the in-session `nestedYardCache` hit IS.
 *
 * Reports per fabric:
 *   - adapter level: `fromSparrowSolution` placement audited against the engine's own strip, both
 *     rotation conventions (the engine guarantees disjoint placements, so 0 overlaps = correct)
 *   - artifact level: the `YardSheet` the app will draw, audited at the real 0.5 cm clearance
 *   - yards, placed/unplaced, cold vs warm ms, and `sparrowCacheKey` determinism (adoption G8)
 *
 * Writes `_scratch/yard-<name>.json` for the sweep summary.
 */
import { readFileSync, writeFileSync } from 'node:fs'

;(globalThis as { postMessage?: unknown }).postMessage = () => {}
delete (globalThis as { Worker?: unknown }).Worker
const name = process.argv[2] ?? 'miltank'
const everyFabric = process.argv.includes('--all-fabrics')
const started = performance.now()

const glue = await import('../app/packages/sparrow-wasm/pkg/sparrow_lab_wasm.js')
await glue.default({ module_or_path: readFileSync('app/packages/sparrow-wasm/pkg/sparrow_lab_wasm_bg.wasm') })

/** `sparrow/worker.ts`'s core, minus the postMessage transport. Records every solve it was asked. */
const solves: { input: string; options: unknown; solution: unknown }[] = []
class ShimWorker {
  onmessage: ((event: { data: unknown }) => void) | null = null
  onerror: ((event: { message: string }) => void) | null = null
  terminated = false
  terminate() { this.terminated = true }
  postMessage(request: { id: number; input: string; seconds: number; seed: string; clearance: number; preset: string }) {
    const trace = { input: request.input, options: { seconds: request.seconds, seed: request.seed, clearance: request.clearance, preset: request.preset }, solution: undefined as unknown }
    solves.push(trace)
    queueMicrotask(() => {
      if (this.terminated) return
      try {
        let best: unknown = null
        glue.run(request.input, request.seconds, request.seed, request.clearance, request.preset, (line: string) => {
          const message = JSON.parse(line) as { type: string; solution?: unknown }
          if (message.type === 'candidate') best = message.solution
        }, () => false)
        if (!best) this.onmessage?.({ data: { type: 'error', id: request.id, message: 'sparrow found no feasible layout.' } })
        else { trace.solution = best; this.onmessage?.({ data: { type: 'done', id: request.id, solution: best } }) }
      } catch (reason) {
        this.onerror?.({ message: reason instanceof Error ? reason.message : String(reason) })
      }
    })
  }
}
;(globalThis as { Worker?: unknown }).Worker = ShimWorker

const { parseProjectData } = await import('../app/src/persistence/riverifyArchive')
const { toProductionDocument } = await import('../app/src/features/lab/runLab')
const { auditLayout } = await import('../app/src/features/lab/audit')
const { nestYardSheet } = await import('../app/src/features/print/printLayout')
const { fromSparrowSolution } = await import('../app/src/features/print/sparrow/instance')
const { sparrowCacheKey } = await import('../app/src/features/print/sparrow/persist')
const { fabricEstimatesFromScale, YARD_CM } = await import('../app/src/features/size/sizeMath')
const { DEFAULT_FABRIC_WIDTH_CM } = await import('../app/src/types/project')

/** `computeNestYardSheet`'s own clearance — the forecast path's, not the print path's 0.35. */
const YARD_GAP_CM = 0.5

const { project } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
const document = toProductionDocument(project)
if (!document) throw new Error(`${name} has no production plan`)
const profile = document.productionProfile
const bolt = Number.isFinite(profile.fabricWidthCm) && profile.fabricWidthCm > 0 ? Math.min(profile.fabricWidthCm, 1000) : DEFAULT_FABRIC_WIDTH_CM

/** The same area-only forecast the Size panel starts from — `minYards` is its `yards`. */
const estimates = fabricEstimatesFromScale(document.sourceMesh.model, document.pieceSet.pieces, document.materialPlan.fabrics, { modelToPhysicalScale: document.sourceMesh.modelToPhysicalScale }, profile.allowanceMm, bolt)
const withPieces = everyFabric ? estimates : estimates.slice(0, 1)

const pathOf = (d: string) => [...d.matchAll(/[ML]\s*([-\d.]+)[ ,]+([-\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as [number, number])

const rows: string[][] = []
const details: unknown[] = []
let failures = 0

for (const estimate of withPieces) {
  const fabricId = estimate.colorId
  const before = solves.length
  const coldStart = performance.now()
  const sheet = await nestYardSheet(document, fabricId, bolt, estimate.yards)
  const coldMs = performance.now() - coldStart
  const warmStart = performance.now()
  const again = await nestYardSheet(document, fabricId, bolt, estimate.yards)
  const warmMs = performance.now() - warmStart

  const solved = solves.slice(before)
  const instance = JSON.parse(solved[0]?.input ?? '{"items":[],"strip_height":0}') as { items: { shape: { data: [number, number][] } }[]; strip_height: number }
  const stripHeight = instance.strip_height
  const solution = solved[0]?.solution as { strip_width: number; layout: { placed_items: { item_id: number; transformation: { rotation: number; translation: [number, number]; reflected?: boolean } }[] } } | undefined

  // ---- adapter level: which convention reproduces the engine's own placement? -------------
  let adapter = 'no-solve'
  let appAudit, bakedAudit
  let rotations = new Map<number, number>()
  if (solution) {
    const pieces = instance.items.map((item, id) => ({ key: String(id), points: item.shape.data.map(([y, x]) => [x, y] as [number, number]) }))
    const stripWidth = solution.strip_width
    rotations = solution.layout.placed_items.reduce((counts, item) => {
      const degrees = Math.round(item.transformation.rotation)
      counts.set(degrees, (counts.get(degrees) ?? 0) + 1)
      return counts
    }, new Map<number, number>())
    const applied = fromSparrowSolution(solution, pieces)
    appAudit = auditLayout({ pieces: applied.pieces, placements: applied.placements, gap: YARD_GAP_CM, width: stripHeight, height: stripWidth })

    // Same probe as pp-compare.mts: bake the rotation with the opposite sign, at the origin.
    const bakedPieces: { key: string; points: [number, number][] }[] = []
    const bakedPlacements: { key: string; x: number; y: number; bin: number }[] = []
    for (const item of solution.layout.placed_items) {
      const piece = pieces[item.item_id]
      if (!piece) continue
      const radians = (item.transformation.rotation * Math.PI) / 180
      const cos = Math.cos(radians), sin = Math.sin(radians)
      const [along, across] = item.transformation.translation
      bakedPieces.push({ key: piece.key, points: piece.points.map(([x, y]) => [y * sin + x * cos + across, y * cos - x * sin + along] as [number, number]) })
      bakedPlacements.push({ key: piece.key, x: 0, y: 0, bin: 0 })
    }
    bakedAudit = auditLayout({ pieces: bakedPieces, placements: bakedPlacements, gap: YARD_GAP_CM, width: stripHeight, height: stripWidth })
    adapter = appAudit.overlaps === 0 && appAudit.outside.length === 0 ? 'ok' : 'FAIL'
  }
  // ---- artifact level: the sheet the app actually draws, at the real clearance ------------
  const sheetPieces = sheet.placements.map(({ piece }) => {
    const outer = pathOf(piece.cutPaths[0])
    const holes = piece.cutPaths.slice(1).flatMap((d) => { const h = pathOf(d); h.reverse(); return h })
    return { key: String(piece.id), points: outer, loops: holes }
  })
  const sheetPlacements = sheet.placements.map(({ piece, x, y }) => ({ key: String(piece.id), x, y, bin: 0 }))
  const sheetAudit = auditLayout({ pieces: sheetPieces, placements: sheetPlacements, gap: YARD_GAP_CM, width: sheet.width, height: sheet.height })

  // Adoption G8: the key must be a pure function of the instance + options. Determinism across
  // runs is compared by diffing `cacheKey` in yard-<name>.json between two sweep runs; here the
  // real check is that the warm call issued no second solve (in-session cache discipline).
  const key = solved[0] ? sparrowCacheKey(solved[0].input, solved[0].options as never) : '-'
  const solvesIssued = `${solved.length}`
  // Three states, not two: a solve happened and the in-session cache absorbed the repeat (`hit`);
  // a solve happened twice (`MISS` — cache discipline broken); or no solve was ever issued because
  // the adapter's own degenerate-geometry guard sent this fabric to the shelf-pack fallback
  // (`fallback`, e.g. a piece whose offset outline collapses). Conflating the last with a miss
  // would flag correct code.
  const warm = solved.length === 0 ? 'fallback' : solvesIssued === '1' ? 'hit' : 'MISS'
  // A sign-convention check is only meaningful if the solver actually rotated something off-axis.
  const exercised = solved.length === 0 ? 'n/a' : [...rotations.keys()].some((degrees) => ((degrees % 180) + 180) % 180 === 90) ? 'yes' : 'no-rot'
  // `solved.length > 1` is the only cache-discipline defect: a repeat solve for identical inputs.
  // Zero solves is the adapter's own fallback, and the sheet audit still grades what it produced.
  const bad = adapter === 'FAIL' || sheetAudit.overlaps > 0 || sheetAudit.outside.length > 0 || sheetAudit.missing.length > 0 || sheet.unplaced.length > 0 || solved.length > 1
  if (bad) failures++
  rows.push([
    `"${estimate.name}"`,
    `${sheet.yards}`,
    `${sheet.placements.length}/${sheet.unplaced.length}`,
    adapter,
    `${sheetAudit.overlaps}/${sheetAudit.gapViolations}/${sheetAudit.outside.length}/${sheetAudit.missing.length}`,
    `${Math.round(coldMs)}/${Math.round(warmMs)}`,
    warm,
    solvesIssued,
    exercised,
    bad ? 'FAIL' : 'ok',
  ])
  details.push({
    fabricId, name: estimate.name, bolt, estimateYards: estimate.yards, yards: sheet.yards,
    placed: sheet.placements.length, unplaced: sheet.unplaced.length,
    coldMs: Math.round(coldMs), warmMs: Math.round(warmMs), warm,
    stripHeight, stripWidth: solution?.strip_width ?? null, instances: instance.items.length,
    clearance: YARD_GAP_CM, options: solved[0]?.options ?? null, cacheKey: key,
    rotations: Object.fromEntries([...rotations].sort((a, b) => a[0] - b[0])),
    sheetAudit: { overlaps: sheetAudit.overlaps, gapViolations: sheetAudit.gapViolations, outside: sheetAudit.outside.length, missing: sheetAudit.missing.length, samples: sheetAudit.samples },
    appAudit: appAudit && { overlaps: appAudit.overlaps, outside: appAudit.outside.length, missing: appAudit.missing.length },
    bakedAudit: bakedAudit && { overlaps: bakedAudit.overlaps, outside: bakedAudit.outside.length, missing: bakedAudit.missing.length },
  })
}

const header = ['fabric', 'yards', 'placed/unpl', 'adapter', 'sheet ov/gap/out/miss', 'ms cold/warm', 'warm', 'solves', '90deg', 'verdict']
const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)))
const line = (cells: string[]) => cells.map((c, i) => c.padEnd(widths[i])).join('  ')
console.log(`${name}: bolt ${bolt} cm, 1 yard = ${YARD_CM} cm, clearance ${YARD_GAP_CM} cm, ${withPieces.length}/${estimates.length} fabric(s)`)
console.log(line(header))
console.log(widths.map((w) => '-'.repeat(w)).join('  '))
for (const row of rows) console.log(line(row))
if (estimates.length > withPieces.length) console.log(`(${estimates.length - withPieces.length} more fabric(s) skipped — pass --all-fabrics)`)
console.log(failures === 0 ? '\nYARD PATH CLEAN' : `\n${failures} FABRIC(S) WITH DEFECTS`)

writeFileSync(`_scratch/yard-${name}.json`, JSON.stringify({ name, bolt, clearance: YARD_GAP_CM, totalMs: Math.round(performance.now() - started), rows, details }, null, 1))
if (failures) process.exitCode = 1

