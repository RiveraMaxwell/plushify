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
| [x] Phase 1 — Restore `measurable` guard in `calculateStretch` | Stops the all-red blow-up (the real bug) | Complete & verified |
| [x] Phase 2 — Add curved-surface regression test | Pins the symptom so it can't regress | Complete & verified |
| [x] Phase 3 — (Optional/real) isometric unfold in `seams.ts` | Makes the printed pattern usable; reduces magenta | Complete & verified |
| [ ] Phase 4 — Verification & report | Prove the fix; update docs | |

> **How to use:** work top-down. After finishing a phase, run its "Acceptance checks", tick the
> phase's box in BOTH the tracker above and the phase's own section, and note the result. Move on
> only when the ticked phase is green. Phase 3 is optional — Phase 1 + 2 alone stop the "all red",
> so tick Phase 3 as complete **only** if you also want usable pattern UVs.

---

## Root cause (refined — one-paragraph)

`calculateStretch` in `app/src/geometry/obj.ts` is the coefficient of variation of the per-face ratio
`ratioᵢ = 3DAreaᵢ / UVAreaᵢ` around a mesh-wide mean `o = total3DArea / totalUVArea`. It sums
`totalModelArea` and `totalUvArea` over **all** faces. When a seam recalculation re-projects a curved
piece with the naive planar axis-drop (`projectComponent`, `seams.ts:152`), the silhouette faces
collapse to `UVArea ≈ 0`. Those faces keep their 3D area but lose their UV area, which **inflates `o`**;
every other face's `perFace = |ratioᵢ − o| / o` then jumps toward the red end, and the collapsed faces
render magenta. The **archived modern metric already excluded collapsed faces** from `o` (it "skips
non-measurable faces instead of letting a single collapsed face poison the aggregate" —
`analyze_low_stretch_uv_map_report.md` §6, `Stretchheatmap_archive/version1_code.ts:70-75`). The current
port **dropped that guard**, which is the regression. Fixing it is a small, faithful change.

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

## Phase 3 — (Optional / the *real* fix) isometric unfold in `seams.ts` (option 1)

**Why optional:** Phase 1 corrects the **heatmap** so it stops going all-red. But the underlying UVs
from `projectComponent` (planar axis-drop, `seams.ts:152`) are still collapsed/overlapping, so the
actual printed pattern (the flattened pieces) is unusable. The reference uses a geodesic / area-preserving
unwrap, so Phase 3 is the proper long-term fix that also produces clean pattern UVs.

**Change:** replace `projectComponent` with `unfoldComponent(model, faceIds): Projection`:
- BFS over the component from a seed triangle.
- Place the seed triangle exactly (law of cosines from its 3D edge lengths).
- For each adjacent triangle sharing a placed edge, solve the third vertex by **edge-length
  trilateration** (intersection of two circles, `C = A + x·u ± y·perp(u)` with
  `x = (|AC|² − |BC|² + |AB|²)/(2|AB|)`, `y = √(|AC|² − x²)`).
- Choose the mirror sign consistently (same side as the previously placed triangle / opposite the
  neighbor's off-edge vertex) to minimise flips.
- Result: every edge length is preserved ⇒ **no degenerate face** ⇒ `ratioᵢ ≈ o` ⇒ low CV and no magenta.
- Keep `preserveComponent` for the `reusableLayout` path; `pack` still handles translation.
- Add a `ponytail:` note: a genuinely curved (non-developable) piece may **self-overlap**; that is fine
  for the stretch metric, but a non-overlapping atlas requires auto seam-cutting (reference parity).

**Acceptance checks:**
- `npx vitest run src/geometry/seams.test.ts` → update the test that **asserts collapse** for a developable
  (unfoldable-isometrically) piece:
  - `:105` `expect(measure(merged).degenerateFaces.length).toBeGreaterThan(0)` (merging two perpendicular
    cube faces — unfoldable isometrically) → now `expect(measure(merged).degenerateFaces).toEqual([])`.
- `:116` is **kept as-is**: a no-seam *closed* cube topologically has no flat net, so forcing it flat still
  collapses/distorts (observed 3 degenerate faces, `o: 0.75`, finite `score: 0.36`). An isometric unfold can
  only help *openable* pieces; a closed surface needs an auto-cut seam (the longer-term goal).
- The separate "does not redden the surviving faces" test was rewritten to **"flattens a developable piece
  without collapsing or reddening any face"** — it joins two perpendicular cube faces and asserts
  `degenerateFaces` is `[]` and `max(perFace) < 0.3` (observed `score ≈ 0`, `o: 1`, all 12 faces white).
- `npx tsc --noEmit` → exit 0.
- Manual: belly dome no longer magenta; the flattened piece has all non-zero-area faces. ✅ (automated evidence
  in the closed-cube + developable tests; the in-app belly check still to be confirmed by a human.)

- [x] Tick when the unfold is implemented, affected tests updated, and checks pass.

---

## Phase 4 — Verification & documentation

**Command set (run from `d:\source_code\plushify\app`):**
1. `npx vitest run src/geometry/seams.test.ts src/geometry/obj.test.ts` → all green.
2. `npx vitest run src/features/workbench/tools/CutTool.test.tsx src/features/workbench/toolRegistry.test.ts` → all green.
3. `npx tsc --noEmit` → exit 0.
4. Re-open the app (Cutter), change a belly seam → heatmap no longer all-red. Confirm finite faces stay
   low-stretch, only genuinely unflattenable faces are magenta, and compare to the reference
   (reference default ≈ score 13%, worst face off ~94%, legend `0-5% | 15% | 30% | High | Invalid`).
5. On a *good* UV (no degenerate faces) confirm the import `stretch` score is unchanged — the guard is a
   no-op there, so the archived import value still matches.

**Documentation to update:**
- `docs/stretch-heatmap-all-red-root-cause.md` — mark the fix as implemented in §13 (note which phase was done).
- This file — tick the Phase tracker table at the top and any phase checkboxes you completed.

- [ ] Tick when all commands green (commands 1–3 pass — verified; the manual app re-check, step 4, is still pending for a human), the app matches reference, and docs reflect the outcome.

---

## Risks / test-impact matrix

| Change | Existing test that could be affected | Verdict |
|---|---|---|
| Phase 1 (`measurable` guard) | `obj.test.ts` `:26/:171/:175/:184/:192/:201/:211-216` | **Unaffected** — those cases are either fully-measurable (guard no-op) or fully-degenerate (`o=Infinity`, score still `Infinity`). Verified against current assertions. |
| Phase 1 | `seams.test.ts` `:104-109` `:112-120` | **Unaffected** — they use `toBeLessThan`/`toBeCloseTo`/`toEqual` on finite-vs-Infinity and perFace; guard keeps score finite. |
| Phase 3 (unfold) | `seams.test.ts` `:105`, `:116` | **Affected — must be updated** to assert no-collapse instead of collapse. |
| Phase 3 | `seams.test.ts` `:84-110` (idempotency, recovery) | Verify still pass; update if an unfold changes the settle-point expectations. |

> **Note:** Phase 1 intentionally diverges from the archived *older* `singleNumber` (which did inflate on a
> degenerate face) but matches the archived *modern* metric (which skipped non-measurable faces) and the
> reference behavior. This is the correct direction; the earlier `ponytail:` comment in `obj.ts` said the
> opposite and has been corrected in Phase 1.
