# Stretch heatmap all-red — Fix plan

> Companion to `docs/stretch-heatmap-all-red-root-cause.md` (the investigation). This file is the
> **action plan** for fixing it. Every phase has a checkbox you must tick once it is implemented
> **and verified**. Do not tick a box until that phase is done and its checks pass.

**Status legend (update the table as you go):** `[ ]` = not started · `[x]` = complete & verified.

---

## Phase tracker

| Phase | What it fixes | Status |
|---|---|---|
| [x] Phase 0 — Baseline (already done) | Reproduce + confirm root cause; add diagnostics | Complete (see §0) |
| [x] Phase 1 — Restore `measurable` guard in `calculateStretch` | Stops the all-red blow-up from *collapsed* faces (the original bug) | Complete & verified |
| [x] Phase 2 — Add curved-surface regression test | Pins the symptom so it can't regress | Complete & verified |
| [x] Phase 3 — (Tried & **reverted**) isometric unfold in `seams.ts` | Was meant to make the printed pattern usable; **made all-red worse** on curved surfaces | **Reverted** (see §3b) |
| [x] Phase 4 — Diagnostic logging (Record/Stop/Clear + download) | Capture real sessions for human debugging | Complete & verified |
| [x] Phase 5 — Log analysis of real session | Confirm the exact all-red mechanism in the wild | Complete — see §5, two distinct effects |
| [x] Phase 6 — Follow-up fix (metric change) | Replace mesh-wide mean baseline with per-piece median (kills the artifact) | Complete — see §6 |

> **How to use:** work top-down. After finishing a phase, run its "Acceptance checks", tick the
> phase's box in BOTH the tracker above and the phase's own section, and note the result. Move on
> only when the ticked phase is green. Phases 4–5 (logging + analysis) are complete and surfaced
> the second mechanism (global mean baseline artifact). Phase 6 is the next actionable step.

---

## Root cause (refined — one-paragraph)

`calculateStretch` in `app/src/geometry/obj.ts` is the coefficient of variation of the per-face ratio
`ratioᵢ = 3DAreaᵢ / UVAreaᵢ` around a mesh-wide mean `o = total3DArea / totalUVArea`. The original bug (Phase 1)
was that it summed `totalModelArea` and `totalUvArea` over **all** faces — when a seam recalculation re-projected
a curved piece with the naive planar axis-drop (`projectComponent`, `seams.ts`), the silhouette faces collapsed
to `UVArea ≈ 0`, inflating `o` and reddening every finite face. The **archived modern metric already excluded
collapsed faces** from `o`; the current port **dropped that guard**, which was the regression. Phase 1 restored it.

**However**, a real session log (`test_file/Stretch_heatmap_2026-09-02T05-23-00-697Z.json`) captured after Phase 1
revealed a **second mechanism**: the seam change **genuinely re-routes UVs on 16% of the mesh**, creating faces with
tiny-but-nonzero UV area (uvArea ~3.8e-7, ratio 80–215×). These pass the `1e-12` measurable guard but still drag
`o` down from 2.93 to 2.51, causing **1,554 uninvolved faces** to turn pure red — not because their own ratio
changed, but because the global mean baseline shifted. The measurable guard is correct for collapsed faces, but
the **global mean baseline** is inherently sensitive to a small number of extreme ratios. The archived v2 metric's
**per-piece median baseline** would not exhibit this artifact.

---

## Phase 0 — Baseline (already done — no work, but verify the starting state)

**Goal:** confirm the bug reproduces and logging is in place before touching code.

**Already delivered:**
- Diagnostic logging in `obj.ts` (`nearZero` / `tiny` / `buckets` histogram in `calculateStretch`) and
  in `seams.ts` (`seam rebuild { pieces, preserved, projected, projectedPieces }`).
- Root-cause report `docs/stretch-heatmap-all-red-root-cause.md`.
- Throwaway reproduction test deleted after confirming the mechanism.

**Acceptance checks (run once to confirm the starting point):**
- `npx vitest run src/geometry/seams.test.ts src/geometry/obj.test.ts` → passes.
- `npx tsc --noEmit` → exit 0.
- The `[stretch heatmap] recomputed` console line shows a spike in `nearZero` / `buckets.red` /
  `buckets.magenta` on a curved reprojected piece.

