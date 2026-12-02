# Nesting v3 — plan

Status: proposed — awaiting the decisions in §10
Date: 2026-10-20
Supersedes: `archive/nesting-svgnest-integration-plan.archived.md`,
`app/docs/nesting-lab-plan.md` (both parked at "gate too slow")
Scope: `app/src/features/print/contourNest.ts` (new) + the **Size** and **Print** paths,
verified separately

## 0. The previous attempt did not fail at nesting

From the archived `run.log` (the run that passed, 2 passes, 3 fixtures):

```
PASS agumon  — 3 yd (baseline 4) · min gap 0.82 cm
PASS umbreon — 2 yd (baseline 3) · min gap 0.75 cm
PASS miltank — 4 yd (baseline 5) · min gap 0.77 cm
PASS determinism — identical on all three
```

SVGnest, wired correctly, **works**. The same log says why it was abandoned anyway,
and why every attempt to pick it back up stalls:

| Symptom in that log | Value |
|---|---|
| A successful attempt (24–31 pieces, 60 individuals) | 20–34 s each |
| An attempt that **cannot** fit (bin one yard too small) | **600 s**, ×2 per gate |
| Whole gate, 2 passes | ≈ 45 min |

The failure is **cost**, not correctness — and it lands hardest on the attempt whose
answer is already "no".

## 1. Root cause, measured this session

Both NFP primitives available to us are quadratic in vertices and much worse on concave
shapes. Measured on the real fixture contours (`nesting/SVGnest/util/*` loaded verbatim
in node; `clipper-lib` from `app/node_modules`):

Reproduce all of it with `node nesting/bench/nfp-cost.mjs`.

**Upstream orbit `GeometryUtil.noFitPolygon(A,B,false,true)`** — the `exploreConcave: true`
path the passing gate used, on synthetic polygons (clean, convex, so the *best* case):

| Vertices | 12 | 16 | 24 | 48 |
|---|---|---|---|---|
| orbit NFP ms | 13 | 25 | 23 | 235 |
| `MinkowskiDiff` ms | 30 | 10 | 21 | 130 |

**On the real cut contours it falls apart** (concavity multiplies the search):

| Fixture | Pair | orbit NFP | × 300–496 pairs = one layout evaluation |
|---|---|---|---|
| agumon | median 38+38 v | 43–131 ms | **20–40 s** |
| agumon | largest 76+72 v | ~2 100 ms | 630 s |
| miltank | median 40+37 v | 43–79 ms | **21–40 s** |
| miltank | largest 124+124 v | ~18 000 ms | 8 900 s |

`ClipperLib.Clipper.MinkowskiDiff` is no better on real contours: 95 ms @ 37 v,
239 ms @ 51 v, 1 760 ms @ 61 v, 8 923 ms @ 96 v.

A 31-piece layout needs ~496 NFPs. Even at the *median* real shape that is **20–40 s per
layout evaluation**, and SVGnest's GA evaluates ~60 individuals. That is the 45 minutes.
Spread is run-to-run (JIT/GC); the order of magnitude is not in doubt.

Vertex count is the only lever and it is not available: the cut contours are 8–124
vertices of real plush outline, and coarsening past ~0.1 cm eats the audited 0.5 cm gap
(the old plan measured 1.20 cm of erosion at tolerance 0.30).

**Conclusion: do not compute NFPs.** Precomputing the pair table changes nothing — 496
pairs is still 20–40 s. The GA is not the problem; the primitive is.


## 2. What replaces it, with numbers

Contour-accurate **bottom-left** placement, using Clipper *intersection* as the only
geometric predicate. The gap is enforced **by construction**: each piece is inflated by
`gap/2` once (one `ClipperOffset` call per piece), so "the inflated contours do not
intersect" is exactly "the real gap is ≥ gap". No NFP, no Minkowski, no GA.

Prototyped this session against the same three real fixtures, same 150 cm bolt, same
0.5 cm gap / 1 cm margin the app uses. Reproduce with `node nesting/bench/bench.mjs`:

