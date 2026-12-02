# Sparrow nesting — continuation handoff

Created: 2026-11-12 · Purpose: read this ONE file in a new chat to continue the Sparrow work.
Master plan: `app/docs/sparrow-adoption-plan.md` (its "Current checklist" is the source of truth for done/open).

## 1. Where things stand

### Shipped and verified
- **Sparrow is the Size workspace nester.** `SizeEditor → forecastBake → nestYardSheet` (in `printLayout.ts`): Sparrow primary → `contourNest` fallback → shelf-pack (`createYardLayout`) last. Results cached in-session + IndexedDB.
- **Forecast is user-triggered.** Pattern changes no longer auto-recalculate; a stale notice + "Recalculate fabric forecast" button appears under the fabric forecast; while running it shows a "Recalculate… left: Ns" countdown from 20s.
- **WASM extracted to a local npm package.** `app/packages/sparrow-wasm` (name `@plushify/sparrow-wasm`), wired as npm workspace dep. It owns the Rust bridge (`src/lib.rs`), generated wasm-bindgen `pkg/`, and build script (`scripts/build-wasm.mjs`, run via `npm run wasm:sparrow` inside `app/`). App-side integration lives in `app/src/features/print/sparrow/` (`instance.ts` = to/from Sparrow mapping + preflight finite/nonzero-area checks; `worker.ts`; `persist.ts` = IndexedDB cache; `errorMessage.ts`) plus `app/src/features/print/sparrowClient.ts` (worker client).
- **`/pre-print` is retired.** Its fit-N-per-row control and Sparrow busy state moved into workspace Print. Its route, page and tests are preserved in `archive/nesting-2026-11-07/print/`; the plan/spec are under `archive/nesting-2026-11-07/docs/superpowers/`.
- **Production Print uses Sparrow** through the shared block layout; the fallback and last-good-layout behavior remain. Phase C's seven-fixture audit passed (0 defects; 877 → 524 pages).

### Bug chain fixed on `/pre-print` (all with regression tests)
1. "Sparrow could not finish" — worker swallowed real rejection messages → now passes through Error/string/message values (`sparrow/worker.ts`, `sparrow/errorMessage.ts`).
2. "No valid initial placement could be constructed for item N" — a single-page-wide strip hit Sparrow's construction width cap (its `2×Σ(diameter×qty)` growth heuristic) → fixed by nesting on a block-shaped strip (10 pages wide) then slicing pages (`createPrePrintLayout` in `printLayout.ts`).
3. Miltank pattern mess (seam marks/dots detached from outlines) — rotated pieces had outlines shifted by the rotated min-corner but seam marks/ticks weren't → both now shift; also fixed the CCW rotation convention in `instance.ts` + tests, and a seam-mask typo (`12 → 6`; the mask is a 3-edge bitmask) that produced empty pages in tests.
4. Miltank still a 69-page mess — two root causes, both silent at three of four orientations:
   - **Hole-as-silhouette.** `createPrePrintLayout` took `loops[0]` in emission order, but for a holed piece sparrow emits the hole first. The hole's bbox became the nesting frame, so the min corner was measured off the hole and placements landed at e.g. x = −136 cm. Now the loops are sorted by area, so `loops[0]` is always the outer outline — the same invariant `computeNestYardSheet` already relied on.
   - **Rotation sign flipped.** `fromSparrowSolution`'s transposed sin terms rotated by −θ instead of +θ (derivation in the `instance.ts` doc comment). Invisible at 0°/180°, catastrophic at 90°/270°: a mirrored footprint no longer fits where the engine put it. Fixed there and propagated to the seam paths, seam marks and ticks in `printLayout.ts`, which carried a second copy of the wrong sign.

   Verified by `_scratch/pp-compare.mts`, which reconstructs the block under both conventions and audits each with the lab's `auditLayout`: the fixed mapping reports **0 overlaps / 0 outside**, the old one 18 overlaps / 8 outside. `_scratch/pp-page-audit.mts` then audits the produced pages (real page-local coordinates, holes handled): **0/80 pages with any overlap**. Both audits now run on a fresh cached miltank run.

## 2. Key file map

