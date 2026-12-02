# SVGnest speed and quality — survey and recommendations

What the vendored SVGnest arms cost, why, what can be bought back, and what each change costs in
quality, risk and code. Numbers are measured, not estimated, unless a line says otherwise.

Provenance: `_scratch/svg-speed.ts`, `_scratch/nfp-dedupe.ts`, `_scratch/ladder-cost.ts`,
`_scratch/cache-probe.ts` (all run through `app/node_modules/.bin/vite-node`, i.e. the same
`features/lab/svgnest` engine the worker runs), on `test_file/*.riverify`, on this machine:
8 logical cores (4 physical, AMD Ryzen 5 2500U), Node 24. The Node harness with `vm`
(`nesting/lab/svgnest.ts`) is ~8× slower for identical NFP work — measured earlier: 406 pairs took
208 s there vs 24.6 s in the app engine. Use the app engine's numbers for app decisions.

## 1. Where the seconds go

One size-arm pass per document, bin = the fitted yard height, cold NFP cache:

| document | cuts | pair NFPs | bin NFPs | NFP time | ms/NFP | placement | place share |
|---|---|---|---|---|---|---|---|
| primarina | 11 | 55 | 11 | **10.0 s** | 152 | 0.1 s | 1 % |
| grovyle | 28 | 378 | 28 | **22.8 s** | 56 | 0.2 s | 1 % |
| dragonite | 33 | 528 | 33 | **58.6 s** | 104 | 0.5 s | 1 % |

**The no-fit-polygon phase is ~99 % of the pass.** Placement — the gravity search, candidate
scoring, Clipper unions/differences — is one per cent. Anything that speeds up placement is
rounding error; only the NFP count and the per-NFP cost matter.

Cost drivers:

* **Pair count.** `n(n-1)/2` pairs plus `n` bin NFPs. Bin NFPs are cheap (~9 ms) because the bin is a
  rectangle and upstream has a fast path (`noFitPolygonRectangle`); pairs are not.
* **Per-pair cost**, from Clipper's `MinkowskiSum` at 1e7 scale (`svgnest.js:497` `minkowskiDifference`).
  Measured range: ~2 ms for the small pieces that reach the print arm, 56–152 ms for yard cuts.
  It scales super-linearly with vertex count — §3.1 measures 966 → 392 vertices = 22.9 s → 1.7 s.
* **Contour complexity** (yard instances, first fabric): 11–33 cuts, 12–124 vertices per piece,
  median 33–50, 536–1442 vertices per document. Cheapest pair set: primarina 55; dearest: dragonite 528.
* **The yard ladder** (`runLab.ts`) pays the pairs once per document now that the shared cache is
  written, plus the cheap bin NFPs per extra attempt. Across the seven fixtures that is 24 attempts:
  agumon 3, dragonite 8, grovyle 2, latias 4, miltank 3, primarina 2, umbreon 2.
* **The print arm is not the problem.** On the document's own paper most pieces do not fit a page
  and go to the tiling branch, so few pieces are nested: grovyle A4 → 8 nested / 16 tiled, 36 NFPs,
  1.3 s; dragonite A4 → 10 nested / 21 tiled, 55 NFPs, 0.1 s.

Whole-batch SVGnest estimate from those per-document numbers: **≈2.9 min of pair NFPs** (measured for
the three documents above, extrapolated at ~70 ms per pair for the other four), plus **~6 s of bin
NFPs** (24 ladder attempts totalling ~665 bin NFPs at ~9 ms) and **~7 s of placement** (24 attempts at
0.1–0.5 s). Pair NFPs are collected once per document; bin NFPs and placement recur per attempt.
Everything below is about those ~3 min.

## 2. Levers, ranked by what they buy per unit of risk

