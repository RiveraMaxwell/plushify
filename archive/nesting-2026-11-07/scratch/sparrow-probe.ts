/**
 * The comparison protocol (`app/docs/sparrow-vs-svgnest-comparison-plan.md` §4) as a harness.
 * Per fixture, per scale, the pre-registered ladder — SVGnest cold then warm, sparrow seeds 1–3
 * @ 30 s then seed 1 @ 120 s — every arm audited, one JSON line per arm into a per-shard results
 * file so parallel shards never interleave. `--report` folds the results into the decision tables
 * and writes `app/docs/sparrow-vs-svgnest-report.md`.
 *
 *   vite-node _scratch/sparrow-probe.ts agumon,latias shardA   # measure a shard
 *   vite-node _scratch/sparrow-probe.ts dragonite H --scale pages   # one scale only (recovery)
 *   vite-node _scratch/sparrow-probe.ts dragonite,latias K --auto-determinism
 *   vite-node _scratch/sparrow-probe.ts --count                 # piece counts only (pre-flight)
 *   vite-node _scratch/sparrow-probe.ts --report                # tables + decision verdict
 *   vite-node _scratch/sparrow-probe.ts <fixtures> FAST --preset fast --sweep   # preset-sweep arm
 *   vite-node _scratch/sparrow-probe.ts <fixtures> ROT --rotate --sweep        # orientation lever
 *   vite-node _scratch/sparrow-probe.ts <fixtures> PAGE --columns 1 --scale pages --sweep  # per-page
 *
 * Node has no browser `Worker`, so both engines take their no-Worker path: SVGnest's serial
 * engine (unchanged — the pool only ever added work) and sparrow driven in-process through the
 * same vendored glue the worker runs. The worker transport itself is S1-verified (production
 * build + `_scratch/sparrow-smoke.mjs`); driving it here keeps the probe on the lab's own mapping
 * (`sparrowSizeRun` / `sparrowPrintRun`) instead of a copy of it. "Warm" is the engine's
 * in-process pair cache (`clearNfpCaches()` between fixtures); IndexedDB (L4) does not exist in
 * Node, which the report states rather than hides.
 */
import { appendFileSync, readFileSync, readdirSync } from 'node:fs'

delete (globalThis as { Worker?: unknown }).Worker
;(globalThis as { self?: unknown }).self = globalThis
// The bridge's logger posts to `globalThis` (a worker-only concern in the app); Node has none.
;(globalThis as { postMessage?: unknown }).postMessage = () => {}

const { parseProjectData } = await import('../app/src/persistence/riverifyArchive')
const { runLab, sparrowBlock, toSparrowInstance } = await import('../app/src/features/lab/runLab')
const { ORDERING_NAMES, clearNfpCaches } = await import('../app/src/features/lab/svgnest/engine')
const { auditLayout } = await import('../app/src/features/lab/audit')
const { BOLT_CM, fabricInstances, templatePieces, toPiece2D, totalArea } = await import('../app/src/features/lab/pieces')
const { PRINT_GAP_CM, SIZE_GAP_CM, SIZE_MARGIN_CM, STACK_COLUMNS, printContext, sliceBlock } = await import('../app/src/features/lab/arms')
const { YARD_CM } = await import('../app/src/features/size/sizeMath')

/** The shape `toPiece2D` returns; named here so the baked-path helper needs no type import. */
type NestPiece = { key: string; points: [number, number][]; loops?: [number, number][][] }
/** A placement at the origin: the rotation is already baked into the polygon. */
type Baked = { key: string; x: number; y: number; bin: number }
// `--threads [n]` measures the threads variant (§13 (7)). Declared before the glue import because
// the import path depends on it; Vite's SSR transform needs a literal either way. The default is
// the studio's Automatic cap (reserve one core, at most three solver threads).
const THREADS = process.argv.includes('--threads')
const THREADS_N = Math.max(1, Number(process.argv[process.argv.indexOf('--threads') + 1]) || 3)
const glue = THREADS
  ? await import('../app/src/features/lab/sparrow/wasm/pkg-threads/sparrow_lab_wasm.js')
  : await import('../app/src/features/lab/sparrow/pkg/sparrow_lab_wasm.js')