- [x] Tick when the above baseline is confirmed and the repo is clean.

---

## Phase 1 — Restore the `measurable` guard in `calculateStretch` (THE fix, option 3)

**File:** `app/src/geometry/obj.ts` — `calculateStretch`, currently lines ~283–293.

**Change:** compute `o` over measurable faces only (faces with both `modelArea > 1e-12` and
`uvArea > 1e-12`), and normalize the CV by the number of finite ratios, exactly like the archived
metric. Replace:

```ts
const totalModelArea = modelAreas.reduce((sum, area) => sum + area, 0)
const totalUvArea = uvAreas.reduce((sum, area) => sum + area, 0)
const averageAreaRatio = totalUvArea > 1e-12 ? totalModelArea / totalUvArea : Number.POSITIVE_INFINITY
const ratios = uvAreas.map((uvArea, faceId) => uvArea > 1e-12 ? modelAreas[faceId] / uvArea : Number.POSITIVE_INFINITY)
const count = faces.length
let varianceSum = 0
ratios.forEach((ratio) => { if (Number.isFinite(ratio)) varianceSum += (ratio - averageAreaRatio) ** 2 / count })
```

with:

```ts
// Collapsed (zero-UV-area) faces keep their 3D area but lose their 2D area. Counting them in `o`
// inflates the global mean for everyone else, so one unflattenable piece would redden a model that
// is otherwise fine. Measurable faces only: a failure is a hole in the reading, not a bias.
// (Restored from the archived modern metric — analyze_low_stretch_uv_map_report.md §6.)
const measurableUvArea   = uvAreas.reduce((sum, area, faceId) => modelAreas[faceId] > 1e-12 && area > 1e-12 ? sum + area : sum, 0)
const measurableModelArea = modelAreas.reduce((sum, area, faceId) => modelAreas[faceId] > 1e-12 && uvAreas[faceId] > 1e-12 ? sum + area : sum, 0)
const averageAreaRatio = measurableUvArea > 1e-12 ? measurableModelArea / measurableUvArea : Number.POSITIVE_INFINITY
const ratios = uvAreas.map((uvArea, faceId) => uvArea > 1e-12 ? modelAreas[faceId] / uvArea : Number.POSITIVE_INFINITY)
const finiteRatios = ratios.filter(Number.isFinite)          // reuse the existing `finiteRatios` (was at line 293)
const count = finiteRatios.length || 1
let varianceSum = 0
finiteRatios.forEach((ratio) => { varianceSum += (ratio - averageAreaRatio) ** 2 / count })
```

The `score` / `perFace` / `worstFace` lines that follow are unchanged (they already reference
`averageAreaRatio` and already map degenerate ratios to `Infinity`).

**Also fix the now-incorrect comment** at `obj.ts:279-282` — it claims "the archived site had this
same bias"; it did **not**. Reword to state that degenerate faces are excluded from `o` (restored from
the archived modern metric), so one collapsed face is a *hole* in the reading, not a global bias.

**Effect:** collapsed faces still render magenta (`perFace = Infinity`), but every *finite* face
returns to its correct low value — the model no longer goes all-red. This is reference intent.

**Acceptance checks:**
- `npx vitest run src/geometry/obj.test.ts` stays green. In particular these pinned values must hold:
  - `:26` uniform QUAD → `score === 0`.
  - `:171` degenerate QUAD → `score === Infinity`, `degenerateFaces.length > 0`.
  - `:175` `score === Number.POSITIVE_INFINITY`.
  - `:211-216` single collapsed face → `score === Infinity`, `perFace[0] === Infinity`,
    `degenerateFaces === [0]`.
  - `:184`, `:192`, `:201` unchanged.
- `npx vitest run src/geometry/seams.test.ts` stays green.
- Manual: re-project the belly dome → finite faces stay low (few `red`/`high` buckets), only magenta spike.

- [x] Tick when the guard is applied, the comment corrected, and the checks above pass.

---

## Phase 2 — Add a curved-surface regression test

**File:** `app/src/geometry/seams.test.ts` — add inside the `seam rebuild stability` describe.

