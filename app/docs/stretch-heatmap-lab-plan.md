# Stretch heatmap — lab, history, and target design

Status: **lab live** (`/lab`) with interactive draft cutting and `cv` / `median` / `twolayer` modes; the
Cutter heatmap is still not restored (P5 gated on the P4 verdict below).

---

## 1. Why the current Cutter heatmap "doesn't work"

It is not broken — it is **gone**. In the live `app/src/App.tsx`:

- The `Model` component no longer takes `qualityValues` / `onQualityHover`, and there is no
  `heatmapColor` function anywhere in the file. The per-face vertex-coloring that drove the
  heatmap was removed.
- `Preview` still accepts a `showStretchHeatmap` prop, but nothing feeds it into the mesh; the
  only leftover is an unused `heatmapNoticeVisible` state (`App.tsx:399`).
- `useCutToolController.ts` still computes a `stretchDiagnostics` score, but it is the old
  **global-mean CV** metric from `geometry/obj.ts:calculateStretch`, and it is only used for a
  number, not for per-face coloring.

So `/workspace/:id?tool=Cutter` renders a fully working cut editor with **no stretch heatmap at all**.

## 2. The three historical heatmaps (and why each fell short)

All three live in the two archive folders the user pointed at. They share one signal:
`ratio(face) = 3Darea / UVarea`, and one shared green→yellow→orange→red gradient (`heatmapColor`).

| Version | Where | Baseline | Per-face value | Why it fell short |
|---|---|---|---|---|
| **v1 — SVD modes** | `Stretchheatmap_archive/version1_code.ts` | whole mesh | Jacobian singular values → stretch / compression / shape | Complex (2×2 SVD per triangle); "overall" still blends modes; **normalizes against the whole model**, so one unflattenable piece reddens everything. |
| **v2 — per-piece area balance** | `Stretchheatmap_archive/version2_code.ts` | per-piece **median** | `\|log(ratio / pieceMedian)\|` | Fixes the localization problem, but a *uniformly* bad piece scores 0 (every face agrees with its own median), so you **cannot compare distortion across pieces**. Was removed. |
| **CV port (the "replacement")** | live `geometry/obj.ts:calculateStretch` | whole-mesh **mean** `o` | `\|ratio − o\| / o` | Faithful port of the archived plushify.net metric. This is the one that produced the documented **all-red** bug. |

### The all-red root cause (from `Stretch heatmap/stretch-heatmap-all-red-root-cause.md`)

Two stacked mechanisms, confirmed by a captured real session log:

1. **Real distortion** — changing a seam re-runs `rebuildFromSeams` → `projectComponent`, a naive
   planar axis-drop projection. On a curved region (the plush belly dome) it collapses silhouette
   faces to near-zero UV area (ratio 80–215×) on ~16% of the mesh.
2. **Metric artifact** — the CV's *global mean* baseline `o = total3Darea / totalUVarea` is dragged
   by those extremes, pushing ~1,554 *uninvolved* faces into the red. So the whole model goes
   "all red + some magenta", and it **persists** because the corrupted UVs are saved on Apply.

A per-piece median baseline (v2) kills mechanism (2) but not (1). A Phase-6 "per-piece median"
change was written up in `Stretch heatmap/stretch-heatmap-all-red-fix-plan.md`, but the live
`obj.ts` still computes the global mean — and in any case the whole heatmap was stripped from the
UI afterwards.

### What the reference (plushify.net) did differently

The archived site never showed all-red because it used a **geodesic / area-preserving UV unwrap**
to flatten, not the local app's crude planar projector, and it computed the heatmap on UVs that
were never re-unfolded the way the local `rebuildFromSeams` does. The local app inherited the old
*metric* but added a weaker *UV-rebuild path* the reference never had — that mismatch is the defect.

## 3. What `/lab` is (live)

An experimental sandbox at **`/lab`** (route in `App.tsx`, link on the dashboard) for iterating on the
stretch metric **without touching the Cutter**. It runs the real interactive CutTool (vertex-path + knife,
Apply → the real `rebuildPattern`) on a `test_file` fixture or a saved project, entirely in memory: draft
edits, undo/redo, and an in-memory Apply are real; **nothing is persisted** and the Cutter path is untouched.