type Budget = { seconds: number | null; seed: string }
type Solution = {
  strip_width: number
  layout: { density: number; placed_items: { item_id: number; transformation: { rotation: number; reflected?: boolean; translation: [number, number] } }[] }
  run_time_sec: number
}
type Measurement = {
  fixture: string
  scale: 'yard' | 'pages'
  arm: string
  variant: string
  value: number
  ms: number
  pieces: number
  missing: number
  cut?: number
  overlaps?: number
  outside?: number
  gapViolations?: number
  density?: number
  utilization?: number
  phase?: string
  error?: string
  /** Free-form evidence for a record that is a verdict rather than a measurement. */
  detail?: string
}

const ALL = ['agumon', 'dragonite', 'grovyle', 'latias', 'miltank', 'primarina', 'umbreon']
const argv = process.argv.slice(2)
// `--scale`, `--preset` and `--threads` carry values, so those values must not leak into the
// positional list.
const positional = argv.filter((arg, index) => !arg.startsWith('--') && !['--scale', '--preset', '--threads', '--columns'].includes(argv[index - 1]))
const REPORT = argv.includes('--report')
const COUNT = argv.includes('--count')
const QUICK = argv.includes('--quick')
// `--auto-determinism <fixtures>`: yard scale, no time budget — see the block below the wasm init.
const AUTO_DET = argv.includes('--auto-determinism')
// `--scale yard|pages` measures one half of a fixture — the recovery path after a partial run.
// `--preset standard|fast` — the bridge accepts exactly these two; `solver_config` errors on anything
// else. Fail here, before the wasm init and the fixture parses, so a typo costs nothing.
// The helper matters: `argv[indexOf(flag) + 1]` silently reads `argv[0]` when the flag is absent,
// which turns the fixture list into the flag's value.
const flagValue = (name: string, fallback: string): string => {
  const at = argv.indexOf(name)
  return at >= 0 ? argv[at + 1] ?? fallback : fallback
}
const SCALE = flagValue('--scale', 'both') as 'yard' | 'pages' | 'both'
const PRESET = flagValue('--preset', 'standard')
if (!['standard', 'fast'].includes(PRESET)) throw new Error(`unknown preset "${PRESET}" — the bridge accepts standard|fast`)
// `--rotate` pulls the orientation lever: the engine may use any 90° step instead of the nap-locked
// `[0]` the lab ships. `--columns N` sets the block width in pages, so `--columns 1` is the per-page
// arm. Both are probe-only levers — the app still ships nap-locked at `STACK_COLUMNS`.
const ROTATE = argv.includes('--rotate')
const COLUMNS = Math.max(1, Number(flagValue('--columns', String(STACK_COLUMNS))) || STACK_COLUMNS)
const ORIENTATIONS = ROTATE ? [0, 90, 180, 270] : [0]
// `--sweep`: the preset-comparison mode. 3 seeds @ 30 s, no 120 s arm, no determinism re-run — the
// arms the "does the preset move material?" question does not need. Takes precedence over --quick.
const SWEEP = argv.includes('--sweep')
const fixtures = positional[0] ? positional[0].split(',') : ALL
const shard = positional[1] ?? 'main'
const seeds = QUICK && !SWEEP ? ['1'] : ['1', '2', '3']
const budgets = QUICK || SWEEP ? [30] : [30, 120]
// `--determinism` re-enables the pass under `--sweep`, which otherwise drops it — §13 (2) needs it.
const withDeterminism = !QUICK && (!SWEEP || argv.includes('--determinism'))
// `--sweep` measures only the sparrow arms. The SVGnest baseline is already in the S2 dataset, and
// re-measuring it here would duplicate those records into a new shard — `pick()` in the report takes
// the first match, so a duplicate could silently shadow the S2 numbers.
const withBaseline = !SWEEP
const dataFile = `_scratch/sparrow-data-${shard}.jsonl`
// The `/lab2` defaults, read off LabWorkspace's useState initialisers — the comparison's §3.5.
const TUNING = { simplify: 0, dedupeShapes: true, orderings: ORDERING_NAMES, polishYards: true, persist: true }
const clock = () => new Date().toTimeString().slice(0, 8)
const log = (line: string) => console.log(`${clock()} ${line}`)

const append = (measurement: Measurement) => appendFileSync(dataFile, `${JSON.stringify(measurement)}\n`)

/**
 * Variant tag, preset-suffixed unless standard. Keeps a sweep's arms distinguishable in the JSONL and
 * in `sparrow-summary.cjs`, and keeps the report's `seed1@30` lookups finding only standard runs — so
 * a fast-only dataset cannot silently contaminate the decision tables.
 */