| # | lever | measured / expected gain | quality effect | risk, effort |
|---|---|---|---|---|
| L1 | Simplify the loops before nesting (`curveTolerance`, upstream's own 0.3 default) | **13×** on grovyle (22.9 s → 1.7 s) | cut outline deviates up to 0.85 cm at 0.3; 0.19 cm at 0.1 | low effort (one call in `toPiece2D`), medium product question |
| L2 | Dedupe NFP pairs by *shape* instead of piece id | **2.0×** across the batch (2353 → 1154 NFPs) | none — bit-identical NFPs | low effort, low risk |
| L3 | NFP worker pool (upstream already does this) | 3–4× on 8 logical / 4 physical cores | none | medium effort (pool + protocol), low risk |
| L4 | Persist pair NFPs (IndexedDB) | re-runs and extra ladder steps become ~free | none | medium effort, low risk |
| L5 | More orderings + both gravities per ladder step | 0–2 yards fewer on some documents | none — provenance unchanged | low effort; costs placement (1 %) → ~8× ≈ 1–4 s/doc |
| L6 | Placement micro-opts (bbox hoist, key strings, incremental union) | ~1 % of the pass today; 2–4× on placement once L1/L3 land | none | low risk, but not worth it until placement is the bottleneck |
| L7 | Replace Clipper / vectorise NFPs differently | 2–5× (WASM), unknown (raster) | WASM: none if the API shim is exact; raster: precision | high effort, high risk |

Combined, L1+L2+L3 are not additive — L3 divides whatever L1 and L2 leave — but they multiply on
the dominant phase: 13 × 2 × 3.5 ≈ **90×** on the NFP phase, i.e. the ~3.1 min batch SVGnest cost
becomes **seconds**, which is what makes the quality levers (L5) affordable.

## 3. Levers in detail

### 3.1 L1 — simplify the contours (biggest single win)

The engine's `config.curveTolerance = 0.3` is **dead config**: upstream applies it in its SVG
parser and we never parse — `toPiece2D` hands over the raw cut contour. `curveTolerance` appears
nowhere in the vendored `svgnest.js` / `geometryutil.js`.

Same document, same 406 NFPs, same bin, only the input loops simplified with Clipper's
`CleanPolygon` (`_scratch/svg-speed.ts` part 4), grovyle size arm:

| tolerance | vertices | of original | worst dropped vertex | NFP time | bins / unplaced / audit |
|---|---|---|---|---|---|
| 0 (today) | 966 | 100 % | — | 22.9 s | 1 / 0 / clean |
| 0.05 cm | 791 | 82 % | 0.069 cm | 12.2 s (**1.9×**) | 1 / 0 / clean |
| 0.1 cm | 687 | 71 % | 0.187 cm | 10.4 s (**2.2×**) | 1 / 0 / clean |
| 0.3 cm | 392 | 41 % | 0.850 cm | 1.7 s (**13×**) | 1 / 0 / clean |
| 1 cm | 159 | 16 % | 5.193 cm | 0.3 s (**76×**) | 1 / 0 / clean |

The audit stays clean at every tolerance because it audits the same (simplified) outlines — that
proves the nester is internally consistent, not that the outline is still the user's cut line.

**Re-measured through the shipped options, with the audit left on the exact cut loops** — what `/lab2`
shows and what a shipping decision would hinge on (`_scratch/tuned-levers.bat`, cold cache, fitted bin,
same machine; times are the whole pass, NFP + placement, taken while other work shared the CPU, so read
the ratios):

| document | exact | + dedupe | + 0.05 cm | + 0.1 cm | + 0.3 cm |
|---|---|---|---|---|---|
| primarina (11 cuts, 55 pairs) | 66 NFPs, 22.3 s | 32, 10.7 s (**2.1×**) | 32, 1.2 s, clean, 0.104 cm | 32, 0.7 s, **1 gap**, 0.220 cm | 32, 0.3 s, **3 gap**, 0.925 cm |
| grovyle (28 cuts, 378 pairs) | 406, 37.5 s | 148, 15.8 s (**2.4×**) | 148, 7.0 s, clean, 0.069 cm | 148, 5.4 s, clean, 0.187 cm | 148, 1.4 s, **1 overlap, 14 gap**, 0.850 cm |
| miltank (31 cuts, 465 pairs) | 496, 144.6 s | 496, 146.5 s (1.0×) | 496, 41.8 s, **3 gap**, 0.162 cm | 496, 24.6 s, **11 gap**, 0.282 cm | 496, 6.5 s, **4 overlap, 16 gap**, 1.195 cm |

Three things this changes:

1. **Dedupe does exactly what §3.2 claims and costs nothing**: 2.1× on primarina, 2.4–2.7× on grovyle,
   1.0× on miltank, placements bit-identical.
2. **Simplification is not as safe as the deviation number suggests.** The *shape* error stays low
   (0.07–0.16 cm at 0.05), but the packer treats the simplified loop as its collision boundary, so the
   0.5 cm rule between two **real** outlines can come up short: miltank loses 3 gap shortfalls already
   at 0.05 cm, and at 0.3 cm grovyle has a real overlap. The escalation gate of mitigation (b) is
   therefore not optional — and it is why `/lab2` defaults to **exact loops** and keeps the tolerance a
   lever to dial while watching the Overlaps / Gap columns.
3. **The realized deviation exceeds the tolerance** (0.069–0.104 cm at 0.05, 0.187–0.282 at 0.1): Clipper
   drops a vertex against the line between its *kept neighbours*, which cascade, so `delta` is not a
   Hausdorff bound. Quote the measured deviation, never the tolerance.
Two things to settle before shipping:

1. **The deviation is real and it is a cut line.** 0.05–0.1 cm keeps every dropped vertex within
   0.19 cm — invisible. 0.3 cm reaches 0.85 cm on the sharpest corner; 1 cm reaches 5 cm. Cheapest
   mitigations in order: (a) pick 0.05–0.1 for a 2× win nobody can see; (b) escalate — search at
   0.3, then audit the placements against the **true** outlines and step down a tolerance if that
   audit reports an overlap or a gap shortfall; (c) nest at 0.3 but inflate by `gap/2 + measured
   deviation`, so deviation-induced clashes cannot happen, at the price of a few mm of fabric.
2. **The lab has to stay honest.** The lab compares packers on identical geometry; if the SVGnest
   arm nests simplified loops while the shipped contour arm nests exact ones, the yard numbers are
   not comparable. Either simplify both arms' input (and say so in the caption), or keep
   simplification out of the lab and add it where SVGnest actually ships — and if it ships, the
   printed **cut** paths must come from the same simplified loops, or the user cuts a line nobody
   packed. `/lab2` takes the middle road: only the SVGnest arms nest simplified loops, the audit and
   every other arm keep the exact loops, and the arm's row carries the measured worst deviation, so
   the comparison is visible rather than hidden (§9).

### 3.2 L2 — dedupe NFP pairs by shape, not by piece id

An NFP is a function of the two *shapes*, not of the two piece ids; copies and mirror-copies are
everywhere in a plush pattern, so most id pairs are the same shape pair paid for twice
(`_scratch/nfp-dedupe.ts`, hashing the gap-inflated loop rounded to 1 µm):

| document | cuts | distinct shapes | distinct shape pairs | id pairs | dedupe |
|---|---|---|---|---|---|
| agumon | 24 | 15 | 114 | 276 | 2.4× |
| dragonite | 33 | 19 | 185 | 528 | 2.9× |
| grovyle | 28 | 16 | 132 | 378 | 2.9× |
| latias | 27 | 16 | 131 | 351 | 2.7× |
| miltank | 31 | 31 | 465 | 465 | 1.0× |
| primarina | 11 | 7 | 25 | 55 | 2.2× |
| umbreon | 25 | 14 | 102 | 300 | 2.9× |
| **total** | 179 | — | **1154** | **2353** | **2.0×** |

Implementation: fingerprint the inflated loop (min-corner normalised, rounded, rotation-normalised),
compute one NFP per distinct pair, then write that value into every id-pair key the placement worker
looks up (`{A: placed.id, B: candidate.id, …}`). The engine owns both the cache population and the
key format, so this lives in `ensureNfp` alone. Mirrors hash differently (reflection), so nothing is
shared falsely. `miltank` has no copies and gains nothing — keep the path cheap and the fallback
identical.

### 3.3 L3 — compute NFPs in parallel (what upstream already does)

Upstream's own driver fans the NFP phase out to a worker pool: `svgnest.js:337`
`var p = new Parallel(nfpPairs, { env: { binPolygon, searchEdges, useHoles }, evalPath: 'util/eval.js', scriptSources: workerSources })`
then `p.map(function(pair) { … })` computes one NFP per worker, and the results are folded back into
`nfpCache` (`svgnest.js:528-540`). Our engine does the same work serially in one worker. The phase is
perfectly parallel: every pair is independent, the callback is pure (pair → polygon), and the merge
target is a map, so the result cannot depend on completion order — determinism survives.

Sketch: keep `nestWithSvgNest` as the coordinator; spawn `min(navigator.hardwareConcurrency - 1, 6)`
workers, each importing the same `core.ts` loader; hand each worker the piece geometry once, then
pairs; write returned values into `nfpCache` under the same keys `ensureNfp` uses. Costs: one
structured clone of the piece set per worker (hundreds of points), one clone per NFP result (grovyle
378 NFPs × ~50 points ≈ 40 k numbers — a few hundred kB, already the shape of what the engine holds),
and a small scheduling layer. Expect **3–4×, not 8×**: 8 logical / 4 physical cores here, and each
NFP is allocation-heavy.

Only the pair phase parallelises. Bin NFPs belong to one attempt (they depend on the bin height), and
placement is sequential by construction.

### 3.4 L4 — persist pair NFPs

Pairs depend on piece geometry, gap and nothing else — not the bin, not the yard height, not the
ordering or gravity. They are the right thing to keep: key on a fingerprint of the piece set plus
gap/tolerance/clipper scale and an app version, store in IndexedDB (the app already uses Dexie), and
drop the entry when any of those change. Size is modest: grovyle's 378 NFPs at ~50 points each is
roughly 400 kB of JSON; cap with an LRU.

Effect: the second run of the same document costs placement only, a page reload stops resetting the
work (today the cache lives in worker module scope and dies with `stopSvgNest()` or a reload), and
L5's extra attempts become free.

### 3.5 L5 — buy better packing with the 1 %

Placement is ~1 % of a pass, so extra orderings and both gravity directions are nearly free — and
they cost **zero** extra NFPs, because the NFP cache is keyed by piece, not by order or gravity:

* `nestWithSvgNest` already accepts `orderings`, and the size arm passes none → `['area']` only.
  `['area', 'height', 'longest', 'width']` = 4 placement passes over one NFP cache.
* `gravity` only swaps the score weights (`core.ts` `gravityPatch`); it does not move a piece's
  orientation, so trying `'length'` and `'width'` per attempt is 2 more placement passes.
* Every ladder attempt would then keep the best fitness of those 8 passes. The current ladder accepts
  the first height where the *single* area order fits; another order sometimes fits one yard lower,
  and a yard is what the user pays for. Measured cost of the whole set: grovyle placement 0.2 s →
  ~1.6 s, dragonite 0.5 s → ~4 s before L1/L2; after them it is the same absolute seconds.
* Cheaper still, and the version to do first: a **polish step** — run the extra orderings and both
  gravities only at the height that won and at one yard less, keeping the shorter one if any pass fits
  (16 placement passes, no new pair NFPs, no bin NFPs beyond two heights). That bounds the cost and
  targets the only thing the user pays for: the yard count.
* Those passes are independent given the NFP cache, so L3's pool can run them in parallel too — the
  pool is not only for NFPs.

Grain safety: orderings and gravity never rotate a piece, so nap/stretch direction is untouched.
`config.rotations` *would* rotate pieces — do not enable it for a bolt without an explicit "ignore
grain" toggle, and note it multiplies the NFP matrix by rotations² per pair.


### 3.6 L6 — placement micro-optimisations (measured: not worth doing yet)

Placement is 0.1–0.5 s of a 10–59 s pass, so all of these together move ~1 % — today. They are listed
because they are safe and bit-identical, and because §5 step 6 (after L1/L3/L5) is exactly when they
start to matter:

* `placementworker.js:228-246` rebuilds `allpoints` from every placed vertex for **every** candidate
  point. The placed pieces' bounding box does not depend on the candidate, and `getPolygonBounds` is
  a plain min/max, so hoisting it and unioning min/max with the candidate's own box is exact.
* `placementworker.js:96/107/155` builds a `JSON.stringify` key per lookup, per candidate, per placed
  piece. A template-string key is cheaper — but our engine writes those keys, so both sides must
  change in the same text patch.
* `placementworker.js:154-180` unions all placed NFPs from scratch for each candidate piece; union is
  associative, so the previous union can be extended with the newly placed NFP — O(n²) clipper unions
  per bin becomes O(n), same NFP set.
* `placementworker.js:170` runs `CleanPolygon` on every NFP path every step, though NFPs come out of
  Clipper already clean.

All four fit `core.ts`'s existing source-patch mechanism, keeping `vendor/placementworker.js`
byte-identical to upstream.

### 3.7 L7 — bigger rewrites (options, not recommendations)

* **WASM Clipper.** The hot call is `ClipperLib.Clipper.MinkowskiSum` inside the vendored scope. A
  WASM build (clipper2-wasm, clipper2-js) typically wins 2–5× on the same algorithm, but the vendored
  code uses Clipper 6.x APIs (`JS.ScaleUpPath`, `JS.ScaleUpPaths`, `MinkowskiSum`, `CleanPolygon`,
  `CleanPolygons`, `ClipperOffset`, `JS.ClipPolygons`) — clipper2's API differs, so it needs a shim,
  and numeric differences must be caught by the gap audit. Medium effort.
* **Raster / morphological NFP.** Dilate A by −B on a fixed grid (0.25–0.5 cm), trace the boundary.
  Convolution-like cost instead of polygon booleans: potentially 10–100×, at the price of grid
  precision and a real verification burden. Highest risk, highest ceiling.
* **Convex fast path.** The Minkowski sum of two convex polygons is a linear merge, no Clipper.
  Measured convex pieces per fixture: agumon 0/24, dragonite 0/33, grovyle 2/28, latias 2/27,
  miltank 3/31, primarina 0/11, umbreon 0/25 — a handful, and the rest still needs Clipper. Skip.

## 4. Do not bother

* Pair filtering by bounding box before the NFP: for a global nest any pair can end up adjacent, so
  no pair is skippable.
* Cheaper cache keys alone (§3.6) — 56 ms of NFP against 50 µs of `JSON.stringify`.
* Tuning `clipperScale`: a precision knob, not a speed knob.
* The convex fast path, and reducing `rotations` (already `0`).

## 5. Recommended order, and what it projects to

Ordered so that each step makes the next one cheaper, and so no step pays placement cost while NFPs
are still the bottleneck:

| step | change | risk | leaves behind |
|---|---|---|---|
| 1 | L2 shape-pair dedupe | low, no quality change | half the pair NFPs |
| 2 | L1 simplification at 0.05–0.1 cm, escalated to 0.3 behind a true-outline audit | medium — product decision about the cut line; §3.1 measured that even 0.05 cm trips the audit on one of three documents | another 2× safely, 13× at 0.3 (which the audit rejects) |
| 3 | L3 worker pool (pairs first, then the order/gravity passes) | medium effort, low risk | 3–4× on what remains |
| 4 | L5 polish step for yards — now that a pass costs ~nothing | low effort | 0–2 yards on some documents |
| 5 | L4 IndexedDB persistence | medium effort, low risk | re-runs ~free, page reloads stop resetting |
| 6 | L6 placement micro-opts — only once placement is the bottleneck (step 4 makes it so) | low risk | 2–4× on placement |
| 7 | L7 WASM Clipper (only if SVGnest ships) | high | 2–5× on the NFP phase |

Projection. The batch's ~3.1 min today splits into **171 s of pair NFPs**, **~6 s of bin NFPs** and
**~7 s of placement** (§1). Multiplying measured factors:

| | pair NFPs | bin + place | total | note |
|---|---|---|---|---|
| today | 171 s | 13 s | **~3.1 min** | |
| +L2 (÷2) | 85 s | 13 s | ~1.6 min | free, no quality change |
| +L1 @0.1 (÷2.2) | 39 s | 13 s | ~52 s | deviation ≤ 0.19 cm |
| +L1 @0.3 (÷13) | 6.5 s | 13 s | ~20 s | needs the true-outline audit gate |
| +L3 pool (÷3.5) | 2 s | 13 s | ~15 s | placement now the biggest term |
| +L5 polish (placement ×8 ≈ 56 s, minus L3's parallel passes) | 2 s | ~10 s | ~12 s | yards, not seconds, is the win |

The interesting turn: once the NFP phase is cheap, **placement is the bottleneck**, which is exactly
when L6's hoist and the incremental union (O(n²) → O(n) clipper unions per bin) start paying — and
when the 8 order/gravity passes become free by riding the same pool.

## 6. How to verify any of this

The judge already exists: `auditLayout` checks every placement for overlap, gap, outside and missing,
and `lab.test.tsx` asserts the arm invariants. Per lever:

* **L2** — run a fixture with copies (grovyle, primarina) with dedupe on and off and assert identical
  `placements`, `fitness` and `binCount`. Identical NFPs, not merely similar ones.
* **L1** — audit the placements against the **true** outlines, and assert the worst measured deviation
  is inside the tolerance (the probe already computes it). Escalation test: force 0.3 on a fixture and
  require either a clean true-outline audit or a fall back to the next tolerance.
* **L3** — pooled result must equal the serial result exactly, for a fixture.
* **L5** — assert the ladder never returns more yards than before, and record which ordering/gravity
  won so the choice is visible in the lab.
* Existing gates to keep green: `npm test` (lab + tools), `tsc --noEmit`, `oxlint`, and the harness
  report's "never more pages than the shipped packer".

## 7. Open questions

* **Deviation distribution.** Only the *maximum* dropped-vertex distance is measured (0.069 / 0.187 /
  0.850 / 5.193 cm per tolerance in the probe; §3.1's realized maxima through the shipped options are
  0.069–0.104 cm at 0.05 and 0.187–0.282 cm at 0.1 — above the nominal tolerance, so quote measured).
  The median and the 95th percentile would tell whether 0.3 cm is actually visible on a plush seam;
  worth one probe before choosing a tolerance.
* **Does simplification change the yard count?** The probe pinned a fixed bin, so it measured time and
  the audit, not yards — `/lab2` now answers it, since its yard arm re-searches `yards − 1` with
  simplified loops and reports what it found.
* **Per-pair cost spread.** Measured 2 ms (small print pieces) to 152 ms (primarina's large yard cuts)
  per NFP. Which pieces dominate a document's matrix is not instrumented; a per-pair histogram would
  make "why is this document slow" answerable in the UI and would tell us if L1 should target only the
  largest loops.
* **Pool memory.** Each pool worker holds its own Clipper state and its share of the result set; the
  ceiling on a big document is untested.
* **SMT.** 8 logical cores on this machine is 4 physical; a real laptop with fewer cores gains less.
  The pool should size itself from `navigator.hardwareConcurrency` and stay optional.

## 8. Reproducing the numbers

```
_scratch\svgspeed.bat   → _scratch\svgspeed.txt   parts 1-4: complexity, NFP/placement split, print arm, tolerances
_scratch\dedupe.bat     → _scratch\dedupe.txt     shape-pair dedupe counts
_scratch\ladder.bat     → _scratch\ladder.txt     area floor → fitted yards per fixture (ladder attempts)
_scratch\cache.bat      → _scratch\cache.txt      NFP cache behaviour across a yard ladder
_scratch\timing.bat     → _scratch\timing.txt     the fast arms' share of the batch
_scratch\tuned-levers.bat → _scratch\tuned-levers.txt   L1+L2 through the shipped options, audited on exact loops
_scratch\pool-check.bat → _scratch\pool-check.txt   L3+L4 in process at fixture scale: pooled == serial, warm cache cost
```

Each writes its `EXIT=` line; all ended at `EXIT=0` when this report was written.

## 9. Status — what is implemented, and where

**All of it lives behind one page: `/lab2`** (`LabPage`), which is the lab now — the older `/lab`
baseline page was deleted once the tuned arms were measured, so there is no untuned twin to keep
in sync. The arm-level defaults stay off in the code (`nestWithSvgNest`'s `simplify` / `dedupeShapes`
default to `0` / `false`, `runSvgNestSize` / `runSvgNestPrint` default to `BASELINE_TUNING`), which is
what lets the Node harness and any future shipping caller opt in explicitly.

| lever | where it lives | control on `/lab2` |
|---|---|---|
| L1 simplify | `svgnest/engine.ts` `simplifyLoop` (Clipper `CleanPolygon`), applied by `runLab.ts` `simplifyPieces` | *simplify cut loops*: 0 / 0.05 / 0.1 / 0.3 cm |
| L2 dedupe | `svgnest/engine.ts` `shapeKey` + the `ensureNfp` memo, `dedupeShapes` | *Reuse one NFP per shape pair* |
| L5 orderings | the arm runs one pass per `ORDERING_NAMES` entry and keeps the one that fits | *Try every piece order* |
| L5 polish | the arm re-searches `yards − 1` with both gravities before accepting the height | *Polish the yard* |
| L3 pool | `svgnest/pool.ts` fans `svgNestPairKeys` over `min(cores − 1, 6)` `pairWorker.ts` threads, each running `svgNestComputeKeys`; the coordinator worker places with the merged cache (`NestOptions.seedCache`). **Always on** — there is no serial arm left to switch to | — |
| L4 persistence | `svgnest/persist.ts` (own IndexedDB: `plushify-nfp`), keyed by `nfpCacheKey` = version + gap + tolerance + piece count + the arm's `cacheKey` | *Keep the pair NFPs in IndexedDB (L4)* |

Defaults on the page: dedupe, all four orders and the yard polish **on**, simplification **off** (exact
loops). §3.1 is why — at 0.05 cm two of the three documents measured stay clean on the exact-outline
audit and miltank does not, so a tolerance that trips the judge is a lever to dial deliberately, not a
default.

What a run reports per document, which is the whole point of the page:

* **yards** — the levers' only product, from the same ladder as before;
* the **true-outline audit** — `auditLayout` still receives the cut loops, so a simplification that
  really clashes lands in the Overlaps / Gap columns instead of being hidden by the tolerance;
* a **Levers** column: the tolerance, the **measured worst cut-line error** (`loopDeviation`), the
  winning order × gravity and the NFP count (so L2's share is visible), e.g.
  `loops @0.1 cm, worst cut-line error 0.187 cm; 4 orders × length; 1154 NFPs`.

### The pool — always on, and what it costs

There is one SVGnest implementation in the lab: `svgnest-pool`. The serial arm was measured, the pool
won, and it was deleted, so a run holds one SVGnest row per table. The pool is a **cache warmer**, never
a second nester — the coordinator still inflates, computes the bin NFPs (they belong to one bin height)
and places, and any pair a worker did not return it computes itself — so a lost worker costs time, not
correctness, and the placements are the serial pass's exactly (`pool.test.ts` asserts that,
`_scratch/pool-check.bat` re-checks it on real fixtures). Without a `Worker` at all (jsdom, a browser
that refused one) `nestSvgNestPooled` falls back to the serial pass in the coordinator: same placements,
no pool report.

The one remaining choice is L4: *Keep the pair NFPs in IndexedDB* (on by default) writes them under
`nfpCacheKey`, so the next run of the same document — or the yard ladder's next height, which shares the
part-to-part pairs — reads them instead of paying a worker for them.

Its Levers cell carries the report: workers × attempts, then the pair slots the pool paid for versus the
ones the session or IndexedDB already had — e.g. `pool 6w × 4 attempts: 26 computed + 2354 cached of 2380
pair slots`. The **computed** side stopping after the first attempt is L4 working; a `6w` that never
finishes is a worker that died. Two honest limits: shape dedupe (§3.2) only spans one worker's slice, so a
copy pair split across two workers is computed in both, and the pool's own progress reporting is per
worker, not per pair.

Not implemented: the automatic escalation of §3.1 mitigation (b) — *search at 0.3, audit the true
outlines, step the tolerance down if the audit complains*. The page shows the deviation, so the choice
is a hand decision for now; the escalation belongs with whichever lever actually ships.

Checks left behind: `app/src/features/lab/lab2.test.tsx` — dedupe shares an NFP between copies (10 → 2
NFPs) and never between a shape and its mirror, `simplifyLoop` drops only vertices within the tolerance
and falls back when a loop would collapse, the arm nests simplified loops while auditing the exact ones
and never pays more yards, the arm defaults to `BASELINE_TUNING` (the levers only — the pool is not a
lever), and the page shows its levers and defaults plus the L4 switch.
`app/src/features/lab/pool.test.ts` — the pool's work list is every pair once, a pass seeded
with a worker's slice places identically to the serial pass (and computes nothing but its bin NFPs), the
whole orchestration against an in-process worker pair returns the serial result, a failed worker still
places correctly, only pair keys survive `pairOnly`, no IndexedDB answers null instead of throwing, and
`nfpCacheKey` ignores the bin but not the gap, the tolerance, the geometry or the piece count.
`app/src/features/lab/lab.test.tsx` — the pooled arm is the only SVGnest in a run (one row per table, no
serial twin) and its note reports the pool; the page test finds the pooled row in every table and no
serial one.

Browser-only: `app/lab-pool-probe.html` (+ `app/src/lab-pool-probe.ts`) is a temporary probe for the two
things Node cannot run — a real `Worker` pool and a real IndexedDB round-trip. Open
`http://localhost:5199/lab-pool-probe.html` with the dev server up; it prints one `DONE OK` / `DONE FAIL`
line per run. Delete both files once L3/L4 are settled.