**Documents it can load:**
- **`test_file/*.riverify` (default, dev).** A dev-only Vite plugin (`stretch-lab-fixtures` in
  `vite.config.ts`) serves that folder over `/__lab/fixtures`, so testing uses the real fixtures
  (agumon, dragonite, grovyle, latias, miltank, primarina, umbreon) instead of whatever is saved in
  the browser. All seven carry a real `sourceMesh.model` with per-face `pieceId`.
- **Saved projects (fallback).** In a production build (no fixture route) the lab falls back to
  projects saved in the browser.

Files (all isolated under `app/src/features/lab/` unless noted):

- `labStretch.ts` — `calculateLabStretch(model, mode, lambda?)`. Pure, no three.js, no document session.
  Three modes so the artifact can be reproduced and compared side by side:
  - `'twolayer'` (default) — Layer A = per-piece median + log-ratio (archive v2, localizes distortion);
    Layer B = per-piece severity `|log(pieceScale / global median of piece scales)|`; combined
    `A + lambda * B` (lambda = 1 default). A uniformly-bad piece reads hot; one bad piece never reddens
    healthy ones.
  - `'median'` — per-piece median baseline only: localizes, but reads a uniformly-compressed piece ~0.
  - `'cv'` — global-mean CV (the old metric): reproduces the all-red artifact on demand.
  - Degenerate (unmeasurable) faces → non-finite → magenta; the area-weighted score ignores them.
- `labColor.ts` — the shared `heatmapColor` gradient, ported verbatim from the archive.
- `labFixtures.ts` — fixture listing/loading over `/__lab/fixtures`; `[]` when the route is absent.
- `Lab.tsx` — the page: project picker, mode/lambda-free mode select + heatmap toggle, stretch stats,
  fabric-impact readout, 3D heatmap-colored mesh, live seam/path/knife overlays, UV flat view.
- `LabSize.tsx` — fabric forecast on imported vs current UVs, mirroring the Size panel's math.
- `labStretch.test.ts` — runnable check pinning the key properties: uniform mesh scores 0; median
  localizes an outlier while global-mean CV reddens good faces; two-layer surfaces a uniformly-bad
  piece while healthy faces stay 0; lambda scales only piece severity.

Run it: `npx vitest run --config vitest.config.ts src/features/lab/labStretch.test.ts`.
Open it: `/lab` in the running app.


## 4. Requirements for the target stretch heatmap

What "works" has to mean something for this project. Proposed acceptance criteria:

1. **Live with the cut graph.** Reflect the *current* cut graph's actual pieces, not just the
   original imported UVs. (The completed cut-quality-heatmap plan made this exact point.)
2. **No all-red.** One bad piece (or one seam edit) must not redden the rest of the mesh.
   → per-piece normalization (v2-style median) is the floor.
3. **Comparable across pieces.** Unlike v2, a uniformly-bad piece must still read as bad.
   → needs a per-piece baseline *plus* a piece-level severity that does not self-cancel.
4. **Dart-guiding.** High area-error points at "add a dart here"; shear separable from area error.
5. **Robust.** A single degenerate face renders invalid (magenta) but never takes score to Infinity.
6. **Fast enough to update on every draft change** (before Apply), same cost as the current memo.

## 5. Proposed design (two-layer prototype in `/lab`)

A **two-layer metric**, implemented in `labStretch.ts` and exercised in `/lab`:

- **Layer A — per-face, per-piece (localization).** `|log(ratio / pieceMedian)|` as in v2. This is the
  "where inside this piece is it bad" signal, and it is artifact-free for one bad face among good ones.
- **Layer B — per-piece severity (comparability).** Each piece's median ratio vs the **global median of
  piece medians**: `|log(pieceScale / globalMedianPieceScale)|`. A uniformly-stretched piece has
  `Layer A ≈ 0` (every face agrees with its own median) but still reads hot via Layer B. Color input is
  the additive combine `LayerA(face) + lambda * LayerB(piece)`; `TWO_LAYER_LAMBDA = 1` is the shipped
  default and lambda is a function parameter, so blends can be tuned without code churn. No global-mean
  baseline, so one bad piece never reddens healthy ones.