| Fixture | Pieces | Baseline (shelf-pack) | Old SVGnest gate | **BL prototype** | Util | Time |
|---|---|---|---|---|---|---|
| agumon | 24 | 4 yd · 36.1 % | 3 yd | **3 yd** | 48.2 % | 0.81 s |
| umbreon | 25 | 3 yd · 38.5 % | 2 yd | **2 yd** | 57.8 % | 0.52 s |
| miltank | 31 | 5 yd · 45.4 % | 4 yd | **4 yd** | 56.7 % | 2.32 s |

Gap clashes 0 · pieces outside the sheet 0 · unplaced 0 · deterministic (no RNG).
Times include the bench's own O(n²) gap audit (207 pairwise Clipper intersections on
miltank); the nester alone is 1.6 s worst case.
Timing at 10 000 Clipper units/cm (1 µm); at the app's 1 000 000 the same code takes
2.9 / 1.8 / 7.4 s, so the Clipper scale is part of the design, not a detail.

**Same yard counts as the full SVGnest GA.** That is the whole plan: keep SVGnest's
*idea* — nest the real contour — and drop the primitive that made it unusable. The gate
that took 45 minutes now takes ~4 s for all three fixtures.

## 3. Shape of the code

One new pure module, no DOM, no worker, no new dependency:
`app/src/features/print/contourNest.ts`

```ts
nestContours(input: {
  pieces: { key: string; contours: Vec2[][] }[]   // [0] = outer cut contour
  bin: { width: number; height: number | 'auto' }
  gap: number
  margin: number
}): { bins: { key: string; x: number; y: number }[][]; unplaced: string[]; usedHeight: number }
```