const variantTag = (budget: Budget) => `seed${budget.seed}@${budget.seconds}${PRESET === 'standard' ? '' : `-${PRESET}`}${THREADS ? '-threads' : ''}${ROTATE ? '-rot' : ''}${COLUMNS !== STACK_COLUMNS ? `-c${COLUMNS}` : ''}`
/** Log-label suffix, so a sweep's arms read apart in the run log too. */
const presetTag = PRESET === 'standard' ? '' : ` [${PRESET}]`
const leverTag = `${ROTATE ? ' [rotate]' : ''}${COLUMNS !== STACK_COLUMNS ? ` [${COLUMNS}pg block]` : ''}`

// -------------------------------------------------------------------------------------------
// Pre-flight and reporting are separate modes: counting needs no wasm, and the report must be
// able to run after every shard has finished, in its own process.
// -------------------------------------------------------------------------------------------

if (COUNT || REPORT) {
  if (COUNT) {
    for (const name of ALL) {
      const { project } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
      const fabricId = project.materialPlan.fabrics[0]?.id ?? ''
      const polygons = toPiece2D(fabricInstances(project, fabricId)).polygons
      const templates = templatePieces(project)
      console.log(`${name.padEnd(10)} yard ${String(polygons.length).padStart(4)} pieces · print ${String(templates.length).padStart(3)} templates · paper ${project.productionProfile.paper} · fabric ${fabricId}`)
    }
  } else {
    const { report } = await import('./sparrow-report')
    report(readdirSync('_scratch').filter((file) => /^sparrow-data-.*\.jsonl$/.test(file)).flatMap((file) =>
      readFileSync(`_scratch/${file}`, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line) as Measurement)))
  }
  process.exit(0)
}

const wasmBytes = readFileSync(THREADS ? 'app/src/features/lab/sparrow/wasm/pkg-threads/sparrow_lab_wasm_bg.wasm' : 'app/src/features/lab/sparrow/pkg/sparrow_lab_wasm_bg.wasm')
// In threads mode the wasm instance lives in the runtime worker, not in this process.
if (!THREADS) await glue.default({ module_or_path: wasmBytes })
let threadsRuntime:
  | { threadCount: number; solve: (input: string, seconds: number, seed: string, clearance: number, preset: string) => Promise<{ solution: Solution | null; phase: string }>; close: () => void }
  | undefined
if (THREADS) {
  // §13 (7): rayon only completes a solve when the runtime owns its own worker thread. The studio
  // splits coordinator / runtime / pool across three workers; flattening them onto the main thread
  // deadlocks with the pool fully booted and every thread sitting at 0% CPU.
  const { bootThreadPool } = await import('./threads-coordinator.mjs')
  threadsRuntime = await bootThreadPool(THREADS_N, 'app/src/features/lab/sparrow/wasm/pkg-threads')
  log(`sparrow wasm ready — thread_count ${threadsRuntime.threadCount} (threads variant), shard "${shard}", fixtures ${fixtures.join(', ')}`)
} else {
  log(`sparrow wasm ready — thread_count ${glue.thread_count()}, shard "${shard}", fixtures ${fixtures.join(', ')}`)
}

/**
 * The worker's core: `run()` blocks for the budget; the last feasible layout wins. Serial runs
 * drive the vendored glue in-process; threads runs cross postMessage to the runtime worker.
 */
const solveWasm = async (input: string, budget: Budget, clearance: number): Promise<{ solution: Solution; phase: string }> => {
  if (threadsRuntime) {
    const { solution, phase } = await threadsRuntime.solve(input, budget.seconds, budget.seed, clearance, PRESET)
    if (!solution) throw new Error(`sparrow reported no feasible layout (seed ${budget.seed} @ ${budget.seconds} s)`)
    return { solution, phase }
  }
  let best: Solution | null = null
  let phase = ''
  glue.run(input, budget.seconds, budget.seed, clearance, PRESET, (line: string) => {
    const message = JSON.parse(line)
    if (message.type === 'phase') phase = message.phase
    if (message.type === 'candidate') best = message.solution
  }, () => false)
  if (!best) throw new Error(`sparrow reported no feasible layout (seed ${budget.seed} @ ${budget.seconds} s)`)
  return { solution: best, phase }
}

