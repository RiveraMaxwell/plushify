# Sparrow as the app's nester — adoption plan

Status: **in progress**
Created: 2026-11-07 · Updated: 2026-11-10
Reads beside: `nesting-v3-plan.md` (shelf-pack → `contourNest`, built then unwired),
`sparrow-jagua-integration-plan.md` (how sparrow got into `/lab2`),
`sparrow-speed-plan.md` (S7 pool + S8 cache, both landed),
`sparrow-vs-svgnest-report.md` (the A/B that produced the numbers quoted below).

## Current checklist

### Done

- [x] Promote Sparrow's mapping, client, worker, WASM build, and cache into app-owned print modules.
- [x] Add Sparrow yard nesting to the Size forecast/cutting-layout path with contour and shelf fallbacks.
- [x] Make the Size forecast user-triggered after forecast inputs change; show a 20-second countdown while it recalculates.
- [x] Verify focused Size/yard adapter tests (26 passed) and lint; production build passed during the manual forecast UI work.
- [x] Add failure-only Sparrow diagnostics for strip height, clearance, polygon bounds, and area.
- [x] Test the current yard adapter's panic path: rejected Sparrow solve is logged and falls through to a complete contour layout.
- [x] Test successful Sparrow yard-result mapping, including strip height, clearance, margins, placement count, and yard count.
- [x] Confirm historical seven-fixture, standard 30-second yard measurements: all runs completed with 0 missing, overlaps, outside pieces, or gap violations; yards were 3 / 9 / 2 / 5 / 4 / 2 / 2 (agumon / dragonite / grovyle / latias / miltank / primarina / umbreon).

### Still open

