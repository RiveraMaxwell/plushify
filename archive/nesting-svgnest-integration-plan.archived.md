# SVGnest Nesting Integration — Detailed Plan

Status: proposed (not started)
Date: 2026-09-21
Scope: new lab `sdd-workspace/nesting-lab/` → `app/src/features/print/*`, `app/src/features/size/*`
Reference: `nesting/SVGnest/` (MIT, already cloned), `app/docs/yard-cutting-preview-plan.md`, `app/docs/cutting-preview-copy-expansion-plan.md`

## 1. Problem

Every layout in the app today is **shelf-pack**: sort pieces by largest dimension,
then drop them left-to-right, top-to-bottom into a row that only wraps when the next
piece no longer fits. It runs on **bounding boxes**, never on the real (often concave)
contour, and it never tries more than one arrangement. The result is real waste:

- `createFullPatternLayout` (`printLayout.ts:103`) — free sheet, `targetWidth = max(widest, sqrt(area*1.35))`, rows waste whatever the widest row leaves behind.
- `createPrintLayout` (`printLayout.ts:41`) — paper pages (A4/A3/Letter/Legal) packed the same way; a sub-optimal order can spill onto an extra page.
- `createYardLayout` / `fitYardLayout` (`printLayout.ts:148/181`) — bolt-width sheet, grows yard count until nothing overflows; a wasteful first-fit buys extra yards.
- `fabricEstimatesFromScale` (`sizeMath.ts:85`) — pure area × 1.15 waste factor → `yardsNeeded`, then `computeFittedEstimates` (`forecastBake.ts:16`) re-fits with `fitYardLayout`.

The code even documents its own ceiling: `ponytail: shelf-pack ceiling = wasteful vs true nesting` (`printLayout.ts:146`).

## 2. Goal

Replace shelf-pack with a true **irregular-shape nesting** algorithm (SVGnest, MIT)
for the two places it matters — **fabric forecast / cutting preview** and **printing** —
so fewer yards and fewer pages are used for the same pieces.

Hard constraint from the user: **nothing changes in `/app` until the algorithm has been
proven in an isolated "lab"** that clones the forecast + printing pipeline. Only after
it is validated and the user confirms it "achieves what I want" do we port it in and
delete the lab.

## 3. Current state (what we would replace)

### 3.1 The packing chain

| Stage | Function | File | What it does |
|---|---|---|---|
| Forecast (area) | `fabricEstimatesFromScale` | `sizeMath.ts:85` | per-fabric cut area × (copies+flips) → `lengthCm = area/bolt × 1.15` → `yardsNeeded` |
| Forecast (fit) | `computeFittedEstimates` → `fitYardLayout` | `forecastBake.ts:16` | re-packs and raises `yards` until `unplaced` drains |
| Cutting preview | `CuttingPreview` → `fitYardLayout` | `CuttingPreview.tsx:16` | same packer as the forecast row |
| Full pattern | `createFullPatternLayout` | `printLayout.ts:103` | free sheet for "full pattern" print |
| Paper print | `createPrintLayout` | `printLayout.ts:41` | fixed paper pages + oversized tiling branch |
| Compiler port | `NestingStrategy.nest` | `productionCompiler.ts:14/20` | **already a pluggable seam** → `createFullPatternLayout` |

### 3.2 Piece geometry already in the right shape

`buildPiece` (`printLayout.ts:197`) already produces, per template, a `PrintPiece` whose
`cutPaths` are the **outer contours with seam allowance baked in** (`offsetPolygon(loop, allowance)`),
with `width`/`height` (the bounding box), `directionAngle`/`directionType` (grain), and
`seamPaths` (the seam line, for labels only). For nesting, the **cut contour is the correct
footprint**; the existing `FULL_PATTERN_GAP_CM = 0.5` / `PIECE_GAP_CM = 0.35` between pieces
maps to SVGnest's `spacing` config.

### 3.3 We already own SVGnest's only real dependency

- `clipper-lib@6.4.2` + `@types/clipper-lib` are in `app/package.json` — this is the exact
  Clipper that `nesting/SVGnest/util/clipper.js` wraps.