/**
 * How far apart two same-seed runs landed, as evidence for gate 6. Reported, never gated: sparrow's
 * search loop is not byte-reproducible, so "N of M items moved" is the honest statement of what a
 * re-run costs, and the material comparison is what the gate actually checks.
 */
const placementSpread = (a: Solution, b: Solution): string => {
  const left = a.layout.placed_items
  const right = b.layout.placed_items
  if (left.length !== right.length) return `${left.length} vs ${right.length} items placed`
  const moved = left.filter((item, index) => {
    const other = right[index]
    return item.transformation.rotation !== other.transformation.rotation
      || item.transformation.translation[0] !== other.transformation.translation[0]
      || item.transformation.translation[1] !== other.transformation.translation[1]
  }).length
  return `${moved}/${left.length} items moved`
}

/**
 * `toSparrowInstance` with the orientation lever pulled — the same swap, the same everything else,
 * so the only difference from the shipped arm is `allowed_orientations`.
 */
const instanceWith = (pieces: NestPiece[], stripHeight: number): string => {
  const instance = JSON.parse(toSparrowInstance(pieces, stripHeight)) as { items: { allowed_orientations: number[] }[] }
  for (const item of instance.items) item.allowed_orientations = ORIENTATIONS
  return JSON.stringify(instance)
}

/**
 * Bridge output → lab geometry with the rotation baked into the polygon.
 *
 * `fromSparrowSolution` reads only the translation, which is exactly right while every orientation
 * is 0 and silently wrong the moment the engine rotates: `auditLayout` and `sliceBlock` both derive
 * their geometry from `polygon.points` plus the placement offset, so they would judge the
 * *unrotated* outline and the audit would pass a layout that overlaps on the sheet.
 *
 * So this bakes `R·q + T` into the piece's own points and places it at the origin. The instance
 * swaps each point to `(y, x)` — a strip's fixed axis is its height — so the rotation happens in
 * that frame and the sheet point is the transpose of the engine point:
 * `sx = y·sinθ + x·cosθ + across`, `sy = y·cosθ − x·sinθ + along`. At θ = 0 that is
 * `(x + across, y + along)`, which is precisely what `fromSparrowSolution` returns — so a `[0]`
 * run through this path is arithmetically the S3 measurement, and reproduces it as a regression
 * check rather than as a claim.
 */
const baked = (pieces: NestPiece[], solution: Solution): { pieces: NestPiece[]; placements: Baked[]; missing: string[] } => {
  const placed: NestPiece[] = []
  const placements: Baked[] = []
  for (const item of solution.layout.placed_items) {
    const piece = pieces[item.item_id]
    if (!piece) continue
    if (item.transformation.reflected) throw new Error('bridge reported a reflection; the lab ships reflection_axes: []')
    const radians = (item.transformation.rotation * Math.PI) / 180
    const cos = Math.cos(radians), sin = Math.sin(radians)
    const [along, across] = item.transformation.translation
    placed.push({
      key: piece.key,
      loops: piece.loops,
      points: piece.points.map(([x, y]) => [y * sin + x * cos + across, y * cos - x * sin + along] as [number, number]),
    })
    placements.push({ key: piece.key, x: 0, y: 0, bin: 0 })
  }
  const keys = new Set(placements.map((placement) => placement.key))
  const unplaced = pieces.filter((piece) => !keys.has(piece.key))
  // Unplaced pieces stay in the set so `auditLayout`'s own `missing` list is the real one.
  return { pieces: [...placed, ...unplaced], placements, missing: unplaced.map((piece) => piece.key) }
}

/**
 * The pre-registered ladder for one scale: seeds × 30 s, then seed 1 @ 120 s — the other seeds at
 * 120 s only when 120 disagrees with 30 (§4) — then the determinism re-run of seed 1 @ 30 s.
 * `solve` measures one budget end to end and appends its own record; it returns null on failure.
 */