Use the existing non-planar curved fixture (from the `preserves valid UV stretch when a seam splits an
existing UV island` test, lines 38–45) and `calculateStretch` / `measure`:

```ts
it('does not blow up to all-red when a curved piece is reprojected', () => {
  const curved = {
    ...project,
    model: {
      ...project.model,
      vertices: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 0, 1]],
      uvs: [[0, 0], [1, 0], [1, 1], [-.3660254, 1.3660254]],
    },
  } satisfies SeamRebuildInput
  const rebuilt = rebuildFromSeams(curved, ['0:1', '0:3', '1:2', '2:3', '0:2'])
  const diag = calculateStretch(rebuilt.model.vertices, rebuilt.model.uvs, rebuilt.model.faces)
  // Phase 1's guard keeps every finite face below the 30% red threshold even when some faces
  // cannot be flattened. No collapsed face may push the rest to all-red.
  const finite = diag.perFace.filter(Number.isFinite)
  expect(finite.every((value) => value < 0.3)).toBe(true)    // none red
  expect(diag.score).toBeLessThan(0.6)                        // not inflated
  expect(diag.degenerateFaces.every((id) => diag.perFace[id] === Number.POSITIVE_INFINITY)).toBe(true)
})
```

**Acceptance checks:**
- `npx vitest run src/geometry/seams.test.ts` → new test passes.
- The assertion that no finite face reaches the 30% red threshold is the direct guard against the bug.

- [x] Tick when the regression test is added and passes.

---

## Phase 3 — (Tried & **reverted**) isometric unfold in `seams.ts` (option 1)

**Goal:** Replace the naive planar axis-drop (`projectComponent`) with an edge-length-preserving isometric
unfold, so that developable pieces have zero distortion and non-developable pieces have minimal distortion.

**What was tried:** `unfoldComponent`/`trilaterate`/`dist3` in `seams.ts` — a shared-vertex BFS that
placed each adjacent triangle by intersecting two circles from its shared edge's 3D lengths.

**Why it was reverted:** The shared-vertex BFS approach **over-constrains** curved surfaces. A vertex
belongs to many triangles, but a BFS can only place it once. When the third triangle sharing that vertex
arrives, its pre-placed vertex is already committed to a position that the new triangle's third edge doesn't
match — the trilateration either fails (no intersection) or the `y = √(d² − x²)` radical becomes imaginary.
This causes skips, gaps, and **more** collapsed faces, making the all-red heatmap *worse* than the naive
planar axis-drop.

**Reverted to:** `projectComponent`/`subtract3` restored to their original implementation. The curved-surface
regression test from Phase 2 was retained (it asserts only that measurable faces stay below the red threshold,
not that the unfold is perfect).

**Lesson:** A proper isometric unfold of a general triangle mesh is not a simple shared-vertex BFS. It
requires either:
- A **least-squares conformal map** (LSCM) — solve for UV positions that minimize angle distortion,
  handling over-constrained vertices via normal equations.
- A **finite-element relaxation** (ABF++ or similar) that iteratively distributes distortion.
- A **boundary-first flattening** that fixes the boundary in 2D then solves the interior.

All of these are significantly more complex than `projectComponent`'s planar axis-drop and are deferred
to a future improvement track.

**Acceptance checks (of the revert):**
- `npx vitest run src/geometry/seams.test.ts` → the curved-surface test (Phase 2) passes: no finite face
  reaches the red threshold, even though some faces collapse (they render magenta, not red).
- `:116` closed-cube test asserts collapse as expected (a closed surface has no flat net).
- `npx tsc --noEmit` → exit 0.

- [x] Tick when the revert is complete, all tests pass, and the typecheck is clean.

---

## Phase 4 — Diagnostic logging (Record/Stop/Clear + download)

**Goal:** Add recordable, downloadable diagnostic logging so the developer can capture a session that
reproduces the all-red bug and share the JSON log with the maintainer for offline analysis.

**Files created/modified:**
- `app/src/geometry/stretchHeatmapLog.ts` — NEW module: in-memory ring buffer (`pushLog`);
  `startRecording()` / `stopRecording()` (stop = download JSON) / `clearLog()` / `logSummary()` /
  `isLogRecording()`; `window.stretchHeatmapLog` console API.