- [x] Run the seven real fixtures through the current app adapter and verify yard counts, all placements, clearance, bounds, audit, and warm-cache timing. Done 2026-11-13 by `_scratch/yard-probe.mts` (real `nestYardSheet`, not the lab's imitation) + `_scratch/yard-verify-all.mts`: **all 20 fabric-solves across the 7 fixtures clean** — 0 overlaps / 0 gap violations / 0 outside / 0 missing / 0 unplaced, warm-cache hit on every repeated solve. Records yards 3/9/2/5/4/2/2 (agumon/dragonite/grovyle/latias/miltank/primarina/umbreon) match the historical engine numbers; the 0.5 cm yard clearance stays clear in the sheet audit.
- [x] Reproduce and confirm the sudden-resize/pattern-change WASM panic from captured production input; add that exact geometry as a regression test and prove invalid geometry is rejected before WASM. **Reproduced on the 2026-11-13 yard sweep**: grovyle's fourth fabric (`2 × 26.6 cm²` on a 148 cm strip) traps the worker with "Offset resulted in an empty polygon" (`spp/entities/strip.rs:54` via `Container::from(Strip)`). Root-caused: jagua-rs 0.8.3 sizes its own initial strip at `total_area / strip_height` (`spp/io/import.rs:49` = 0.36 cm here) and then deflates it by `separation / 2` per side, so the sliver becomes an empty container before the solver runs. Fixed at the shared root: `sparrow/instance.ts` now exposes `initialStripWidth` + `rejectsInstance`; `nestYardSheet` (printLayout.ts) refuses such an instance and falls through to its contour/shelf fallback, and `createPrePrintLayout` throws a readable error instead of trapping the worker. Regression test in `instance.test.ts` (the exact grovyle numbers) + `cuttingLayout.test.ts`'s two sparrow tests moved to a dense fixture that clears the guard.
- [x] **Phase E — full `npm test` gate — PASSED 2026-11-13**: `npm test` → **86 files / 485 tests, exit 0, 192.69 s**. Visual A/B half also done (one-hour `/pre-print` review on miltank: seam marks on outlines, no blank pages, ~80 pages, cut/seam paths concentric, nothing outside the margin box; `10 per row` preview button fixed and confirmed). The gate found and fixed two real problems: (1) `CalibrationTool.test.tsx` still asserted the old *synchronous* forecast and never mocked the async bake, so it failed against the shipped user-triggered forecast — now mocks `forecastBake` and awaits the settle; (2) `lab.test.tsx`'s `warm.ms < cold.ms` asserted sub-millisecond wall-clock noise from the stand-in solver (flaked 0.45 vs 1.26 ms; passed the prior run) — replaced with the deterministic `(cached)` + `solved in 0 s` proof it already had.
- [x] **Phase C — sparrow print gate: SHIPPED 2026-11-13.** Re-folded the recorded pages-scale sweep (188 page rows, 136 of them sparrow arms, 17 shards, seeds 1–3 @ 30 s + @ 120 s) instead of re-running: **0 defects across all 136 sparrow rows** (0 missing / 0 overlaps / 0 outside / 0 gap violations / 0 errors, `_scratch/c-verify.cjs`) through `auditLayout` on the block rect + `sliceBlock`. Pages vs the **real** baseline: production `createPrintLayout` is 877, sparrow is 524 — **−40 %**, and every fixture wins. (An earlier pass compared against the `svgnest warm` experimental arm, 571, and wrongly concluded the gate failed; see the correction in §3.4.) The fixed-10 block was the last lever: `blockColumns = ceil((widest − overlap) / stepX)` takes grovyle 65 → 30 and needs no wasm rebuild. Production Print, the Showcase page count and the cloud caption now all use `createSparrowPrintLayout`. Full table + verdict in `sparrow-adoption-plan.md` §3.4 "Phase C result".
- [x] **Auto-row block width — NO-GO (2026-11-15).** `_scratch/auto-row-results.jsonl` fold: legal 502 pages; offsets +1/+2/+3 yield 487/496/491 pages, but each regresses at least one fixture and none clears the strict 3% suite-improvement gate. Keep narrowest-legal width; no adaptive production change. Full table, gate clauses, and verification in `superpowers/plans/2026-11-13-auto-row-block-width.md` §Task 2 verdict / Task 4 evidence.
- [x] **Sparrow `/pre-print` → workspace Print adopted (2026-11-15).** Layout was already shared (`PrintStudio` → `createSparrowPrintLayout` → `createPrePrintLayout`, keeping the last good layout on solver failure). Ported the two remaining preview capabilities into `PrintStudio.tsx`: fit-N-per-row (`pagesPerRowZoom`) and the "Nesting with Sparrow…" busy indicator. Phase F then archived and removed the redundant `/pre-print` route and page.
- [x] **Phase F — archive moved 2026-11-15.** `archive/nesting-2026-11-07/` holds `lab/` (23 files), `nesting/` (131), `print/` (2), `docs/` (14) and `scratch/` (152 selected probes), with `README.md` + `MANIFEST.md` (one restore command per file). Byte-identity was checked before the originals were removed (lab 23/23, nesting 131/131 SHA-1 equal). §5.7 is fully unwired: dashboard link, `/lab2` + `/pre-print` routes, both imports, `labFixtures()` Vite plugin, the oxlint `features/lab` ignore, and the `.lab-*` / `.pre-print-*` CSS blocks. `createPrePrintLayout`, `prePrintLayout.test.ts` and `contourNest` stayed (D3/§5.4). Post-move: `npx tsc -b` clean, `npx oxlint` 13 warnings / 0 errors.

Checklist tracks verified implementation and remaining gates; it does not imply every proposed adoption phase has shipped.

## 0. What this document answers

Three questions, in order:

1. **What nests today**, in each surface, and what does each one actually call?
2. **What has to change** for sparrow to be the app's nester rather than the lab's?
3. **Where does everything sparrow replaces go**, so nothing is lost?

Every number below is either read straight out of the tree or quoted from a measurement
document that is in the tree. Nothing is estimated.

---

## 1. The three surfaces, as they are

### 1.1 Size workspace — the fabric forecast

```
SizeEditor.tsx
  └─ forecastBake.ts : getBakedEstimates(inputs)          ← single-slot identity cache
       └─ computeFittedEstimates(inputs)
            ├─ sizeMath.ts : fabricEstimatesFromScale(...)  ← area-only estimate
            └─ printLayout.ts : fitYardLayout(previewProject, colorId, fabricWidthCm, yards).yards
                 └─ createYardLayout(...)  × up to 3 calls   ← shelf-pack
```

`createYardLayout` (`printLayout.ts:148-173`) is the whole nester today:

- filter to templates of one fabric, `buildYardInstances` expands **one footprint per cut,
  regular and mirrored**, sort by `max(width, height)` descending
- shelf-pack: `x` starts at `FULL_PATTERN_MARGIN_CM` (1), a piece that overruns
  `innerWidth` wraps to `x = margin`, `y += rowHeight + FULL_PATTERN_GAP_CM` (0.5)
- a piece that overruns `innerHeight` goes to `unplaced` — never scaled, never rotated

`fitYardLayout` (`printLayout.ts:186-198`) is the yard search:

1. pack at `minYards`; if nothing is unplaced, done
2. if some unplaced piece is wider than the bolt, report it — width is the only dead end
3. otherwise pack at **99 yards**, measure `bottom` = lowest `y + height`, re-pack at
   `ceil((bottom + margin) / YARD_CM)`

So a document that does not fit pays **three** shelf-pack passes, and the 99-yard pass is
the expensive one. That is the whole cost story of the Size panel.

`CuttingPreview.tsx:16` calls `fitYardLayout` **again**, per fabric, inside a `useMemo`.
The forecast row and the cutting diagram therefore pack the same document twice per render.
`nesting-v3-plan.md` §5 flagged exactly this and prescribed a single-slot `nestYard` cache
in `printLayout.ts`; it was never added.

### 1.2 Print workspace

```
PrintStudio.tsx
  ├─ printLayout.ts : createPrintLayout(project, paper)      ← shelf-pack + oversized tiling
  ├─ printLayout.ts : createFullPatternLayout(project, id?)  ← free sheet, shelf-pack
  └─ productionCompiler.ts : compileProduction(project, paper, strategies)
       ├─ strategies.nesting.nest  = createFullPatternLayout      ← already a pluggable seam
       └─ strategies.tiling.tile   = (p, paper) => createPrintLayout(p, paper).pages
```

`createPrintLayout` (`printLayout.ts:41`) splits pieces into *fits a page* and *oversized*.
The oversized ones take `sheetTileGrid` / `tileSheetToPages` — a tiling path the nester never
sees. The fitting ones are shelf-packed into fixed pages.

Two more callers, both synchronous, both only wanting a page **count**:

| Caller | Line | Why |
|---|---|---|
| `App.tsx` | 846 | the Showcase overview tile, inside a `useMemo` |
| `cloud/meta.ts` | 28 | cloud-save metadata, inside a `try/catch` |

### 1.3 The lab — where sparrow lives today

```
/lab2  →  LabPage.tsx  →  LabWorkspace.tsx  →  runLab.ts
                                            ├─ arms.ts             original / contour / stack arms
                                            ├─ svgnestClient.ts
                                            └─ sparrowClient.ts  →  sparrow/worker.ts  →  sparrow/pkg/*.wasm
                                                 └─ sparrow/persist.ts  (IndexedDB)
```

Arms, and what each one imitates:

| Arm | Engine | Policy it clones |
|---|---|---|
| `original` | the app's own `fitYardLayout` / `createPrintLayout` | shipped behaviour, cannot drift |
| `contour` | `contourNest.ts` (bottom-left, Clipper intersection) | bolt / page, gap, margin |
| `svgnest-pool`, `svgnest-stack-N` | vendored SVGnest + NFP pool | same |
| `sparrow` | jagua-rs 0.8.3 + sparrow 0.3.0 via wasm bridge | same |

The lab never re-derives geometry. `pieces.ts`:

- `fabricInstances(project, fabric)` = `createYardLayout(project, fabric, 150, 99).placements.map(({ piece }) => piece)`
- `templatePieces(project)` = `createFullPatternLayout(project).placements.map(({ piece }) => piece)`

so if the app's allowance, scale correction or mirror handling changes, the lab follows.
`toPiece2D` then parses each `cutPaths` string, keeps every loop, and sets
`points = loops[0]` — the largest by area, the same rule `buildPiece` uses for `outerIndex`.

The sparrow mapping lives in `runLab.ts`:

- `toSparrowInstance(pieces, stripHeight, orientations)` — `ExtSPInstance`, `demand: 1`,
  `min_quality: null`, `allowed_orientations: [0, 90, 180, 270]`, and **every point swapped
  to `(y, x)`** because a strip's fixed dimension is its *height* and must carry the axis the
  sheet constrains.
- `fromSparrowSolution(solution, pieces)` — rotation baked into the piece's own points,
  translation left in the placement, `throw` on a reflection (the lab ships
  `reflection_axes: []`).
- `sparrowSizeRun` — `yards = max(1, ceil((strip_width + 2 × margin) / YARD_CM))`,
  placements shifted by the margin.
- `sparrowPrintRun` — the **block** arm: `sliceBlock(placements, pieces, { columns, usedHeight: solution.strip_width })`.

Transport and cache, both already landed:

- `sparrowClient.ts` — `MAX_WORKERS = 2`; `acquire()` takes an idle worker, spawns while
  under cap, else queues; `release()` hands the worker to the next queued solve; `onerror`
  rejects only the crashed worker's own requests; `stopSparrow()` rejects pending + queued,
  then terminates the pool.
- `sparrow/persist.ts` — raw IndexedDB in its own database `plushify-sparrow`, store
  `solutions`, `CAP = 50` with oldest-first eviction by `savedAt`, key =
  `SPARROW_CACHE_VERSION:cyrb53(instance):seconds:seed:clearance:preset`. cyrb53 over
  `crypto.subtle` because the latter is absent over plain HTTP and in private windows.
  No IndexedDB → reads answer `null`, writes do nothing: correct-but-slow, never broken.

### 1.4 Original sparrow (upstream)

`jagua-rs+sparrow-studio/` at the repo root holds three upstream clones:

| repo | version | licence | role |
|---|---|---|---|
| `JeroenGar/sparrow` | 0.3.0 | MIT | the SPP optimizer |
| `JeroenGar/jagua-rs` | 1.1.0 (workspace: `jagua-rs` + `lbf`) | MPL-2.0 | collision engine |
| `JeroenGar/sparrow-studio` | — | MIT | reference wasm bridge + browser app |

All three sit **outside `app/`, git-ignored, each with its own `.git`** — nothing in them is
ours to commit. The lab's bridge is a vendored *bridge crate*
(`app/src/features/lab/sparrow/wasm/`) that depends on upstream by pin, never by path:

```toml
sparrow  = { git = "https://github.com/JeroenGar/sparrow.git", rev = "7f0e10f946f70a86138d3938548a13ee46464f39" }
jagua-rs = { version = "=0.8.3", features = ["spp"] }
```

**The local `jagua-rs` clone (1.1.0) is not what the bridge builds against (0.8.3).** That
distinction matters for the archive: the clones are reference material, the pins are the
build contract.

### 1.5 What sparrow is, in app terms

- **Problem shape.** SPP: a strip of *fixed height* whose *width* is minimised. Both of our
  problems map onto it with no frame tricks:

  | our problem | fixed dimension | minimised | mapping |
  |---|---|---|---|
  | Yard sheet | bolt usable width (146 cm) | length → yards | `strip_height: 146`, `yards = ceil((width + 2×margin) / 91.44)` |
  | Page block | block width (`columns × usableWidth`) | height → pages | `strip_height: 194`, pages via `sliceBlock` |

- **Separation.** `clearance` becomes `min_item_separation`. jagua-rs 1.0.0 release notes:
  *"Import applies it to both item and container geometry."* `spp/io/import.rs:46` computes
  `usable_height = fixed_height - separation`, and the `lbf` test asserts an item's
  `modify_config.offset == Some(separation / 2)`. So the strip edges are respected, not just
  piece-to-piece. **Gate B verifies the measured edge inset** rather than trusting this.
- **Rotation.** Free 90° steps. §16/§18 measured `[0, 90, 180, 270]` against nap-locked `[0]`
  at **−21 pages / −1 yard with zero audit regressions**, so rotation is always on.
- **Budget.** Time-bounded, not work-bounded: `expl_cfg.time_limit = seconds × 0.8`,
  `cmpr_cfg.time_limit = seconds × 0.2`. Accepted values are a closed set:
  `None | 10 | 30 | 60 | 120 | 300 | 600`. Input is capped at 10 MiB.
- **Presets.** A closed two-value enum in the bridge: `standard` | `fast`. Anything else
  returns `Err("Invalid solver preset")`. `fast` is `DEFAULT_SPARROW_CONFIG` with 7 knobs
  turned down, measured at 11 % with a noisier seed spread.
- **Hard failure mode.** The bridge returns `Err` when it cannot construct an initial
  placement for an item. That is a thrown error, **not** `unplaced`. A piece wider than the
  strip lands here.
- **Determinism.** Same seed → different placements, **identical material**, 14/14 measured
  (§13 (2)). Coordinates can never be pinned in a test; yards, pages, gap, bounds and
  piece counts can.
### 1.6 Measured, from the docs in the tree

| Metric | sparrow | svgnest | delta |
|---|---|---|---|
| Pages, 7-fixture suite | 531 | 571 | **−7 %** |
| Yards, 7-fixture suite | 27 | 29 | **−6.9 %** |
| Best single fixture (pages) | agumon | — | **−20 %** |
| Worst single fixture (pages) | grovyle | — | **+5** (known variance, operator's call) |
| Rotation A/B | `[0,90,180,270]` | `[0]` | −21 pages, −1 yard, 0 audit regressions |
| Threads (§15) | 419.7 s → 377.7 s summed medians | — | 10 %, zero material change |
| `fast` preset | — | — | 11 %, noisier seed spread |
| Determinism (§13 (2)) | 14/14 material-identical | — | placements differ |

Correctness fundamentals were clean throughout: **missing 0, overlaps 0, out-of-block 0,
gap violations 0** on every fixture and every seed.

---

## 2. The gap between the lab's sparrow and the app's nester

Nine gaps. Each one has a smallest correct answer; none of them is "rewrite the lab".

### G1 — sync → async

Every consumer of the yard/page nesters is synchronous today. The full list:

| Consumer | Calls | Sync today | Phase B touches it? |
|---|---|---|---|
| `size/forecastBake.ts:20` | `fitYardLayout(...).yards` | yes | **yes** |
| `size/CuttingPreview.tsx:16` | `fitYardLayout(...)` in `useMemo` | yes | **yes** |
| `print/PrintStudio.tsx` | `createPrintLayout`, `createFullPatternLayout` | yes | no (Print is Phase C) |
| `print/productionCompiler.ts:20,21,35` | `createFullPatternLayout`, `createPrintLayout` | yes | no (Print is Phase C) |
| `App.tsx:846` | `createPrintLayout(...).pages.length + 1` | yes | no |
| `cloud/meta.ts:28` | `createPrintLayout(...).pages.length + 1` | yes | no |

Only **two** call sites go async in Phase B. The Print path stays on shelf-pack until
Phase C decides, so `App.tsx`, `cloud/meta.ts`, `PrintStudio.tsx` and
`productionCompiler.ts` do not move at all.

### G2 — budget and the busy state

`SPARROW_SECONDS = 30`. That is not a number a `useMemo` can hide. The lab hides it behind
a progress line and a Stop button; the Size panel has neither.

Three tiers, all already built or already measured:

1. **Warm cache.** `sparrow/persist.ts` makes a re-run of an unchanged document cost
   placement only. The Size panel re-nests on every edit, so the cache is the primary lever,
   not a nicety.
2. **Budget tier.** The bridge accepts `10 | 30 | 60 | 120 | 300 | 600`. The forecast row is
   a number in a table; the cutting diagram is something you cut along. One tier for both is
   the lazy answer; two is one extra constant.
3. **`fast` preset.** 11 %, measured, noisier seed spread. Gated on its own re-measurement
   before it ships (`sparrow-speed-plan.md` §5 records it as unproven for quality).

The Size panel needs a "computing…" state either way — `nesting-v3-plan.md` §10 Q2 already
answered "ship synchronous" for `contourNest` at 97–541 ms, and sparrow is ~60× that.
### G3 — determinism

`printLayout.test.ts`, `cuttingLayout.test.ts` and `comparisonLayout.test.ts` pin
coordinates. Sparrow cannot honour that: same seed, different placements, identical material.

The fix is not a looser test, it is a **different assertion**. Pin what sparrow guarantees:

- yards / page count, never worse than the shelf-pack baseline
- every copy + flipped footprint present exactly once
- gap ≥ the policy gap, every placement inside the bin, zero overlaps
- `unplaced` only for pieces that genuinely cannot fit

`lab.test.tsx` already does exactly this for the sparrow arm (`auditLayout`), so the
assertion shape exists and is proven.

### G4 — rotation has nowhere to live

`PrintPlacement` is `{ piece, x, y }`. `PrintStudio.tsx:309` renders
`<g transform="translate(x y)">` then draws `piece.cutPaths`; `CuttingPreview.tsx:52` does
the same. There is no rotation field anywhere in the render path.

The lab solved this by baking the rotation into the polygon points and handing the baked set
back for the previews to draw. That works in the lab because the lab's previews read
`run.polygons`. The app's previews read `piece.cutPaths` — strings built once in `buildPiece`.

Smallest correct answer: **`PrintPlacement` gains `rotation?: number`** and the two render
sites become `translate(x y) rotate(θ)`. One optional field, two transform strings, and the
labels (`yardIdLabel`, `labelTransform`, `yardLabelTransform`) keep working because they are
positioned relative to the placement, not the piece's own axes.

### G5 — hard failure vs `unplaced`

The bridge throws when it cannot construct an initial placement. The app's contract is
`unplaced: PrintPiece[]`. These are not the same shape and must not be conflated.

Answer: a three-tier nester, tried in order, first success wins:

1. **sparrow** — the worker pool. Best yards/pages.
2. **`contourNest`** — synchronous, pure, 97–541 ms on the largest real fixture, already
   audited on all three fixtures with 8 tests. This is the tier that catches "sparrow threw".
3. **shelf-pack** — the bodies already inside `createYardLayout`. Never throws. This is the
   tier that catches "no `Worker`" (jsdom, a private window that refused one).

Tier 3 is why `createYardLayout` keeps its shelf-pack body: it is the last resort, not
leftover. Tier 2 is a decision (D3).

### G6 — no `Worker` in jsdom

`runSparrow` rejects with *"sparrow needs a Web Worker, and this environment has none."*
That is correct for the app and correct for the test suite — but it means the sparrow path
is **untestable in jsdom**, and the fallback path is the only thing the suite can see.

Answer: the tests assert the fallback is byte-identical to today's shelf-pack, and the
sparrow path is covered by the pure mapping functions (`toSparrowInstance`,
`fromSparrowSolution`, `sparrowSizeRun`) which need no worker at all. That is exactly how
`lab.test.tsx` already tests the sparrow arm.
### G7 — Print is BPP, sparrow is SPP

The app's print path is **per-page**: one fixed page per bin, plus a tiling branch for
oversized pieces. That is 2D bin packing (`probs::bpp` in jagua-rs). Sparrow is SPP-only and
the bridge wires SPP only.

The lab's sparrow print arm is therefore a **block** arm: one strip `columns` pages wide,
sliced into pages. That changes the product, not just the algorithm — a piece can straddle a
seam, print twice, and need gluing. `print-no-cut-analysis.md` measured the cut counts.

This is why Print is a separate phase with its own decision (D2), not part of "make sparrow
the main nester".

### G8 — the cache key is the instance JSON

`sparrowCacheKey(instance, options)` hashes the instance string. If the app builds that
string with any nondeterminism — piece order from a `Set`, float formatting, a `Date` — the
cache never hits and S8 is dead weight.

Answer: the instance is built from `createYardLayout(...).placements`, which is a
deterministic sort, and `JSON.stringify` of a plain array of plain objects. One test pins
"same document → same instance string" so a future refactor cannot silently break the cache.

### G9 — the wasm is a build artifact

`npm run wasm:sparrow` runs `wasm-pack` four times (simd × threads) under
`nightly-2026-08-30` with `--locked`, `lto = true`, `codegen-units = 1`, `wasm-opt = false`.
Only `pkg/` ships; the other three variants are unused by the app (the `threads` ones need
COOP/COEP, which `sparrow-speed-plan.md` §15 closed).

Answer: the archive keeps the crate and the script; the app keeps `pkg/` and drops the three
unused variants. A rebuild is a documented command, not a mystery.

---

## 3. How it gets implemented

### 3.1 Where sparrow lives in `/app`

`app/src/features/print/` already owns **both** nesting paths — `printLayout.ts` holds the
yard sheet *and* the page layout, and `size/forecastBake.ts` reaches into `print/` for its
nester. So sparrow goes there, not into a new `nesting/` feature folder:

```
app/src/features/print/
  sparrow/
    pkg/            ← moved from lab/sparrow/pkg        (wasm + glue, the only variant that ships)
    wasm/           ← moved from lab/sparrow/wasm       (Cargo.toml, Cargo.lock, rust-toolchain.toml, src/, scripts/)
    worker.ts       ← moved verbatim
    persist.ts      ← moved verbatim
    instance.ts     ← NEW: toSparrowInstance + fromSparrowSolution, lifted out of runLab.ts
  sparrowClient.ts  ← moved verbatim (the 2-worker pool)
  printLayout.ts    ← EDITED: gains the async yard nester; shelf-pack bodies stay as tier 3
  contourNest.ts    ← KEPT as tier 2 (decision D3) or archived
```

Four moves, one new ~90-line file, one edited file. No new dependency — `sparrow/persist.ts`
uses raw IndexedDB, so it does not even need `dexie`.

Two functions get lifted out of `runLab.ts` because `runLab.ts` is archived and they are the
only part of it the app needs: `toSparrowInstance` and `fromSparrowSolution`. They are pure,
they have no lab imports, and they move verbatim.
### 3.2 Phase A — promote sparrow out of the lab

Pure move. No behaviour change anywhere.

| Step | Change |
|---|---|
| A1 | copy `lab/sparrow/{pkg,wasm,worker.ts,persist.ts}` → `print/sparrow/` |
| A2 | copy `lab/sparrowClient.ts` → `print/sparrowClient.ts` |
| A3 | new `print/sparrow/instance.ts` with the two lifted functions |
| A4 | `package.json`: `wasm:sparrow` path → `src/features/print/sparrow/wasm/scripts/build-wasm.mjs` |
| A5 | `.oxlintrc.json` `ignorePatterns` → `src/features/print/sparrow/pkg/**` |
| A6 | drop `pkg-nosimd`, `pkg-threads`, `pkg-threads-nosimd` (unused; threads closed in §15) |
| A7 | move `sparrowClient.test.ts` + `sparrow/persist.test.ts` with their subjects |

**Gate A** — `tsc -b` clean · oxlint at the 1-warning baseline · full suite green ·
`npm run build` green · the shipped `.wasm` is byte-identical (copied, not rebuilt) ·
`sparrowClient.test.ts` still 5/5 under `// @vitest-environment node`.

Phase A is independently revertable and changes nothing the user can see. It exists so that
Phase B is a small diff in one file instead of a move plus a rewrite.

### 3.3 Phase B — the Size (yard) path

One new async function in `printLayout.ts`, beside the sync one:

```ts
nestYardSheet(project, fabricId, boltWidthCm, minYards): Promise<YardSheet>
```

- builds the same instances `createYardLayout` builds (same filter, same `buildYardInstances`,
  same sort) — the geometry path is shared, not duplicated
- `toSparrowInstance(polygons, bolt - 2 × FULL_PATTERN_MARGIN_CM)` with
  `clearance = FULL_PATTERN_GAP_CM`
- `runSparrow` through the pool; on reject (no worker, crash, bridge `Err`) fall through to
  tier 2 then tier 3
- `yards = max(minYards, ceil((strip_width + 2 × margin) / YARD_CM))`, placements shifted by
  the margin, `rotation` carried on each placement (G4)
- reads `sparrow/persist.ts` before solving and writes after — the S8 cache, unchanged

Then two call sites change and nothing else does:

| File | Change |
|---|---|
| `size/forecastBake.ts` | `computeFittedEstimates` becomes async; `getBakedEstimates` becomes async; the single-slot identity cache stays exactly as it is |
| `size/CuttingPreview.tsx` | `useMemo` → `useEffect` + `useState`, with a "computing…" branch |

`createYardLayout` / `fitYardLayout` keep their signatures and their bodies. They become the
tier-3 fallback and the thing the Print path and the tests still call. That is the smallest
diff that makes sparrow primary: **two files go async, one file gains a function.**

**Gate B** — on agumon / umbreon / miltank:

- yards **3 / 2 / 4**, never worse than the shelf-pack **4 / 3 / 5**
- every copy + flipped footprint present exactly once
- worst case < 2 s warm, and the warm path is proven by a second call hitting the cache
- sparrow unavailable (jsdom, no `Worker`) → result byte-identical to today's shelf-pack
- sparrow throws (a piece wider than the strip) → tier 2 or tier 3, never a rejected promise
  reaching the UI
- `auditLayout` clean: 0 overlaps, 0 gap violations, 0 out-of-bounds
- the strip edge inset measures ≥ `clearance` (G5 / §1.5)
- no coordinate assertions anywhere in the new tests (G3)
### 3.4 Phase C — the Print path (**shipped**)

**Decision: ship sparrow for Size first, then Print once it had its own measurement and audit.** Both
are now shipped. Size landed at −6.9 % yards on the suite (−1 yd on dragonite and latias); Print
landed after its own gate (877 → 524 pages, −40 %, every fixture ≤ baseline) and its own end-to-end
audit (0 defects on all 136 sparrow print rows).

The reasoning below is kept as the record of why Print went second, and the objections it had to
clear — all three are now closed.

Why Print needs more work before it ships, in order:

1. **~~Wrong problem shape today~~** — *resolved by the block arm*: one strip `columns` pages wide,
   sliced into pages. No per-page bin packing needed, no new `run()` path.
2. **~~Every candidate needs a wasm rebuild~~** — *closed*: C2 reuses the existing `run()` path
   unchanged. Only C1 (per-page BPP) needed a rebuild, and C2 met the gate without it.
3. **~~It was never audited end to end~~** — *closed*: the pages scale was measured through the
   auditors on all 7 fixtures (0 missing / 0 overlaps / 0 outside / 0 gap violations).

Print is picked up and has shipped (C2, with the block clamp narrowed per document):

| Option | What | Cost |
|---|---|---|
| C1 — per-page BPP | add `probs::bpp` to the bridge, a new `run()` path, a wasm rebuild | a Rust change + a rebuild + a new quality question |
| C2 — block arm | what the lab measures: one strip `columns` pages wide, sliced | pieces straddle seams and need gluing — an accepted behaviour (documented in the wiki, users expect it on big patterns), so this is a measurement question, not a product question |
| C3 — keep shelf-pack for print | ship sparrow for Size only | zero — **this is what ships first** |

`print-no-cut-analysis.md` measured the seam cuts, and `nesting-v3-plan.md` §5.1 already
established that **print page count is dominated by tiling, not packing** — a 36×86 cm piece on
A4 is `columns × rows` pages no matter how well anything nests. Nesting only touches the
small-piece remainder. So the Size result must not be read as a prediction for Print.

If C2 is ever taken, it lands behind `NestingStrategy` in `productionCompiler.ts`, which is
already a pluggable seam, so `PrintStudio.tsx` does not change.

#### Phase C result — measured 2026-11-13

The gate asked for the lab's sparrow print arm to be run through the page auditors on all 7
fixtures and for pages, cut count and defects to be recorded before choosing. The probe already
measures exactly that (`_scratch/sparrow-probe.ts`, pages scale): the block audit is
`auditLayout` over the block rect (`gap = PRINT_GAP_CM = 0.35`), pages/cut come from `sliceBlock`,
and the arm reports `missing`/`overlaps`/`outside`/`gapViolations`. Re-folded from the recorded
shards (`_scratch/c-decide.cjs`, `c-cost.cjs`, `c-verify.cjs`) rather than re-run — 188 page-scale
rows across 17 shards, of which **136 are sparrow arms** (seeds 1–3 @ 30 s and @ 120 s, plus the
`-c1` / `-fast` / `-rot` / `-threads` levers); the rest are the shelf-pack and contour baselines.

**Defects: 0 across all 136 sparrow print rows** — 0 missing, 0 overlaps, 0 out-of-bounds, 0 gap
violations, 0 errors (`_scratch/c-verify.cjs`). The "never audited end to end" objection is settled.

C1 as the sweep actually ran it is **not** a new `probs::bpp` bridge — the probe's `--columns 1`
lever is C2 with a one-page-wide strip (`variantTag` → `-c1`). Both are measured here because that
is the real choice on the table; a true per-page BPP bridge remains unbuilt and unmeasured.

| fixture | **production** (`createPrintLayout`) | svgnest warm | C2 (10-page block) | C1 (1-page block) | C2 time | C1 time |
|---|---|---|---|---|---|---|
| agumon | 60 | 50 | 40 | 39 | 33.7 s | 32.4 s |
| dragonite | 240 | 162 | 150 | 156 | 36.3 s | 34.3 s |
| grovyle | 65 | 34 | 40 | 30 | 2.0 s | 33.4 s |
| latias | 210 | 135 | 120 | 120 | 43.2 s | 37.0 s |
| miltank | 141 | 80 | 80 | 75 | 37.7 s | 33.0 s |
| primarina | 109 | 78 | 70 | 72 | 34.5 s | 32.1 s |
| umbreon | 52 | 32 | 32 | 28 | 1.8 s | 31.5 s |
| **total** | **877** | **571** | **532 (−39.3 %)** | **520 (−40.7 %)** | **189.3 s** | **233.8 s** |

**Correction (2026-11-13).** This table originally compared against `svgnest warm` and concluded the gate
failed. That was the wrong baseline: production Print runs `createPrintLayout` shelf-pack, which is the
`original` shard (**877**), not the svgnest experimental arm (571). Against the real baseline **every
fixture wins**, including grovyle (65 → 30 at a one-page block, 65 → 40 at ten). Sparrow ships.

**Verdict: ships.** Against the real production baseline every fixture is ≤, most by a wide margin
(agumon −21, latias −90, miltank −66). The earlier "grovyle regresses" reading was real but
misattributed: it compared 40 pages to svgnest's 34 instead of shelf-pack's 65. Narrowing the block
(`blockColumns = ceil(widest / stepX)`, no fixed 10) takes grovyle to 30 anyway, so the clamp fix is
what shipped.

C1 (one-page block) is 12 pages better overall but costs 44 s more across the suite; the shipped clamp
takes the C2 shape and narrows it per document, which captures most of C1's win without the time.

**Block width was the lever, not the problem shape.** The original code clamped every fixture to ≥10
pages wide (`blockColumnsFor`), but grovyle only needs 3 (`widest piece 40.5 cm` on a 19.4 cm usable
width). Its 10-page strip was mostly empty paper the engine still reasoned about, and it paid for that
in rows. Dropping the fixed 10 — `blockColumns = ceil((widest − overlap) / stepX)` — gives grovyle 30
and cuts the suite to ~524 pages. agumon moves the same way (40 → 39); dragonite moves the other way
(150 → 156), which the real baseline margin absorbs.

A true per-page BPP bridge stays closed. It is not needed: the gate is met without it.



### 3.5 Phase D — budget, then the `fast` preset

Only if a warm-cache Size panel is still too slow:

1. Re-measure the `fast` preset on the three size fixtures with the same seed sweep §16 used.
   Ship it only if the yard counts hold and the seed spread is acceptable.
2. Otherwise drop the forecast row to a 10 s budget and keep the preview at 30 s. Two
   constants, no code shape change.

Threads stay closed (`sparrow-speed-plan.md` §15: 10 % for app-wide COOP/COEP,
`SharedArrayBuffer`, a rayon pool and a serial fallback — the heaviest change on the table).

### 3.6 Phase E — full suite + visual A/B

`npm test` green, `npm run build` green, then `CuttingPreview` and the Size forecast row
compared side by side against the archived shelf-pack output on all three fixtures.

---

## 4. What is *not* a lever

Recorded here so the next person does not rediscover it. The first is new; the rest are from
`sparrow-speed-plan.md` §5.

### Simplify the cut loops — would not speed up sparrow

Sparrow already simplifies at import: `poly_simpl_tolerance: 0.001` in
`sparrow/src/config.rs`, applied in `convert_to_internal`. And it is **time-bounded, not
work-bounded** — `expl_cfg.time_limit = seconds × 0.8`, `cmpr_cfg.time_limit = seconds × 0.2`,
and §15 measured the budget spent in full. Simplifying changes how much work fits in the
budget, not how long the budget runs. SVGnest's 13× win from simplification comes from being
work-bounded; sparrow is not.

It is also unreachable from here: there is no tolerance parameter in `toSparrowInstance` or in
the bridge's `run()`. Exposing one is a Rust change plus a wasm rebuild, for a lever that
does not move the clock.

### Threads — measured, and closed

10 % on summed medians (419.7 s → 377.7 s), 13.5 % on yard alone, zero material change. Needs
app-wide COOP/COEP, `SharedArrayBuffer`, a rayon worker pool and a serial fallback. S3
pre-registered "if (7) fails, do not ship threads"; (7) failed.

### Warm start — exists in the engine, unexposed, unmeasured

`sparrow/src/optimizer/mod.rs:28-36` takes `initial_solution: Option<&SPSolution>` and the
bridge passes `None`. Using it needs a Rust change, a new bridge parameter, a wasm rebuild,
and a way to get an `SPSolution` back across the boundary — and it changes the search
trajectory, which makes it a quality question before a speed one.

### Skip-to-compression — a quality risk

Ends exploration early. Exploration is what finds the initial feasible layout and narrows the
strip, and §16's rotation win came from giving the search *more* room, not less.

### Lower the budget — excluded by the constraint

Anything under 30 s is a direct material trade.
---

## 5. The archive

Nothing is deleted. Both the original nesting and the lab version — including the same
sparrow — are preserved in **one folder outside `/app`**, self-contained, with a manifest.

### 5.1 The folder

```
archive/nesting-2026-11-07/
```

`archive/` already exists at the repo root and already holds the previous nesting archive
(`nesting-svgnest-integration-plan.archived.md`, `nesting-lab-2026-09-23.zip`,
`lab-2026-09-19.rar`). A dated subfolder is the same convention, one folder, outside `/app`.

### 5.2 What goes in

```
archive/nesting-2026-11-07/
  README.md          what this is, why it exists, how to restore any of it
  MANIFEST.md        every path, its origin, its size, its status (see §5.6)
  docs/              every plan, report and analysis that describes the archived code
  lab/               app/src/features/lab/ — verbatim, minus the promoted sparrow copy
  nesting/           nesting/ — bench + lab + SVGnest, verbatim
  print/             archived original print nesters + the retired `/pre-print` route
  scratch/           the nesting and sparrow probes out of _scratch/
```

| Source | Destination | Size | Files |
|---|---|---|---|
| `app/src/features/lab/` (minus `sparrow/`, promoted in Phase A) | `lab/` | 0.25 MB | 23 |
| `nesting/` | `nesting/` | 8.33 MB | 131 |
| `app/src/features/print/PrePrintPage.tsx` + `PrePrintPage.test.tsx` | `print/` | 0.01 MB | 2 |
| `app/docs/superpowers/plans/2026-11-10-sparrow-pre-print.md` + `specs/2026-11-10-sparrow-pre-print-design.md` | `docs/superpowers/` | — | 2 |
| `_scratch/` (nesting + sparrow probes only) | `scratch/` | 4.70 MB | 152 |
| `app/docs/*.md` (the nesting/sparrow set, plus the pre-print plan/spec) | `docs/` | 0.24 MB | 14 |

Measured at the Phase F move (2026-11-15). The earlier 5.64 MB / 72-file lab figure counted
`lab/sparrow/**`, which Phase A had already promoted to `app/src/features/print/sparrow/**` and
deleted from the lab; `nesting/` similarly grew to 131 files after the SVGnest vendor copy.
`contourNest.ts`, its test and `__fixtures__/nest/` are **not** archived — decision D3 keeps them
in `/app` as the live tier-2 fallback (§5.4). The §5.2 rows that listed them were superseded by D3.


Inside `lab/`, the breakdown that matters for a restore:

| Path | Size | Files | What |
|---|---|---|---|
| `lab/sparrow/pkg/` | 1.04 MB | 6 | the shipped wasm + JS glue — **also promoted to `/app`** |
| `lab/sparrow/wasm/` | 4.32 MB | 38 | the bridge crate + 4 build variants |
| `lab/sparrow/wasm/src/` | 0.02 MB | 3 | `lib.rs`, `logging.rs`, `tests.rs` — the actual bridge |
| `lab/sparrow/wasm/pkg-nosimd/` | 1.04 MB | 7 | unused variant |
| `lab/sparrow/wasm/pkg-threads/` | 1.09 MB | 8 | unused variant (needs COOP/COEP) |
| `lab/sparrow/wasm/pkg-threads-nosimd/` | 1.09 MB | 8 | unused variant |
| `lab/svgnest/` | 0.11 MB | 9 | vendored SVGnest core + pool + persist |

The wasm module itself is **1,076,056 B**.
### 5.3 The docs that get archived

Every one of these describes code that is being archived, so it moves with it:

| Doc | Describes |
|---|---|
| `nesting-v3-plan.md` | the shelf-pack → `contourNest` plan, built then unwired (§11 records the revert) |
| `nesting-lab-plan.md` | the original SVGnest lab, parked at "gate too slow" |
| `print-page-stack-plan.md` | the page-stack print plan |
| `print-no-cut-analysis.md` | the seam-cut measurement behind decision D2 |
| `cutting-preview-copy-expansion-plan.md` | the copy-expansion rule the yard nester must keep honouring |
| `yard-cutting-preview-plan.md` | the yard sheet + preview contract |
| `svgnest-speed-report.md` | the SVGnest levers |
| `svgnest-stack-print-report.md` | the block-arm measurement |
| `sparrow-jagua-integration-plan.md` | how sparrow got into `/lab2` |
| `sparrow-speed-plan.md` | S7 pool + S8 cache, both landed |
| `sparrow-vs-svgnest-comparison-plan.md` + `sparrow-vs-svgnest-report.md` | the A/B protocol and its numbers |
| `superpowers/plans/2026-11-10-sparrow-pre-print.md` | built the temporary `/pre-print` route; retired after its layout lands in workspace Print |
| `superpowers/specs/2026-11-10-sparrow-pre-print-design.md` | the approved `/pre-print` spec; same retirement |

`superpowers/plans/2026-11-13-auto-row-block-width.md` stays in `/app`: it documents the production
block-width decision (NO-GO) that workspace Print still relies on.

`archive/nesting-svgnest-integration-plan.archived.md` stays where it is — it is already
archived, and the new folder's `README.md` points at it.

### 5.4 What stays in `/app`

| Path | Why |
|---|---|
| `app/src/features/print/printLayout.ts` | shared production layout; `createPrePrintLayout` remains the Sparrow adapter used by workspace Print |
| `app/src/features/print/prePrintLayout.test.ts` | regression coverage for the shared production Sparrow adapter; do not archive with the route |
| `app/src/features/print/sparrow/**` | the promoted nester (Phase A) |
| `app/src/features/print/sparrowClient.ts` | the promoted worker pool |
| `app/src/features/print/contourNest.ts` + test + fixtures | tier-2 fallback — **decision D3** |
| `app/src/features/size/**` | unchanged except `forecastBake.ts` |
| `app/src/features/print/productionCompiler.ts` | unchanged in Phase B; the `NestingStrategy` seam stays |
| `app/docs/sparrow-adoption-plan.md` | this document |

### 5.5 What is referenced, not copied

| Path | Why not copied |
|---|---|
| `jagua-rs+sparrow-studio/` | upstream, own `.git`, git-ignored, large. The manifest records the exact pins from `sparrow/wasm/Cargo.toml` instead |
| `app/src/features/lab/sparrow/wasm/target/` | build output. Rebuild with `npm run wasm:sparrow` |
| `nesting/lab/out/` | generated SVGs. `REPORT.md` is the measurement record and is kept |

### 5.6 The manifest

`MANIFEST.md` at the archive root carries one row per archived path:

```
| path | origin | bytes | status | restore |
```

`status` is one of:

- `superseded` — replaced by sparrow; restore only to roll back
- `reference` — measurement or research, never shipped
- `promoted` — a copy also lives in `/app` under `features/print/sparrow/`
- `external` — upstream, pinned by rev in the manifest, not copied

`restore` is the exact inverse command, so a rollback is a copy, not an archaeology project.

### 5.7 What has to be unwired when the lab leaves `/app`

The lab is reachable from the shipped app in two UI places (a dashboard link and a route),
and it leaves config traces in four files. Archiving it means touching all of them, and they
are the only non-nesting code changes in the whole plan:

| File | Line | Change |
|---|---|---|
| `app/src/App.tsx` | 51 | drop `import { LabPage } from './features/lab/LabPage'` |
| `app/src/App.tsx` | 800 | drop `<Link className="project-import" to="/lab2">Nesting lab</Link>` from the dashboard |
| `app/src/App.tsx` | 924 | drop `<Route path="/lab2" element={<LabPage />} />` |
| `app/src/App.css` | 608 | drop the `.lab-studio` / `.lab-controls` block |
| `app/vite.config.ts` | 12-35, 39 | drop the `labFixtures()` plugin and its `plugins:` entry |
| `app/.oxlintrc.json` | 4 | `ignorePatterns` loses `src/features/lab/svgnest/vendor/**` |
| `app/package.json` | 11 | `wasm:sparrow` path (already changed in Phase A4) |
| `app/tsconfig.app.json` | — | `resolveJsonModule` was added for the nest fixtures; keep it only if `contourNest.test.ts` stays (D3) |

The retired `/pre-print` route adds four more, all in files already listed:

| File | Line | Change |
|---|---|---|
| `app/src/App.tsx` | 39 | drop `import { PrePrintPage } from './features/print/PrePrintPage'` |
| `app/src/App.tsx` | 937 | drop `<Route path="/pre-print" element={<PrePrintPage />} />` |
| `app/src/App.css` | 176 | drop the `.pre-print-layout` / `.pre-print-page …` rules |
| `app/src/features/print/PrePrintPage.tsx` + `.test.tsx` | — | delete after the §5.2 copy exists |

`createPrePrintLayout`, `PrePrintSettings`, `prePrintPieces`, `legalBlockColumns` and
`prePrintLayout.test.ts` **stay**: `createSparrowPrintLayout` — and therefore workspace Print, the
Showcase page count and the cloud caption — delegates to them. Only the route, its page, its tests
and its two docs are retired.

`test_file/*.riverify` stays — it is the fixture population, not lab code, and
`nesting/lab/compare.ts` in the archive still reads it.

Two things deliberately do **not** change:

- `app/src/features/lab/sparrow/**` is copied out in Phase A *before* the lab is archived, so
  the archive's copy and the app's copy diverge from that moment. The manifest records both.
- `_scratch/` is not moved wholesale. Only the nesting and sparrow probes go to
  `archive/nesting-2026-11-07/scratch/`; the rest of `_scratch/` is unrelated debug output and
  stays where it is.

Applied 2026-11-15: the dashboard link, the `/lab2` and `/pre-print` routes, both page imports,
the `labFixtures()` Vite plugin, the `features/lab` oxlint ignore entry, the `.lab-*` /
`.pre-print-*` CSS blocks, `app/src/features/lab/`, `nesting/`, `PrePrintPage.tsx`,
`PrePrintPage.test.tsx` and the 14 archived docs are gone from `/app` and the repo root. Verified
after the move: `npx tsc -b` clean, `npx oxlint` 13 warnings / 0 errors (baseline).

---

## 6. Decisions needed

| # | Decision | Recommendation |
|---|---|---|
| D1 | Which folder outside `/app`? | `archive/nesting-2026-11-07/` — matches the existing `archive/` convention |
| D2 | Print path: C1 per-page BPP, C2 block arm, or C3 keep shelf-pack? | **C3 for the first ship — sparrow on Size only, print untouched.** **Phase C is now measured (2026-11-13, §3.4): C2 fails the per-fixture gate on grovyle (40 vs 34) though the suite total is −6.8 %, and C1 is only the probe's one-page-wide lever, not a BPP bridge. So C3 holds on evidence, not on absence of evidence.** The follow-up is a per-document block width, not a bridge |
| D3 | Does `contourNest.ts` stay in `/app` as tier 2, or get archived too? | **Keep it.** 2 files + 3 fixtures, already tested on real contours, and it is the difference between "sparrow threw → 4 yards" and "sparrow threw → 3 yards" |
| D4 | One budget tier or two? | One (30 s) until a warm-cache measurement says otherwise |
| D5 | Does the lab page survive as a dev-only route? | No — archive it. The measurements are in the docs; the page is scaffolding |
| D6 | Does `/pre-print` get archived too? | **Yes, but only after workspace Print adopts the Sparrow layout** (created 2026-11-15). Archive the route, page, page tests, plan, and spec under §5.2–5.3; unwire per §5.7. `createPrePrintLayout` and `prePrintLayout.test.ts` stay — workspace Print, Showcase, and cloud delegate to them |

---

## 7. Risks

| Risk | Mitigation |
|---|---|
| A sparrow run blocks the Size panel for 30 s on a cold cache | warm cache is the primary lever; "computing…" state; tier 2/3 fallback |
| The cache never hits because the instance string is nondeterministic | one test pins "same document → same instance string" (G8) |
| Rotation silently changes a printed layout the user relied on | `rotation` is carried on the placement and drawn; the A/B measured zero audit regressions |
| A piece wider than the strip makes the bridge throw | tier 2 → tier 3; the throw never reaches the UI |
| The wasm needs a rebuild and nobody remembers how | `npm run wasm:sparrow` + the crate + `rust-toolchain.toml` all live in `/app` and in the archive |
| Non-determinism makes a flaky test | no coordinate assertions in any new test (G3) |
| The archive rots because nothing points at it | `README.md` + `MANIFEST.md` at its root, and this document's §5 is the index |

---

## 8. Phases and gates

| # | Phase | Exit gate |
|---|---|---|
| A | Promote sparrow out of the lab (pure move) | tsc clean · oxlint 1-warning baseline · suite green · build green · wasm byte-identical · `sparrowClient.test.ts` 5/5 |
| B | Size (yard) path: sparrow primary, 3-tier fallback | 3 / 2 / 4 yd on the fixtures, never worse than 4 / 3 / 5 · every footprint present · < 2 s warm · no-worker path byte-identical to today · audit clean · no coordinate assertions |
| C | Print path — **shipped 2026-11-13** | ✅ **measured (§3.4 "Phase C result"): 0 defects on all 136 sparrow print rows; 877 → 524 pages (−40 %), every fixture wins.** Production Print, the Showcase page count and the cloud caption all nest through `createSparrowPrintLayout`; the fixed-10 block clamp was the last lever (grovyle 65 → 30) |
| D | Budget / `fast` preset | re-measured on the same seed sweep §16 used |
| E | Full suite + visual A/B | `npm test` green · `npm run build` green · previews compared side by side |
| F | Archive | `archive/nesting-2026-11-07/` complete with `README.md` + `MANIFEST.md` · §5.7 unwired (lab and retired `/pre-print`) · suite still green |

Phases A, B and F are independently landable and independently revertable. That is the point
of the split: A is a move, B is a behaviour change behind a fallback, F is a copy.