- Degenerate faces are excluded from the score and drawn magenta, so one unflattenable face cannot take
  the score to Infinity or the mesh to all-red.
- **Open extension:** an "area + shear" toggle reusing the archive's separable `shapePerFace` idea for
  shear (dart signal vs full distortion). Not built.

## 6. Plan

| Phase | What | Where | Done when |
|---|---|---|---|
| **P1 — Diagnose** | Flip `/lab` between `cv` and `median` on real projects; confirm all-red reproduces in `cv` and disappears in `median`; capture what a "uniformly bad piece" looks like. | `/lab` (built) | We agree on what the target must show. |
| **P2 — Layer A + B in lab** | Add the additive two-layer metric behind a third mode in `labStretch.ts`; keep `cv`/`median` for A/B; lambda is a parameter. | `features/lab/` | A uniformly-stretched piece reads hot; a single outlier stays local; unit test pins both. |
| **P3 — Live cut-graph input** | Feed the lab the **draft** model + draft cut graph so the heatmap moves as cuts change, before Apply. | `features/lab/` (in-memory peek at draft) | Heatmap responds to cuts; nothing persists. |
| **P4 — Validate + tune** | Tune the Layer-B blend and thresholds on representative projects; re-check score scale against the `<0.2 pass` import threshold if reused. | `/lab` | Metrics/thresholds chosen; see §7 verdict. |
| **P5 — Adopt into Cutter** | Port validated `labStretch` into the Cutter viewport: restore `qualityValues`/`heatmapColor` on `Model`, wire the stretch `ViewportTool`, per-face coloring, legend, hover-inspect. **Only after P4 sign-off.** | `App.tsx`, `CutTool.tsx`, `useCutToolController.ts`, `App.css` | Cutter shows the target heatmap; `/lab` is the reference. |

Each phase is independently verifiable in `/lab`; P4 is done and recorded below. Nothing lands in the
Cutter until P5 sign-off.

## 7. Open questions for the discussion

- **Uniformly-bad piece:** resolved — two-layer reports it hot (Layer B), median alone hides it; lambda sweeps
  showed severe→hotter monotonically (see verdict below). Keep Layer B.
- **Area vs shear:** still open. Everything in the lab today is area-only (`ratio = 3Darea/UVarea`);
  shear separation (archive `shapePerFace`) is design, not built.
- **Cut-graph-driven:** the lab runs the draft cut graph live (cuts, undo/redo, in-memory Apply) and
  compares imported vs current-rebuild; it degrades gracefully on a fresh import with no pieces.
- **Score reuse:** not reuse-ready. The import/Preparation `<0.2` finding is `stretch.score >= .2` on the
  **legacy global-mean CV** scale (`src/features/preparation/importDraftLifecycle.ts`); lab scores are
  per-piece-normalized and diverge — imported agumon 0.177 and primarina 0.185 both land just under 0.2,
  while their projected rebuilds report 114.7% / 95.7% true flattening cost (different units/definitions;
  do not mix without a retuned, documented threshold).

### P4 verdict (2026-11-29, real fixtures via `test_file/*.riverify`)

Imported scores vs a full-rebuild `projectComponent` projection (deliberately the worst case — every
piece re-projected; a mid-session seam edit re-projects only pieces that lose their UV island, so
production values are lower). Legacy `calculateStretch` import values are the reference for the
`<0.2` finding:

| fixture | cv import | median import | twolayer λ=1 import | cv rebuild | median rebuild | twolayer λ=0.5→2 rebuild | degenerate imp/proj |
|---|---|---|---|---|---|---|---|
| agumon | 19.7% | 17.7% | 20.5% | 20568.3% | 114.7% | 114.7% § | 0/0 |
| dragonite | 12.0% | 11.4% | 15.0% | 23864.5% | 135.8% | 138.5→146.8% | 0/4 |
| grovyle | 17.5% | 15.3% | 17.1% | 16393.0% | 89.6% | 108.3→175.0% | 0/0 |
| latias | 9.4% | 10.0% | 13.0% | 22512.7% | 91.5% | 100.5→132.6% | 0/4 |
| miltank | 11.0% | 10.6% | 11.8% | 298737.4% | 142.3% | 142.3% § | 0/2 |
| primarina | 18.5% | 17.1% | 21.5% | 8937.4% | 95.7% | 97.4→107.8% | 0/0 |
| umbreon | 11.6% | 11.2% | 12.5% | 1805.9% | 74.2% | 74.2% § | 0/72 |
| sample | 12.0% | 11.4% | 12.6% | — | — | — | 0 |