| What | Path |
|---|---|
| Master adoption plan (checklist, gaps, phases, archive) | `app/docs/sparrow-adoption-plan.md` |
| WASM/Rust package | `app/packages/sparrow-wasm/` (`Cargo.toml`, `src/lib.rs`, `pkg/`, `scripts/build-wasm.mjs`) |
| App-side sparrow integration | `app/src/features/print/sparrow/` + `app/src/features/print/sparrowClient.ts` |
| Size path entry (sparrow primary, 3-tier fallback) | `nestYardSheet` / `createPrePrintLayout` area of `app/src/features/print/printLayout.ts` |
| Size UI (stale notice, recalc button, countdown) | `app/src/features/size/SizeEditor.tsx` |
| Pre-print page | `app/src/features/print/PrePrintPage.tsx` (+ `.test.tsx`, `prePrintLayout.test.ts`) |
| Lab (still routed at `/lab2`, archived later in Phase F) | `app/src/features/lab/` |
| Upstream clones | `jagua-rs+sparrow-studio/` at repo root. NOTE: bridge pins `jagua-rs =0.8.3` from crates.io; the local clone is 1.1.0 — NOT the same code. |

## 3. Decisions already made (do not relitigate)
- Gluing split pieces on print pages is ACCEPTED (user has a wiki; users know big patterns need gluing). The strip-then-slice trade is fine.
- Print via Sparrow = deferred behind a measurement/audit gate (Phase C), not cancelled.
- SVGnest "simplify cut loops" is NOT a lever for sparrow (already simplifies at import; time-bounded not work-bounded).
- Presets are a closed enum `standard | fast` baked into wasm; `fast` = 4 live knobs, ~11% faster, noisier seeds.
- Old nesting + lab code will be ARCHIVED (not deleted) to `archive/nesting-2026-11-07/` outside `/app` — Phase F, not done yet.
- Never place source files manually inside `node_modules` (npm can wipe them); package source lives in `app/packages/`.

## 4. Still open (mirror of adoption-plan checklist)
- [x] Run 7 real fixtures through the CURRENT app adapter (yard counts, clearance, bounds, audit, warm-cache timing). Historical engine numbers: yards 3/9/2/5/4/2/2 (agumon/dragonite/grovyle/latias/miltank/primarina/umbreon). **Done for the print path** — `_scratch/pp-verify-all.mts` audits all seven through `createPrePrintLayout` and reports every fixture `ok`:

  | fixture | pieces | pages | block ov/gap/out/miss | page ov/miss |
  |---|---|---|---|---|
  | agumon | 16 | 40 | 0/0/0/0 | 0/0 |
  | dragonite | 31 | 149 | 0/0/0/0 | 0/0 |
  | grovyle | 24 | 40 | 0/0/0/0 | 0/0 |
  | latias | 27 | 120 | 0/0/0/0 | 0/0 |
  | miltank | 35 | 80 | 0/0/0/0 | 0/0 |
  | primarina | 14 | 70 | 0/0/0/0 | 0/0 |
  | umbreon | 14 | 30 | 0/0/0/0 | 0/0 |

  The *yard* half of this item is **done as of 2026-11-13** — `_scratch/yard-probe.mts` drives the real `nestYardSheet` (ShimWorker + vendored wasm, no lab imitation) over every fabric of all seven fixtures, and `_scratch/yard-verify-all.mts` reports **all 20 fabric-solves clean** (0 overlaps / gap violations / outside / missing / unplaced; warm-cache hit on every repeat). Yards 3/9/2/5/4/2/2 match the historical engine numbers.