const ladder = async (label: string, fixture: string, scale: 'yard' | 'pages', solve: (budget: Budget) => Promise<{ measurement: Measurement; solution: Solution } | null>) => {
  const at30: number[] = []
  let first: { measurement: Measurement; solution: Solution } | null = null
  for (const seed of seeds) {
    const run = await solve({ seconds: 30, seed })
    if (!run) continue
    append(run.measurement)
    at30.push(run.measurement.value)
    first ??= run
    log(`${label} seed ${seed} @ 30 s → ${run.measurement.value}${run.measurement.cut !== undefined ? ` (cut ${run.measurement.cut})` : ''} in ${(run.measurement.ms / 1000).toFixed(1)} s`)
  }
  if (budgets.includes(120)) {
    const long = await solve({ seconds: 120, seed: '1' })
    if (long) {
      append(long.measurement)
      log(`${label} seed 1 @ 120 s → ${long.measurement.value}${long.measurement.cut !== undefined ? ` (cut ${long.measurement.cut})` : ''} in ${(long.measurement.ms / 1000).toFixed(1)} s`)
    }
    if (long && seeds.length > 1 && long.measurement.value !== at30[0]) {
      for (const seed of seeds.slice(1)) {
        const run = await solve({ seconds: 120, seed })
        if (run) {
          append(run.measurement)
          log(`${label} seed ${seed} @ 120 s → ${run.measurement.value} in ${(run.measurement.ms / 1000).toFixed(1)} s`)
        }
      }
    }
  }
  if (withDeterminism && first) {
    // The re-run's own record is not kept: it would duplicate seed 1 @ 30 s. Only the verdict is.
    // Gate 6 is recalibrated (§10): sparrow's search loop is not byte-reproducible, so the gate is
    // *material* identity — same yards/pages, same missing, same cut, audit clean — and the
    // placement spread rides along as evidence, not as a gate. Byte-identical is the production bar.
    const again = await solve({ seconds: 30, seed: '1' })
    const material = !!again
      && again.measurement.value === at30[0]
      && again.measurement.missing === first.measurement.missing
      && again.measurement.cut === first.measurement.cut
    const clean = !!again
      && (again.measurement.overlaps ?? 0) === 0
      && (again.measurement.outside ?? 0) === 0
      && (again.measurement.gapViolations ?? 0) === 0
    const spread = again ? placementSpread(first.solution, again.solution) : null
    const same = material && clean
    log(`${label} determinism (seed 1 @ 30 s, twice): ${same ? 'material identical' : 'DIFFERENT'}${spread ? ` · placement ${spread}` : ''}`)
    append({ fixture, scale, arm: 'sparrow', variant: 'determinism', value: same ? 1 : 0, ms: again?.measurement.ms ?? 0, pieces: 0, missing: 0, detail: again ? `material ${again.measurement.value} vs ${at30[0]}${spread ? ` · placement ${spread}` : ''}` : 'no re-run' })
  }
}

/**
 * The determinism question the budgeted ladder cannot answer. With `seconds: null` the bridge
 * arms no deadline (`WebTerminator.timed` is false, so `BasicTerminator.timeout` stays `None`)
 * and the stop is the separator's failure limits — iteration-counted, not clocked. If that is
 * deterministic, the §2 gate failure is a property of the *budget*, not of the engine. Yard
 * scale only: the mechanism is scale-independent, and this is a diagnostic, not a protocol arm.
 */
if (AUTO_DET) {
  for (const name of fixtures) {
    try {
      const { project } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
      const fabricId = project.materialPlan.fabrics[0]?.id ?? ''
      const polygons = toPiece2D(fabricInstances(project, fabricId)).polygons
      const instance = toSparrowInstance(polygons, BOLT_CM - SIZE_MARGIN_CM * 2, [0])
      const runs: Solution[] = []
      for (const attempt of [1, 2]) {
        const startedAt = performance.now()
        const { solution, phase } = await solveWasm(instance, { seconds: null, seed: '1' }, SIZE_GAP_CM)
        runs.push(solution)
        log(`${name} yard sparrow no-budget run ${attempt} → strip ${solution.strip_width.toFixed(1)} cm, phase ${phase}, ${((performance.now() - startedAt) / 1000).toFixed(1)} s`)
      }
      // Gate 6 recalibrated (§10): material identity, with the placement spread as evidence. The
      // audit is gate 5's job and is green on every ladder arm; this block is the diagnostic that
      // answers "is it only the budget", so material + spread is the right scope for it.
      const strips = runs.map((run) => Number(run.strip_width.toFixed(3)))
      const identical = strips[0] === strips[1]
      const spread = placementSpread(runs[0], runs[1])
      log(`${name} yard sparrow no-budget determinism (seed 1, twice): ${identical ? 'material identical' : 'DIFFERENT'} · placement ${spread}`)
      append({ fixture: name, scale: 'yard', arm: 'sparrow', variant: 'determinism-auto', value: identical ? 1 : 0, ms: 0, pieces: polygons.length, missing: 0, detail: `strips ${strips[0]} vs ${strips[1]} cm · placement ${spread}` })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      log(`${name} yard sparrow no-budget FAILED: ${message}`)
      append({ fixture: name, scale: 'yard', arm: 'sparrow', variant: 'determinism-auto', value: -1, ms: 0, pieces: 0, missing: -1, error: message })
    }
  }
  process.exit(0)
}