§ Score already dominated by Layer A (no UV-split rebuild points), so λ-invariant here. Degenerates never
move the area-weighted score.

- **Findings:** artifacts reproduce (CV explodes on rebuild up to ~2987×, median does not); Layer B does
  its job (uniformly-bad stays hot, healthy faces stay 0, no CV-style leak); λ is not cosmetic — λ=2
  pushed grovyle 108.3%→175.0% and dragonite 135.8%→146.8% (monotone, no healthy-face reddening, no ∞).
  Default λ=1 kept; revisit only with saved-project spread. Import scale ≠ lab scale (per-piece
  normalized), so `<0.2` must not be reused on lab scores without retuning.
- **Gate for P5:** profile saved-project spread + record a documented threshold and λ choice here.
  Nothing lands in the Cutter until then; the legacy import finding is untouched.

---

## Addendum — the defect confirmed empirically (`/lab/recalc`)

The stretch heatmap was never the bug. The bug is **how the recalculate rewrites UVs**. `rebuildFromSeams`
(the Cutter's Apply / `rebuildPattern`) picks one of two UV paths per piece:

- **Reuse** (`preserveComponent`) — when `reusableLayout` is true: the piece's UV corners form one
  connected island *and* every face still has UV area. Keeps the imported UVs → heatmap unchanged.
- **Re-project** (`projectComponent`) — otherwise: a naive **planar axis-drop** (drop the axis with the
  strongest area-weighted normal, map the other two to UV). Collapses/stretches curved regions.

**Reproduction (real fixtures, real `seams.ts` code):**
- Plain Apply with the **same** cut graph on healthy fixtures (agumon / dragonite / grovyle): scores
  **identical before and after** (reuse path wins) — Apply alone does **not** corrupt.
- **Forced `projectComponent`** on every piece (the branch a seam edit hits when a piece can't keep its
  island): the old global-mean CV heatmap explodes —
  - **miltank**: cv **11.0% → 6027.6%**, red faces (>30%) **543 → 7378** of 14994.
  - **latias**: cv **9.4% → 1958.2%**, red faces **260 → 2452**.

This is the all-red. It matches the captured session log in `Stretch heatmap/stretch-heatmap-all-red-root-cause.md`.

**What this means for the metric:**

- The per-piece **median** kills the *artifact* (CV's global-mean baseline dragging *unaffected* pieces
  red). Where every piece is genuinely re-projected, median is also high — the P4 probe's full-rebuild
  projection measured 74–142% per-face — but in the real mid-session case only *some* pieces re-project,
  and median keeps the unaffected ones clean where CV reddens them.
- Median does **not** fix the *real* distortion (the projection is genuinely bad). That needs either
  (a) better flattening (LSCM / boundary-first) so re-projection isn't catastrophic, or (b) making
  sure Apply reuses UVs whenever possible. Metric and projection are two separate fixes.

`/lab` exposes the live levers — all real, in memory, nothing persisted:

- **Cut graph:** the real interactive CutTool (vertex-path + knife). `/lab` runs the real
  `rebuildFromSeams` on the draft graph and applies it in memory, so cuts, undo/redo and the Apply button
  are exercised without touching the Cutter.
- **Metric:** the select flips `cv` / `median` / `twolayer` on the same model, so the artifact (CV) and
  the real-distortion baseline (median) are directly comparable; degeneracy surfaces as magenta.
- **Cost side-effects:** the fabric-impact panel shows the same `fabricEstimatesFromScale` math the Size
  panel uses, on imported vs current-rebuild UVs.

No boxes "force `projectComponent`" or fake N-seam nudges: the lab shows real rebuilds only.

---

## 8. P6 — the real fix: LSCM flattener (lab-only, `flattenComponent`)

Metric tuning (P4) is not enough — the planar axis-drop is genuinely destructive. Porting an LSCM
flattener behind `flattenComponent` fixes the *source*, not the symptom.

### 8.1 What landed

- **`app/src/geometry/lscm.ts`** — `flattenLscm(model, faceIds): Map<vertexId, Vec2> | undefined`. A
  least-squares conformal map (Lévy et al.): per-triangle complex similarity constraint → sparse
  area-weighted least-squares → normal equations → Jacobi-preconditioned Conjugate Gradient. Two
  vertices pinned to fix similarity. Global least-squares means every vertex is pulled by all its
  triangles, so it does NOT hit the shared-vertex over-constraining that killed the earlier BFS
  unfold (tried and reverted — see `Stretch heatmap/…-all-red-root-cause.md` §13). Returns
  `undefined` on degenerate/unsolvable patches.
- **`app/src/geometry/seams.ts`** — additive only, shipped behavior unchanged:
  - `rebuildFromSeams` now delegates to `rebuildFromSeamsWith(project, requested, projector)`;
    the default projector is still `projectComponent` (planar). Shipped `rebuildPattern` is byte-identical.
  - `flattenComponent(model, faceIds)` — lab-only projector: LSCM with a planar fallback on failure.
  - `reprojectAll(model, projector)` — force-re-projects EVERY component through a projector (ignores
    the reuse path), so the lab can measure a flattener's own distortion end-to-end.
- **`app/src/features/lab/Lab.tsx`** — a "LSCM UV preview" checkbox (lab only): when on, the UV pane
  re-projects every piece through LSCM instead of the planar drop, and a `FlattenerCompare` readout
  scores planar-vs-LSCM on the same mesh. Nothing is shipped.

### 8.2 Two real bugs found while building it

1. **CG residual** — the residual update used `ap = A·direction` (plain CG) instead of `ap = AᵀA·direction`
   (CG on the normal equations). It diverged (residual → 2.5e18) and collapsed half the faces. Fixed to
   `applyTranspose(applyFree(direction))`.
2. **Unnormalized `e2`** — the local orthonormal frame used `e2 = cross(n, e1)` where `n` has magnitude
   2·area, so `e2` was `2·area`-long, corrupting every local 2D coordinate along the in-plane
   perpendicular. Only passed for the first axis-aligned test (where `|n|` happened to be 1). Fixed by
   normalizing `n` first. After this, a single triangle's angle error dropped from 0.6 rad to 3.3e-16.

Also added a Jacobi preconditioner — the free boundary makes the system ill-conditioned and plain CG
stalled at its iteration cap.

### 8.3 Verification (`lscm.test.ts`, 4 tests)

- Lone tilted triangle → angle error 3.3e-16 (exactly conformal).
- Flat right triangle → UV area matches 3D area (0.5).
- Two triangles of a flat quad → coupling consistent, error ~6.7e-16.
- **Half-cylinder (developable)** — the honest discriminator: LSCM unrolls it to worst-face angle
  error **0.0000**; the planar axis-drop measures **1.4066** (it collapses the near-vertical walls).
  That collapse is exactly the nearZero→all-red mechanism. LSCM total 0.000 vs planar 42.19.

`tsc -b` exit 0; geometry suite 77 passed (14 files, `seams`/`obj`/`labStretch` included — shipped
rebuild unchanged); lab tests 5/5; oxlint 0 warnings/errors. No new dependencies.

### 8.4 Next step (P6b — port to the shipped Cutter)

`flattenComponent` is validated on synthetic developable patches and lab-previewable on real fixtures
(`/lab`, LSCM toggle). Porting it into the shipped Apply path means changing
`rebuildFromSeams`'s default projector from `projectComponent` to `flattenComponent` — one line, but it
changes shipped `rebuildPattern` output, so it is gated behind eyeballing `/lab` first (same
heatmap-then-port pattern as P4→P5). Performance on full real meshes (up to ~15k faces) still needs a
check: CG is O(iterations × nnz) and currently uncapped at `free.length * 4`.