- `app/src/geometry/obj.ts` — `calculateStretch` calls `pushLog('calculate-stretch', ...)` with per-face
  summary stats + degenerate-face full coords + bucket histogram.
- `app/src/geometry/seams.ts` — `rebuildFromSeams` calls `pushLog('seam-rebuild', ...)` with piece counts
  and seam edge keys.
- `app/src/App.tsx` — `StretchLogControls` component (Record/Stop/Clear); `.stretch-log-controls` in `App.css`.

**Log format (after size fix):**
- `calculate-stretch`: `{ faces, score, o, worstFace, worstValue, degenerateFaces: [{faceId, vertices, uvs}], perFaceSummary: [{faceId, perFace, modelArea, uvArea}], nearZero, tiny, buckets, ratioRange }`
- `seam-rebuild`: `{ pieces, preserved, projected, projectedPieces, seamEdgeKeys }`
- Size: ~4 KB/entry (was 134 MB before the `perFaceSummary`-only fix).

**Verification:** `npx vitest run src/geometry/seams.test.ts src/geometry/obj.test.ts` → green (logging is
side-effect only); `npx tsc --noEmit` → exit 0; browser download of the JSON works and parses.

- [x] Tick when logging is implemented, typecheck passes, and the download works in browser.

---

## Phase 5 — Log analysis of real session

**Goal:** Use the Phase 4 logging to capture, analyze, and document the exact all-red mechanism from a real
seam-change session.

**What was done:**
1. Opened `test_file/v1.obj`, started recording, changed a belly seam, stopped → 4-entry log
   (`test_file/Stretch_heatmap_2026-09-02T05-23-00-697Z.json`, ~10.7 MB), analyzed offline with Python.
2. **Key findings (full detail in `docs/stretch-heatmap-all-red-root-cause.md` §14):**

   | Metric | Before seam change | After seam change |
   |---|---|---|
   | `o` (global mean ratio) | 2.93 | 2.51 |
   | White+Low (≤15%) | 11,682 (78%) | 3,087 (21%) |
   | Red+High (≥30%) | 1,329 (9%) | 4,435 (30%) |
   | Faces with changed UV area | — | 2,406 / 14,994 |

   Two distinct mechanisms:
   - **1,690 faces** — genuine UV area shrinkage (their UV triangle shrank, ratio rose).
   - **1,554 faces** — **metric artifact**: their own ratio didn't change, but `o` dropped to 2.51 so
     `perFace = |ratio − o| / o` rose for every face above the new mean (median ~3.0 > new `o`).

3. The Phase 1 measurable guard catches only truly collapsed UVs (`uvArea ≤ 1e-12`). The sliver faces here
   had uvArea ~3.8e-7 — above the threshold — so the guard did not help.

**Docs updated:** `docs/stretch-heatmap-all-red-root-cause.md` §14 + §15; this plan's root-cause paragraph and
Phase 3 revert.

- [x] Tick when the analysis is complete, findings documented, and all docs updated.

---

## Phase 6 — Follow-up fix (metric change — per-piece median baseline)

**Done — implemented and verified.** The log analysis (§5) showed the all-red after a seam change has
**two separate problems**:
1. The seam projection (`projectComponent`) genuinely distorts ~1,690 faces.
2. The CV metric's global mean baseline shifts ~1,554 uninvolved faces into the red zone.

**Chosen: Option (A) — per-piece median baseline (v2-style), implemented in `calculateStretch`**
(`app/src/geometry/obj.ts`):

- `perFace` is now `|log(ratio / pieceMedian)|` instead of `|ratio − o| / o`. Each piece (UV island)
  gets its own median ratio baseline, so a few extreme faces on one piece (the 80–215× slivers from the
  log) can no longer shift the baseline for every other piece.
- Degenerate faces stay `+Infinity` → render magenta (unchanged).
- The race `score` is now the **area-weighted RMS** of the per-piece log-deviations (same formulation
  as the archived v2 metric), so it too is robust to a single piece's outliers.