- `clipperOffset.ts:11` already patches `ClipperLib.Cast_Int64` (the 32-bit `~~` cast
  overflows at scale 1e6 and hangs ClipperOffset). SVGnest uses `clipperScale = 1e7`,
  so **this same fix is mandatory** anywhere the core is ported.
- The app has a worker layer (`src/workers/`, per `app/README.md:24`) for offloading geometry.

## 4. SVGnest: what it is, what it gives, what it costs

`nesting/SVGnest/` is the original Jack Qiao browser demo (MIT). It is an IIFE that
attaches `window.SvgNest` and expects `window.ClipperLib`. Public surface:

- `SvgNest.parsesvg(svgString)` — parse parts from an SVG DOM tree.
- `SvgNest.setbin(element)` — pick one outline as the bin (container).
- `SvgNest.config({ spacing, rotations, populationSize, mutationRate, useHoles, exploreConcave, curveTolerance })`.
- `SvgNest.start(progressCb, displayCb)` — async; `displayCb(placementSvgs, utilization, numPlaced, numParts)` fires on each improved best. Each bin SVG carries `<g transform="translate(x y) rotate(rotation)">` per part.

Algorithm (readme): **No-Fit Polygon** (orbit B around A) + **Inner-Fit Polygon** (part vs
bin), first-fit-decreasing seeding, then a **genetic algorithm** over insertion order +
rotation, NFP-cached for speed. Fitness order: (1) minimize unplaceable, (2) minimize bins,
(3) minimize **width** of placed parts.

Costs we must plan around (see §5):

1. It is **DOM + `parallel.js` worker** bound, not a clean module.
2. It **rotates parts** unless `rotations: 1` — grain danger.
3. Fitness minimizes **width**, but our bolt sheet wants to minimize **length (yards)**.
4. `Math.random()` everywhere → **non-deterministic**.
5. GA + O(n²) NFPs → **seconds**, not the current sub-millisecond shelf-pack.

## 5. Risks & design decisions (resolve in the lab, before /app)

### 5.1 Grain direction vs. rotation — the #1 correctness risk
Plush pieces carry a nap/stretch grain (`PrintPiece.directionAngle`). Rotating a piece to
pack tighter can put the pile or stretch the wrong way on fabric. The current shelf-pack
**never rotates** for nesting. Decision: **`rotations: 1` (no rotation)** for the first
integration, so SVGnest only optimizes placement/order, not orientation. If the lab later
shows a 180° flip is grain-safe, we can revisit (180° preserves the grain *line* but
reverses nap; 90° is never safe for pile fabrics). Confirm in §13.

### 5.2 "Minimize width" ≠ "minimize yards" — axis mapping
SVGnest's third fitness term shrinks the **x** extent. Our bolt sheet is fixed-width
(`boltWidthCm`) and we want the **length** minimized. Fix: **map the yard/length axis to
SVGnest's x axis** in the lab harness (bin = length×bolt as the nest-space x×y, then swap
back when rendering). Equivalently, keep the app's "grow yards until unplaced drains" loop
but call SVGnest per yard count. Decide empirically in the lab; both must agree with
`fitYardLayout`.

### 5.3 Non-determinism (`Math.random`)
`shuffle`, GA `mutate`, `randomWeightedIndividual` all use `Math.random`. Two runs give
different yards. The app's forecast is cached (`getBakedEstimates`). Fix: **seedable PRNG**
injected where SVGnest reads `Math.random`, so a given document + inputs always produce one
deterministic layout.

### 5.4 Synchronous forecast → async nesting
`getBakedEstimates` runs synchronously inside `SizeEditor`'s `useMemo`. SVGnest (NFP × GA)
is seconds-scale. Fix: run nesting in a **web worker** (app has `src/workers/`), make the
forecast row show a "computing…" state, then settle. The lab harness must **measure wall
time vs. piece count** so we can set a budget (e.g. "≤ 40 pieces" runs the GA, above that
falls back to shelf-pack or cuts `populationSize`).