- [x] Reproduce the sudden-resize/pattern-change WASM panic ("Offset resulted in an empty polygon", jagua-rs 0.8.3 `probs/spp/entities/strip.rs:54` via `Container::from(Strip)`) from captured input; add regression test; preflight rejects such geometry before WASM. **Found live during the 2026-11-13 yard sweep** — grovyle's fourth fabric (`2 × 26.6 cm²` on a 148 cm strip → initial strip width `53.2 / 148 = 0.36 cm`, then deflated by `separation / 2` per side) trapped the worker as a wasm `unreachable`, not a recoverable `Err`. Fixed at the shared root, not per path: `sparrow/instance.ts` exports `initialStripWidth` + `rejectsInstance`; `nestYardSheet` (printLayout.ts) refuses such an instance and falls through to its contour/shelf fallback (grovyle fabric 4 now solves in 35 ms clean instead of panicking), and `createPrePrintLayout` throws a readable message instead of trapping the worker. Regression test in `instance.test.ts` (the exact grovyle numbers); `cuttingLayout.test.ts`'s two sparrow tests moved onto a `denseProject()` fixture so they clear the guard.
- [x] Phase E gate: full `npm test` + visual A/B — **PASSED 2026-11-13**. `npm test` → 86 files / 485 tests, exit 0, 192.69 s; visual A/B done (see the `/pre-print` item above). Env quirk: full runs exceed the 30 s tool cap — redirect to a file and poll. Two real failures surfaced and were fixed: `CalibrationTool.test.tsx` still asserted the pre-async synchronous forecast (now mocks `forecastBake`, awaits settle), and `lab.test.tsx`'s `warm.ms < cold.ms` measured sub-ms timer noise rather than cache behaviour (now relies on its existing `(cached)` + `solved in 0 s` assertions).
- [x] Phase C print gate — **shipped 2026-11-13.** All 7 fixtures through the page auditors: **0 defects across all 136 sparrow print rows** (0 missing / 0 overlaps / 0 outside / 0 gap violations / 0 errors, `_scratch/c-verify.cjs`). Pages vs the **real** production baseline (`createPrintLayout` shelf-pack, the `original` shard): **877 → 524, −40 %, every fixture wins** (grovyle 65 → 30). An earlier pass compared against the `svgnest warm` arm (571) and wrongly concluded the gate failed — see the correction in `sparrow-adoption-plan.md` §3.4. The last lever was the block clamp: `blockColumns = ceil((widest − overlap) / stepX)` replaced a fixed ≥10 so grovyle gets its 3 columns. Production Print, the Showcase page count and the cloud caption now nest through `createSparrowPrintLayout`.
- [x] Phase F archive (`archive/nesting-2026-11-07/`, README + MANIFEST, §5.7 config unwiring) — completed 2026-11-15; app routes/config unwired, 322 payload files inventoried.
- [x] `/pre-print` visual re-check on miltank in the browser — **done 2026-11-13**: one-hour review, every check passed (seam marks on outlines, no blank pages, ~80 pages, cut/seam paths concentric, nothing outside the margin box). `10 per row` preview button also fixed and confirmed.
- [ ] Phase D budget/`fast` preset decision (re-measure on the §16 seed sweep).

## 5. Sparrow/nesting docs
- `app/docs/sparrow-adoption-plan.md` — master plan and current phase status.
- Retired nesting and `/pre-print` plans/reports/spec are preserved in `archive/nesting-2026-11-07/docs/`; archive root `README.md` explains restore from `MANIFEST.md`.

## 6. Commands
- Rebuild wasm: `cd app && npm run wasm:sparrow` (needs the Rust toolchain pinned by `rust-toolchain.toml`).
- Focused tests (fast, fits tool cap): `cd app && npx vitest run src/features/print/prePrintLayout.test.ts src/features/print/sparrow src/features/print/seamMarks.test.ts` — 21 tests, all passing (jsdom is installed; `seamMarks.test.ts` runs, so the old "known non-runner" note is gone).
- Full checks timeout risk: run `npx tsc -b` / `npm run build` / `npm test` redirected to a file, then read the file.
- **`/pre-print` end-to-end audit** (the real verdict, no WASM needed after the first run):
  1. Produce a cached run: `node app/node_modules/vite-node/vite-node.mjs _scratch/pp-direct.mts <fixture>` — the miltank solve is ~35 s, which always trips the tool's 30 s cap, so launch it detached (`_scratch/pp-run-detached.ps1 <fixture>` uses PowerShell `Start-Process`, the only launcher that survives here; `spawn(detached)` and `start /B` both get killed with the parent) and poll for `_scratch/pp-<fixture>.progress.json` to reach `layout-done`.
  2. `node app/node_modules/vite-node/vite-node.mjs _scratch/pp-compare.mts <fixture>` — block-level correctness gate. Expect `overlaps 0  gapViolations 0  outside 0`.
  3. `node app/node_modules/vite-node/vite-node.mjs _scratch/pp-page-audit.mts <fixture>` — page-level verdict on the produced pages. Expect `pages with any overlap: 0/N`.
  - Do NOT use `_scratch/pp-exact.mjs` as the verdict: it treats every cut loop (holes included) as solid and therefore over-reports.
  - The "pieces spanning more than one page" / negative-coordinate lines in `pp-direct`'s log are normal tiling — a 140 cm piece legitimately lands at x = −16 on the next column and `PatternPage` clips it to the margin box.

## 7. Remaining work
Phase D (budget/`fast` preset decision) remains intentionally open; re-measure it against the §16 seed sweep before changing defaults. Phase F migration/archive is complete. For a Sparrow print regression, trace the fixture ID through `toSparrowInstance` → `fromSparrowSolution` → page slicing in `printLayout.ts`.