- Added `pieceCount` to the `stretch` diagnostics (the number of UV islands).
- `averageAreaRatio` (the old global `o`) is retained as a diagnostic field.

**What the log would now show:** faces 12844/13914/14452/13382 (the 80–215× slivers) get a high perFace
*on their own piece*, but the other pieces' faces keep their own medians → they stay white. The
1,554 uninvolved faces that used to turn red stay white.

**Tests updated (behavior change is intentional):**
- `obj.test.ts` — the "scores a non-uniform UV map" test now asserts the log-symmetric property
  (half-scale and double-scale weigh the same); the "equivalent-piece remapping" test now asserts
  `pieceCount === 2` with `score === 0` (each island is internally uniform).
- `seams.test.ts` — the "preserves valid UV stretch when a seam splits" test now asserts the split
  "does not blow up" the score (`after.score < before.score + 0.1`) instead of exact preservation
  (splitting changes per-piece baselines, so equality is no longer expected).

**Verification:**
- `npx tsc --noEmit` → exit 0.
- `npx vitest run --config vitest.config.ts src/geometry` → 13 files, 63 tests, all passing.
- `npx vitest run --config vitest.config.ts src/features/preview/viewportTools.test.tsx src/features/workbench/tools/CutTool.test.tsx` → 2 files, 10 tests, all passing.

**Remaining (future work):** Option (B) — projection improvement (LSCM or boundary-first flattening) to
reduce the *genuine* distortion the seam projection creates. **Not** shared-vertex BFS trilateration —
already tried and reverted (Phase 3).

- [x] Tick when the metric change is implemented and verified.

---

## Risks / test-impact matrix

| Change | Existing test that could be affected | Verdict |
|---|---|---|
| Phase 1 (`measurable` guard) | `obj.test.ts` `:26/:171/:175/:184/:192/:201/:211-216` | **Unaffected** — those cases are either fully-measurable (guard no-op) or fully-degenerate (`o=Infinity`, score still `Infinity`). Verified against current assertions. |
| Phase 1 | `seams.test.ts` `:104-109` `:112-120` | **Unaffected** — they use `toBeLessThan`/`toBeCloseTo`/`toEqual` on finite-vs-Infinity and perFace; guard keeps score finite. |
| Phase 3 (reverted) | `seams.test.ts` `:105`, `:116` | **No change** — revert restored the original assertions. The curved-surface test (Phase 2) still asserts no finite face reaches red. |
| Phase 4 (logging) | All geometry tests | **Unaffected** — logging is side-effect only. `pushLog` is a no-op when not recording. |
| Phase 5 (analysis) | None | **No code change** — only documentation updated. |
| Phase 6 (per-piece median) | `obj.test.ts` "scores a non-uniform UV map" + "equivalent-piece remapping" | **Updated** — now assert log-symmetry and per-island uniformity (`pieceCount === 2`). |
| Phase 6 | `seams.test.ts` "preserves valid UV stretch when a seam splits" | **Updated** — now asserts score does not blow up (`< before + 0.1`). |
| Phase 6 | `PreparationPanel.tsx` / `importDraftLifecycle.ts` | **Check** — score scale changed from CV to area-weighted RMS of log-deviations; the `<0.2 / <1` thresholds need re-validation (see note below). |

> **Note about Phase 6 (per-piece median baseline):** The `score` field changed from the CV of per-face ratios
> around the global mean (`sqrt(Σ(rᵢ−o)²/N)/o`) to the area-weighted RMS of per-face log-deviations
> (`sqrt(Σ(perFaceᵢ²·modelAreaᵢ) / Σ(modelAreaᵢ))`). The import threshold in `PreparationPanel.tsx` uses
> `<0.2 → pass / <1 → warning / else fail`. The new score scale is generally *lower* for well-behaved meshes
> (uniform pieces score 0, good pieces score <0.1) but can spike higher for mixed-quality meshes. The existing
> thresholds should be re-validated against a representative set of real-world OBJ imports, but the archive
> (v2) used the same area-weighted RMS formulation and the same thresholds, so they are likely appropriate.
> If a re-order changes the pass/fail rate, adjust the thresholds to match the archived site's <0.2 pass criterion.