### 5.5 DOM/worker coupling vs. pure core
For the **lab**, keep SVGnest as-is: serialize `PrintPiece.cutPaths` → `<path>`, bin →
`<rect>`, call `parsesvg` + `setbin` + `start`. Cheap to build, proves the result. For the
**port**, prefer extracting the pure core (NFP/IFP + GA + PlacementWorker) onto the app's
`clipper-lib`, reusing the `Cast_Int64` fix, and dropping `svgparser`/`parallel`/DOM. If the
lab shows the SVG-string bridge is fast enough, the first port may keep it behind a worker —
but note it round-trips every contour through DOMParser, so pure-core is the intended end state.

### 5.6 Spacing vs. seam allowance
Seam allowance is already inside each `cutPaths` contour. SVGnest's `spacing` is the
*between-piece* gap. Map `spacing = FULL_PATTERN_GAP_CM` (0.5). Do **not** double-apply the
allowance. The lab must visually confirm adjacent pieces keep a constant gap and never
overlap allowances.

### 5.7 Part-in-part (`useHoles`) stays off
SVGnest can nest small pieces inside the concave holes of large pieces. For plush this risks
a nested piece sitting inside another piece's seam allowance. Keep `useHoles: false` unless
the lab proves it is both safe and meaningfully better.

## 6. Phase 1 — The lab (validate before touching /app)

Location: `sdd-workspace/nesting-lab/` (same convention as `sdd-workspace/fur-clone/`).
It is a **standalone harness**, not a copy of the app. It replicates the *mechanism*, not
the code, exactly as fur-clone did.

### 6.1 What to clone from `/app`
- `buildPiece` geometry → produce, per fabric, the list of `PrintPiece`-equivalent contours
  (`cutPaths` polygons) from a real document. Reuse `clipper-lib` (vendor-routed from
  `app/node_modules`, like fur-clone routes three) and port `offsetClosedPolygon` + the
  `Cast_Int64` fix verbatim.
- The three current packers (`createFullPatternLayout`, `createPrintLayout`, `createYardLayout`)
  reimplemented in the harness as the **baseline** to A/B against.
- The forecast math (`fabricEstimatesFromScale`, `yardsNeeded`) as the baseline forecast.

### 6.2 Harness files
| File | Role |
|---|---|
| `serve.mjs` | dependency-free static host; maps `/svgnest.js`, `/svgparser.js`, `/util/*` straight from `nesting/SVGnest/` (never copies or forks upstream) |
| `index.html` | load a fixture, render baseline vs SVGnest side by side |
| `main.mjs` | SVGnest wiring: `parsesvg` + `setbin` + `config` + `start`, placement rendering |
| `baseline.mjs` | the shelf-pack reimplementations (current behavior) |
| `fixture.mjs` | synthetic shape set (shape-conformance checks only, not the A/B) |
| `labels.mjs` | `nameNestSvg`: map SVGnest's anonymous `<g>` clones back to fixture names via source `id="p<i>"` |
| `export-fixtures.mjs` | **real fixtures**: bundles `app/src/features/print/printLayout.ts` via esbuild and calls the shipped `fitYardLayout` on `test_file/*.riverify` → `fixtures/*.json` |
| `fixtures/*.json` | real cut contours + baseline placements (agumon 24, umbreon 25, miltank 31 instances) |
| `check.mjs` | runnable pure-math checks (baseline packers, fixture sanity, `nameNestSvg`) |
| `REPORT.md` | written after testing: measured numbers, verdict |

### 6.3 The A/B comparison (what "great" means)
For the **same** fixture documents, report side by side:

1. **Fabric forecast / cutting:** yards per fabric (baseline shelf-pack vs SVGnest), sheet
   utilization %, and a visual sheet. Success = SVGnest buys **fewer yards** or equal yards
   at visibly better fill.
2. **Full pattern:** sheet area / utilization %.
3. **Paper print:** page count for each paper size.
4. **Cost:** wall-clock ms vs piece count; determinism (run twice, diff must be zero).

### 6.4 Lab acceptance criteria (gate to Phase 2)
- SVGnest ≤ baseline on every metric (never worse), and strictly better on ≥ 2 of the 3
  real fixtures (small / medium / large piece counts).
- Deterministic (seeded) — identical output across runs.
- No overlap, constant gap, grain preserved (no rotation), oversize pieces handled
  (either still placeable or explicitly "unplaced", never scaled).