- inflate each outer contour by `gap/2` (Clipper `jtMiter`, limit 2)
- order by descending bbox height, ties by descending area — stable, so deterministic
- for each piece: candidate x = left margin ∪ every placed piece's right edge; from each
  candidate, drop the piece to the lowest y that intersects nothing (push down by the
  intersection's top, ≤ 80 iterations, bbox reject before each Clipper call), then keep
  the global minimum y, then minimum x
- `height: 'auto'` → one tall bin, `usedHeight` drives the yard count
- fixed `height` → a new bin opens when a piece fits nowhere, driven by page count

## 4. Size workspace path

**What changes:** `createYardLayout` / `fitYardLayout` in `printLayout.ts` stop
shelf-packing and call `nestContours` with `{ width: bolt, height: 'auto' }`.

- `yards = max(1, ceil((usedHeight + margin) / YARD_CM))` — **one** nest call, no
  yard-walk, no "grow until it fits" loop. That is what removes the 600 s failures: an
  impossible height is no longer a search, it is a number.
- Objective is height (yards), the money axis. Bolt width is fixed, so gravity points
  down and there is no width/height ambiguity to get wrong.
- Consumes `buildYardInstances` output — one footprint per cut, regular **and** flipped —
  so the copy-expansion rule in `cutting-preview-copy-expansion-plan.md` is unchanged and
  one counting rule still feeds both forecast and preview.
- A piece whose inflated bbox exceeds the bolt → `unplaced`, never scaled (today's
  behaviour, today's message).
- `PrintPiece` gains **one field**: `cutLoops: Vec2[][]` (already computed at
  `printLayout.ts:205`; only `cutPaths` strings survive today). The nester needs
  polygons; re-parsing `"M x y L x y Z"` would be a second source of truth.

Consumers keep their signatures: `forecastBake.ts`, `CuttingPreview.tsx`,
`productionCompiler.ts`.

**Cost:** worst real fixture 1.6 s → ≈ 5 s for 3 fabrics on first open of the Size
panel. The bake is a few ms today, so this *is* a visible change. Phase 4 decides
sync vs worker on a measurement, not on taste.

## 5. Print workspace path — separate, tested separately

**What changes:** `createPrintLayout` calls `nestContours` with
`{ width: usableWidth, height: usableHeight }` (paper minus margin). Each returned bin is
one page, in bin order, pieces translated by the bin offset.

- Objective is page count: fill the page, open the next only when a piece fits nowhere —
  the "new bin" semantics upstream counted with `fitness += 1`.
- The oversized-piece tiling branch (`piece.width > usableWidth || piece.height >
  usableHeight`) keeps its own path, untouched; `sheetTileGrid` / `tileSheetToPages` are
  not involved.
- `PIECE_GAP_CM` (0.35) stays the print gap; `FULL_PATTERN_GAP_CM` (0.5) stays the yard
  gap. Two numbers, two paths, nothing shared to confuse.
- `createFullPatternLayout` (free sheet; also `NestingStrategy.nest`) routes through the
  core with a `targetWidth` bin and then trims to `usedHeight`; the shelf-pack body is
  deleted, not kept behind a flag.

**Why separate:** the two paths disagree about the bin *and* the objective (auto height
vs fixed height, yards vs pages). The old plan collapsed them into "one counting rule",
which is exactly where a change to one silently moved the other. Shared **core**,
separate **adapters**, separate **tests**.

### 5.1 What the print path can actually win — measured

`nesting/bench/bench.mjs`, same fixtures, per-template pieces (what print nests),
gap 0.35, margin 0.8:

| Fixture | Paper | Pieces that fit a page | Shelf pages | BL pages |
|---|---|---|---|---|
| agumon | A4 / Letter | **0 of 15** — every piece is tiled | — | — |
| agumon | A3 | 4 of 15 | 3 | 3 |
| umbreon | A3 | 4 of 14 | 2 | **1** |
| umbreon | A4 / Letter | 2 of 14 | 1 | 1 |
| miltank | A4 | 4 of 17 | 3 | 3 |
| miltank | A3 | 7 of 17 | 3 | 3 |

Two conclusions, both load-bearing:

1. **Print page count is dominated by tiling, not packing.** A 36×86 cm piece on A4 is
   `columns × rows` pages no matter how well anything nests. Nesting only touches the
   small-piece remainder.
2. **These fixtures cannot prove the print win** — they are large-piece documents. Phase 3
   therefore needs its own fixture (a many-small-pieces document) before it can claim
   "fewer pages". Until then the phase ships *parity*, which is what the table above
   shows.

That is also why the print path must not be validated by the Size fixtures, and why one
shared path would have hidden this: the Size numbers are excellent and would have
"passed" the print change without testing it.

## 6. Files

| File | Change |
|---|---|
| `app/src/features/print/contourNest.ts` | **new** — the algorithm, pure |
| `app/src/features/print/contourNest.test.ts` | **new** — core invariants |
| `app/src/features/print/printLayout.ts` | `cutLoops` on `PrintPiece`; yard/paper/full-pattern bodies call the core; shelf-pack deleted |
| `app/src/features/print/cuttingLayout.test.ts` | Size path — extended in place with the nest-cache reset; no duplicate `yardNest.test.ts` |
| `app/src/features/print/paperNest.test.ts` | **new** — Print path only |
| `app/src/features/print/printLayout.test.ts` | `cutLoops: []` added to the `PrintPiece` test builder; no coordinate rebaselining was needed |
| `app/src/features/print/__fixtures__/nest/*.json` | **new** — the 3 real-contour fixtures from the old lab (63 KB total) |
| `nesting/bench/bench.mjs` | **new** — reproduces every number in this doc in ~3 s; not shipped |
| `nesting/bench/nfp-cost.mjs` | **new** — reproduces the §1 "why not NFP" numbers; not shipped |
| `app/tsconfig.app.json` | `resolveJsonModule: true` so the fixtures can be imported by tests |

No dependency added. `clipper-lib` is already a dependency and already the offset engine
(`clipperOffset.ts`).

## 7. Phases and gates

| # | Phase | Exit gate |
|---|---|---|
| 0 | Plan sign-off (this doc) | answers to §10 |
| 1 | `contourNest.ts` + core test | no inflated overlap · inside bin · deterministic · oversize → `unplaced` · empty → empty · 0 gap-clash on all 3 fixtures |
| 2 | **Size** wiring + `yardNest.test.ts` | real fixtures → **3 / 2 / 4 yd** (never worse than 4 / 3 / 5) · every copy+flip footprint present · worst case < 2 s |
| 3 | **Print** wiring + `paperNest.test.ts` | parity first: page count ≤ today on every real fixture · oversized branch byte-identical · gap still 0.35; then a small-piece fixture must show ≥ 1 page saved |
| 4 | Measure, then decide sync vs worker | record `getBakedEstimates` cold cost: < 250 ms ships sync, otherwise worker + "computing…" (`geometry.worker.ts` pattern) |
| 5 | Full suite + visual A/B | `npm test` green; `CuttingPreview` and `PrintStudio` sheets compared side by side |

Phases 2 and 3 are independently landable and independently revertable. That is the point
of the split.

## 8. Checks

`contourNest.test.ts`
- inflated contours pairwise disjoint → real gap ≥ gap (audited on fixture data)
- every placement inside `bin` (with margin)
- same input twice → identical output
- piece bigger than the bin → `unplaced`, geometry untouched
- `pieces: []` → `{ bins: [], unplaced: [] }`, no throw
- degenerate contour (< 3 points / zero area) → `unplaced`, no throw

`yardNest.test.ts` (Size)
- agumon / umbreon / miltank → `3 / 2 / 4` yards
- `copies + flippedCopies` footprints all placed (the rule forecast and preview share)
- bolt narrower than the widest piece → `unplaced`, no loop

`paperNest.test.ts` (Print)
- page count ≤ shelf-pack baseline on the same document
- piece wider than the paper still takes the tiling branch, `tile` set, one piece per page
- gap between two placed pieces ≥ 0.35

## 9. Non-goals and risks

- **No rotation in v1** (grain held). 180° is the only later candidate and costs one line
  (candidate-rotation list) if it ever buys a yard.
- **No part-in-part / holes.** The outer cut contour is the footprint; holes are still
  drawn, just not nested into.
- **No optimality claim.** BL is greedy; on these three fixtures it already ties the GA.
  If a future document loses a yard to ordering, the upgrade is N seeded orderings
  through the same core, not a GA.
- **Clipper scale `1e4` units/cm (1 µm).** The offset path uses `1e6` for sub-millimetre
  offsetting; nesting does not need it and pays 4–5× in wall time. Stated so nobody
  "fixes" it back.
- **Regressions to watch:** `printLayout.test.ts` pins shelf-pack coordinates; those
  assertions get re-baselined deliberately.
- **Attribution:** still MIT-derived in spirit from `nesting/SVGnest/` (kept as reference),
  but the shipped code is not a port of `geometryutil.js` —
  `app/THIRD_PARTY_NOTICES.md` gets a line saying so.

## 10. Decisions needed

1. **Algorithm** — bottom-left on real contours (ties the GA at 1.6 s, prototyped and
   measured above), or keep pursuing a literal SVGnest port (NFP + GA) with a primitive
   that measures 78–250 ms per pair?
2. **Size panel cost** — ship synchronous nesting (≤ 2 s, no async plumbing), or go
   straight to a worker + "computing…" state?
3. **180° rotation** — allow it for grain-symmetric pieces? Free in the core, changes the
   printed layout.


## 11. Outcome (lab only — app wiring reverted)

Planned phases were built, measured, then **unwired at the user's request**: `printLayout.ts`
and `clipperOffset.ts` are back to their committed shelf-pack / offset bodies, so
`SizeWorkspace` and `PrintStudio` behave exactly as before. What stays in the tree is the
nesting research, all untracked and unreferenced by the app:

The comparison harness lives in **`nesting/lab/`** (see its `README.md`): it clones the Size
and Print workspace *policies* — not the React widgets — and runs three arms
(shelf-pack / `contourNest` / headless SVGnest) over the three real documents, auditing gap,
overlap and bounds on every arm and writing `out/REPORT.md` plus one SVG per layout.

| Path | What |
|---|---|
| `app/src/features/print/contourNest.ts` | the nester (`nestContours`) — self-contained, imports `clipper-lib` directly |
| `app/src/features/print/contourNest.test.ts` | geometry + real-fixture audit (8 tests) |
| `app/src/features/print/__fixtures__/nest/*.json` | agumon / umbreon / miltank cut contours |
| `nesting/bench/bench.mjs`, `nfp-cost.mjs` | yard/page counts + the NFP cost measurement |

Nothing imports `contourNest.ts`, so it is tree-shaken out of the bundle and the app is
byte-for-byte the pre-nesting behaviour. **To wire it later**, per §4/§5: call
`nestContours({ pieces, bin: { width: bolt, height: 'auto' }, gap, margin })` inside
`createYardLayout` / `fitYardLayout` (yards = `max(minYards, ceil(usedHeight / YARD_CM))`,
one call, no yard loop) and `nestContours({ …, bin: { width: usableWidth, height: usableHeight } })`
inside `createPrintLayout` (one bin = one page). Re-add a parity test at that point —
`printLayout.test.ts` and `cuttingLayout.test.ts` still hold the pre-revert expectations.

**Size path, as measured** — nesting once and *measuring* `usedHeight` instead of walking
yard counts upward is what removes the 600 s-per-attempt timeout class from §1, not the
algorithm swap alone.

| Fixture | pieces | shelf-pack | nester | cut-area floor | util | cold nest |
|---|---|---|---|---|---|---|
| agumon | 24 | 4 yd | **3 yd** | 1.44 yd | 48.2 % | 256 ms |
| umbreon | 25 | 3 yd | **2 yd** | 1.16 yd | 57.8 % | 97 ms |
| miltank | 31 | 5 yd | **4 yd** | 2.27 yd | 56.7 % | 541 ms |

Zero gap clashes, zero cut-contour crossings, zero pieces outside the bin, zero unplaced,
on all three. `usedHeight` 238.6 / 181.2 / 355.7 cm → 3 / 2 / 4 yd. The `cold nest` column
is an isolated run; under the full suite's parallel load the same nests measure
564 / 239 / 1178 ms, so compare like with like before calling a change a regression.

**Print path, as measured** — parity or better (A3: agumon 3 → 3 pages, miltank 3 → 3,
umbreon 2 → 1). The oversized tiling branch is independent of the nester. The §5.1 reality
stands: only 2–7 of 14–17 pieces fit a page, so most of a print job is tiling either way —
the gain there is correctness of the fits, not page count.

**Three bugs the fixture test caught**, all fixed in `contourNest.ts` and covered:
1. Flipped instances carry reversed winding, so Clipper's positive offset *shrank* them
   and silently ate the gap. Normalized with `counterClockwise()` before `inflate`.
2. Sliver threshold `0.5 cm²` discarded real crossings. Now `1e-5 cm²` — enough to drop
   integer-rounding dust at scale `1e4`, nothing more.
3. `drop()` used to accept a still-colliding position when the 80-attempt cap ran out. It
   now tracks `settled` and rejects an unsettled candidate instead.

**Performance changes the 100-copy case forced:**
- `drop()` breaks as soon as a candidate rests on the floor, and skips candidates whose
  bbox bound (`yFloor`) cannot beat the best y — kept, they live in `contourNest.ts`.
- A single-slot `nestYard` cache in `printLayout.ts` (same contract as `forecastBake`) was
  part of the revert. Re-add it when wiring, or the forecast row and the cutting dialog
  will nest the same document twice per render.

**§10 Q2 answered by measurement:** ship synchronous. Cold nest is 97–541 ms on the largest
real fixture; a single-fabric document pays that once per edit *only if the caller caches*.
The trigger for the worker upgrade is a documented multi-fabric document staying over
~250 ms *per fabric* with that cache in place; at that point the `geometry.worker.ts`
pattern plus a "computing…" state is a contained change behind `fitYardLayout`.

**Tests deliberately not written:** no `yardNest.test.ts` and no `paperNest.test.ts`.
`contourNest.test.ts` owns the geometry and the real-fixture audit, `cuttingLayout.test.ts`
already owns the Size adapter contract, and a Print-page test would only cover wiring that
is now reverted. Add the wiring test with the wiring.

**One unrelated fix left in place:** `sampleProject.test.ts` imports the shipped OBJ in
~7 s and fails vitest's 5 s default on this machine (verified: the suite is red without it,
green with it, nesting unrelated). It carries an explicit `30_000`.