for (const name of fixtures) {
  clearNfpCaches()
  const started = performance.now()
  const { project } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
  const fabricId = project.materialPlan.fabrics[0]?.id ?? ''
  const paper = project.productionProfile.paper
  const context = printContext(project, paper)
  const polygons = toPiece2D(fabricInstances(project, fabricId)).polygons
  const templates = templatePieces(project)
  const templatePolygons = toPiece2D(templates).polygons
  log(`${name}: ${polygons.length} yard pieces, ${templates.length} templates, paper ${paper}`)

  // ---- Yard scale: SVGnest cold (caches cleared above) then warm (the engine's in-process pair
  // line), then the sparrow ladder on a strip of the bolt's usable width.
  for (const warm of (SCALE === 'pages' || !withBaseline ? [] : [false, true]) as boolean[]) {
    const run = await runLab(project, { fabricId, paper, columns: COLUMNS, svgNest: true, sparrow: false, scope: 'size', tuning: TUNING }, () => {}, () => {})
    if (!warm) for (const arm of run.size.slice(0, 2)) append({
      fixture: name, scale: 'yard', arm: arm.arm, variant: 'baseline', value: arm.yards, ms: arm.ms, pieces: polygons.length,
      missing: arm.unplaced.length, overlaps: arm.audit.overlaps, outside: arm.audit.outside.length, gapViolations: arm.audit.gapViolations,
    })
    const arm = run.size[2]
    append({
      fixture: name, scale: 'yard', arm: arm.arm, variant: warm ? 'warm' : 'cold', value: arm.yards, ms: arm.ms, pieces: polygons.length,
      missing: arm.unplaced.length, overlaps: arm.audit.overlaps, outside: arm.audit.outside.length, gapViolations: arm.audit.gapViolations,
    })
    log(`${name} yard ${arm.arm} ${warm ? 'warm' : 'cold'} → ${arm.yards} yd in ${(arm.ms / 1000).toFixed(1)} s`)
  }
  const usable = BOLT_CM - SIZE_MARGIN_CM * 2
  const yardInstance = instanceWith(polygons, usable)
  const yardSolve = async (budget: Budget) => {
    const startedAt = performance.now()
    const { solution, phase } = await solveWasm(yardInstance, budget, SIZE_GAP_CM)
    // `sparrowSizeRun`'s arithmetic, minus the transport: yards come off `strip_width` directly, and
    // the audit sees the baked geometry. Same numbers at `ORIENTATIONS = [0]`.
    const yards = Math.max(1, Math.ceil((solution.strip_width + SIZE_MARGIN_CM * 2) / YARD_CM))
    const { pieces: bakedPieces, placements, missing } = baked(polygons, solution)
    const audit = auditLayout({
      pieces: bakedPieces,
      placements: placements.map((placement) => ({ ...placement, x: SIZE_MARGIN_CM, y: SIZE_MARGIN_CM })),
      gap: SIZE_GAP_CM, width: BOLT_CM, height: yards * YARD_CM,
    })
    return {
      measurement: {
        fixture: name, scale: 'yard', arm: 'sparrow', variant: variantTag(budget), value: yards, ms: performance.now() - startedAt,
        pieces: polygons.length, missing: missing.length, overlaps: audit.overlaps, outside: audit.outside.length, gapViolations: audit.gapViolations,
        density: solution.layout.density,
        utilization: totalArea(polygons) / (usable * solution.strip_width), phase,
      } satisfies Measurement,
      solution,
    }
  }
  if (SCALE !== 'pages') await ladder(`${name} yard sparrow${presetTag}${leverTag}`, name, 'yard', (budget) => {
    try { return yardSolve(budget) } catch (error) {
      append({ fixture: name, scale: 'yard', arm: 'sparrow', variant: variantTag(budget), value: -1, ms: 0, pieces: polygons.length, missing: -1, error: error instanceof Error ? error.message : String(error) })
      log(`${name} yard sparrow seed ${budget.seed} @ ${budget.seconds} s FAILED: ${error instanceof Error ? error.message : error}`)
      return null
    }
  })

  // ---- Page scale: the block arm on both engines, same clamped width (`blockColumnsFor`).
  for (const warm of (SCALE === 'yard' || !withBaseline ? [] : [false, true]) as boolean[]) {
    const run = await runLab(project, { fabricId, paper, columns: COLUMNS, svgNest: true, sparrow: false, scope: 'print', tuning: TUNING }, () => {}, () => {})
    if (!warm) for (const arm of run.print.slice(0, 2)) append({
      fixture: name, scale: 'pages', arm: arm.arm, variant: 'baseline', value: arm.pages, ms: arm.ms, pieces: templates.length,
      missing: arm.missing ?? arm.audit?.missing.length ?? 0, cut: arm.cut, overlaps: arm.audit?.overlaps,
    })
    const arm = run.print[2]
    const audit = auditLayout({ pieces: templatePolygons, placements: arm.placements, gap: PRINT_GAP_CM, width: context.width, height: context.height })
    append({
      fixture: name, scale: 'pages', arm: 'svgnest-stack', variant: warm ? 'warm' : 'cold', value: arm.pages, ms: arm.ms,
      pieces: templates.length, missing: arm.missing ?? 0, cut: arm.cut, overlaps: audit.overlaps,
    })
    log(`${name} pages ${arm.arm} ${warm ? 'warm' : 'cold'} → ${arm.pages} pages (cut ${arm.cut ?? 0}) in ${(arm.ms / 1000).toFixed(1)} s`)
  }
  const block = sparrowBlock(templates, context, COLUMNS)
  log(`${name} pages block ${block.blockColumns} page(s) wide (${block.sheetWidth.toFixed(0)} cm strip)`)
  const pagesSolve = async (budget: Budget) => {
    const startedAt = performance.now()
    const { solution, phase } = await solveWasm(instanceWith(block.polygons, block.sheetWidth), budget, PRINT_GAP_CM)
    // `sparrowPrintRun`'s arithmetic, minus the transport — and with the rotation baked in, so
    // `sliceBlock`'s bounding boxes are the placed shape's, not the unrotated piece's.
    const { pieces: bakedPieces, placements, missing } = baked(block.polygons, solution)
    const sliced = sliceBlock(placements, bakedPieces, { ...context, columns: block.blockColumns, usedHeight: solution.strip_width })
    // The block's own rect, not a page's: a piece a seam cuts legitimately hangs outside its page,
    // but nothing may hang outside the block the strip filled — an out-of-block piece is the
    // transposition bug's signature, and the per-page audit cannot see it.
    const bounds = auditLayout({ pieces: bakedPieces, placements, gap: PRINT_GAP_CM, width: block.sheetWidth, height: solution.strip_width })
    return {
      measurement: {
        fixture: name, scale: 'pages', arm: 'sparrow', variant: variantTag(budget), value: sliced.cells, ms: performance.now() - startedAt,
        pieces: block.polygons.length + block.skipped.length, missing: missing.length + block.skipped.length, cut: sliced.cut,
        overlaps: bounds.overlaps, outside: bounds.outside.length, gapViolations: bounds.gapViolations,
        density: solution.layout.density, utilization: totalArea(block.polygons) / (block.sheetWidth * solution.strip_width), phase,
      } satisfies Measurement,
      solution,
    }
  }
  if (SCALE !== 'yard') await ladder(`${name} pages sparrow${presetTag}${leverTag}`, name, 'pages', (budget) => {
    try { return pagesSolve(budget) } catch (error) {
      append({ fixture: name, scale: 'pages', arm: 'sparrow', variant: variantTag(budget), value: -1, ms: 0, pieces: templates.length, missing: -1, error: error instanceof Error ? error.message : String(error) })
      log(`${name} pages sparrow seed ${budget.seed} @ ${budget.seconds} s FAILED: ${error instanceof Error ? error.message : error}`)
      return null
    }
  })

  log(`[${fixtures.indexOf(name) + 1}/${fixtures.length}] ${name} done in ${((performance.now() - started) / 1000).toFixed(1)} s`)
}
log(`ok - shard "${shard}" finished ${fixtures.length} document(s)`)