- Time budget met (e.g. < 3 s for the large fixture inside a worker).
- User signs off in `REPORT.md`.

## 7. Phase 2 — Port to /app (only after the gate passes)

1. **New module** `app/src/features/print/svgNest.ts` (pure core, seeded PRNG, reuses
   `clipper-lib` + `Cast_Int64` fix). Exposes `nestPieces(pieces, bin, options)` returning
   the same `PrintPlacement[]` shape the renderer already consumes.
2. **Wire the existing seam** — implement `NestingStrategy`:
   `productionCompiler.ts`: `nesting: { nest: (p) => svgNestFullPattern(p) }` (or keep the
   default and make SVGnest opt-in behind the existing strategies param).
3. **Forecast + cutting preview:** replace `fitYardLayout` internals (or add a
   `fitYardLayoutNest`) so `forecastBake.ts` and `CuttingPreview.tsx` both use the nester
   via one shared function — **one counting rule**, same as today's single `fitYardLayout`.
4. **Paper print:** keep the oversized-tiling branch in `createPrintLayout`; route the
   normal-size piece packing through the nester (SVGnest minimizes page count). Tiling of an
   already-packed sheet stays on `sheetTileGrid`/`tileSheetToPages`.
5. **Async/worker + debounce** so the Size panel doesn't block; cache the deterministic
   result like `getBakedEstimates` today.
6. **Fallback:** keep shelf-pack as the degenerate/timeout path (the nester must return
   `unplaced` rather than throw, and a time/placement guard falls back gracefully).

## 8. Phase 3 — Remove the lab

Once Phase 2 is landed and the test suite + a manual A/B confirm parity-or-better:
- delete `sdd-workspace/nesting-lab/` (keep `nesting/SVGnest/` as the upstream reference and
  its `LICENSE.txt` attribution — see `app/THIRD_PARTY_NOTICES.md` / `app/OPEN_SOURCE_AUDIT.md`).
- ensure no `/app` import references the lab or `nesting/` (the ported core lives in `app/src`).
- flip the plan Status to `implemented` and record the verdict here.

## 9. Files to touch

### Lab (Phase 1, all new under `sdd-workspace/nesting-lab/`)
`serve.mjs`, `index.html`, `nest-core.mjs`, `baseline.mjs`, `compare.mjs`/`check.mjs`, `REPORT.md`, plus one or two fixture documents.

### /app (Phase 2)
1. `app/src/features/print/svgNest.ts` — new pure-core nester (seeded PRNG, `clipper-lib`).
2. `app/src/features/print/printLayout.ts` — `fitYardLayout` / `createYardLayout` /
   `createFullPatternLayout` / `createPrintLayout` route through the nester; keep shelf-pack as fallback.
3. `app/src/features/print/productionCompiler.ts` — `NestingStrategy.nest` implementation.
4. `app/src/features/size/forecastBake.ts` — async worker path + deterministic cache.
5. `app/src/features/size/CuttingPreview.tsx` — consume nester result (unchanged `PrintPlacement` contract).
6. `app/src/features/size/SizeEditor.tsx` — "computing…" state while nesting runs.
7. `app/src/workers/` — nest worker + RPC message types.
8. `app/THIRD_PARTY_NOTICES.md` / `OPEN_SOURCE_AUDIT.md` — SVGnest MIT attribution (already cloned; confirm it's recorded).

## 10. Tests & checks

**Lab:** `check.mjs` runs the A/B on the fixtures and fails the run if any gate (§6.4) is
violated. Self-check: seed determinism (two runs byte-identical), no polygon overlap
(pairwise point-in-polygon on placed contours), gap ≥ spacing.

**App (Phase 2):**
- `svgNest` unit tests: NFP/IFP geometry vs hand-computed cases; seeded determinism; empty /
  single-piece / all-oversize inputs; `unplaced` returned, never thrown.
- `printLayout` / `forecastBake` / `CuttingPreview` regression: existing `*.test.ts(x)` must
  still pass; add a case proving the nester result feeds the same `PrintPlacement[]` shape.
- `productionCompiler` strategy test: `svgNest` strategy produces finite placements, and the
  fallback path is exercised on a timeout/degenerate input.
- Manual A/B on a real `.riverify` export before ship.

## 11. Edge cases

- Piece wider/taller than one yard or one paper page → oversized branch / `unplaced`, never scaled (same as today).
- Degenerate contours (self-intersecting, zero-area, collinear) → skip in the nester and keep in `unplaced`; never crash.
- `rotations: 1` means an unplaceable-by-orientation piece must surface as `unplaced`, not be force-rotated.
- Empty fabric / all pieces `includeInPrint=false` → no nesting call, same empty state as today.
- Very high piece count → fall back to shelf-pack or cap `populationSize` (time budget from §5.4).
- `boltWidthCm <= 0` / NaN → clamp to `DEFAULT_FABRIC_WIDTH_CM` (existing behavior).
- Non-finite placement coordinates → reject and fall back (mirrors `compileProduction`'s finite check).

## 12. Milestones / order

1. **Plan** (this doc) — sign off. ✅ agreed
2. **Lab scaffolding** — `serve.mjs` + `index.html` + fixture loader + baseline shelf-pack. ✅ static ids / `data-role` naming done (`labels.mjs`, `nameNestSvg`)
3. **Lab: real fixtures** — `export-fixtures.mjs` runs the shipped `fitYardLayout` on `test_file/agumon|umbreon|miltank.riverify` → real concave `cutPaths`. ✅ **done** (24/25/31 instances, bolt 150 cm; baseline utilization 36.1 / 38.5 / 45.4 %)
4. **Lab: SVGnest wiring** — serialize pieces → `SvgNest`, render both side by side. ✅ wired (width-parity bug fixed: `scrollbar-gutter: stable`)
5. **Lab: metrics + checks** — A/B report on the real fixtures, determinism, no-overlap, timing. ⏳ **next**
6. **Gate review** — user signs off `REPORT.md`.
7. **Port core** — `svgNest.ts` pure core + unit tests.
8. **Port wiring** — forecast/cutting/print + compiler strategy + worker + fallback.
9. **Ship tests + manual A/B** — full suite green, real document parity.
10. **Remove lab** — delete `sdd-workspace/nesting-lab/`, update attribution, flip plan status.

## 13. Confirmations needed

1. **Rotation policy:** hold grain (`rotations: 1`, no rotation) for v1 — correct?
   (A 180° flip is the only candidate later if nap is symmetric.)
2. **Axis mapping:** is minimizing *length* (yards) the only forecast goal, or is
   minimizing *bolt width usage* ever desired too?
3. **Determinism:** seedable PRNG so the forecast is stable across re-opens — acceptable?
4. **Time budget:** is a worker + "computing…" state acceptable in the Size panel, and what's
   the max acceptable wait on the largest document?
5. **Fallback:** keep shelf-pack silently for degenerate/oversize/timeout cases — agreed?
6. ~~**Lab fixtures:** which real documents should seed the lab A/B (small/medium/large)?~~
   **Resolved:** `test_file/agumon.riverify` (24 instances), `umbreon.riverify` (25),
   `miltank.riverify` (31) — all bolt 150 cm, all with real concave contours and zero
   degenerate loops, generated by the shipped `fitYardLayout` via
   `sdd-workspace/nesting-lab/export-fixtures.mjs`.

**Measured baseline (shipped shelf-pack, before any SVGnest):**

| Fixture | Instances | Yards | Bolt (cm) | Cut area (cm²) | Baseline utilization |
|---|---|---|---|---|---|
| agumon | 24 | 4 | 150 | 19 819 | **36.1 %** |
| umbreon | 25 | 3 | 150 | 15 856 | **38.5 %** |
| miltank | 31 | 5 | 150 | 31 131 | **45.4 %** |

Cut area needs only 1.44 / 1.16 / 2.27 yards respectively, so **≥ 2 yards are lost per
document to packing waste** — that is the size of the prize SVGnest is being asked to win.

## 14. Non-goals

- No auto-rotation / grain re-orientation in v1.
- No part-in-part (`useHoles`) nesting in v1.
- No change to seam allowance geometry, label rendering, or the paper-tiling oversized branch.
- No document-schema / persistence / format-version change (this is a pure layout change).
- No removal of `nesting/SVGnest/` (it stays as the upstream reference + license source).



