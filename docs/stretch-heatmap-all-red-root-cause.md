# Stretch heatmap goes all-red after a seam change — Root-cause investigation

**Date:** 2026-09-02
**Scope:** Plushify "Cutter" tool (`app/src/features/workbench/tools/`), the shared `Preview`/`Model` heatmap (`app/src/App.tsx`), and the geometry engine (`app/src/geometry/`).
**Status:** Root cause **confirmed** (code + empirical reproduction). Logging added. Fix not yet implemented (needs an area-preserving UV projection; see §12).

---

## 1. TL;DR

The stretch heatmap is **not** the thing that is broken. Neither is the seam *edit*. What breaks is the **seam recalculation** (`rebuildFromSeams`, run by **Calculate pattern / Apply**): for any piece that cannot keep its existing UV island, it re-projects the piece with `projectComponent`, which is a **naive planar axis-drop projection**. For a genuinely **curved** region (the plush belly dome), that projection **collapses the silhouette faces to ~zero UV area**. Because the stretch metric is the *coefficient of variation* of `3D-area / UV-area`:

1. Collapsed faces have `ratio = Infinity` → they render **magenta** (`#f04fc4`).
2. Their **3D area still counts** toward `o = total3Darea / totalUVarea` but their **UV area does not** → `o` is inflated.
3. A large `o` pushes **every other face** toward the **red** end of the white→red gradient.

So a single projected curved piece makes the whole model go **"all red + some magenta"**, and it **persists** because the rebuilt model (with the corrupted UVs) is what gets saved.

The reference site (plushify.net) does not show this because it uses a **geodesic / area-preserving UV unwrap**, which keeps curved regions flat with low distortion. The local app keeps the **old archived CV metric** but only has the **crude planar projector** to rebuild UVs — a mismatch the reference never had.

---

## 2. The symptom (Code A = local / Code B = reference)

| Panel | What is shown | Result |
|---|---|---|
| A1 / B1 | Seam untouched | Both show a normal heatmap (local live view: `score ≈ 13%`, worst face off by 94%) |
| A2 / B2 | Seam changed to a "better" seam | **B2 becomes *less* red**; **A2 becomes *all red*** |
| A3 / B3 | Seam changed back to the A1 seam | **B3 returns to normal**; **A3 stays all red** (worst) |

Two extra facts from the report:
- Reopening the project **does not** make it go back to normal (still red).
- The red is concentrated on the belly (the curved region) and appears as a web of many small triangles.

These two facts are the decisive clues. See §6 and §7.

---

## 3. The stretch metric and the color ramp

The heatmap is driven by `calculateStretch` in `app/src/geometry/obj.ts`. It is a **faithful port of the archived Plushify "low-stretch UV map"** (from `plushify.net-old_archived/_beautified_main.js` and described in `analyze_low_stretch_uv_map_report.md`):

```
o        = totalModelArea / totalUvArea            # global mean 3D/UV area ratio
ratioᵢ   = modelAreaᵢ / uvAreaᵢ                     # per-face ratio (Infinity if UV triangle collapsed)
score    = sqrt( Σ over finite ratios (ratioᵢ − o)² / N ) / o     # CV, the aggregate
perFaceᵢ = | ratioᵢ − o | / o                        # per-face deviation (drives the heatmap)
```

`heatmapColor` (`app/src/App.tsx`):

```ts
function heatmapColor(value: number): Color {
  if (!Number.isFinite(value)) return new Color('#f04fc4')   // magenta = degenerate/unflattenable
  if (value <= .05) return new Color('#ffffff')               // white  <= 5%
  if (value >= .3)  return new Color('#d9363e')               // red    >= 30%
  return new Color('#ffffff').lerp(new Color('#d9363e'), (value - .05) / .25)  // white→red
}
```

So "all red" = **nearly every finite face has `perFace ≥ 0.3`**, i.e. `|ratioᵢ − o| / o ≥ 0.3`.

Legend in the UI: `0-5% | 15% | 30% | High | Invalid`, which maps to the white→red ramp plus magenta at `Invalid`.

---

## 4. Data flow: when does the heatmap actually change?

In the Cutter the heatmap is **recomputed on every model change**:

- `useCutToolController.ts:39` — `stretchDiagnostics = useMemo(() => active && model ? calculateStretch(model.vertices, model.uvs, model.faces) : undefined, [active, model])`.

The key is what `model` is:

| Edit | Does `model` change? | Does the heatmap change? |
|---|---|---|
| **Path / vertex seam** (`choosePathVertex`) | **No** — only `draft.edges` change (`useCutToolController.ts:74`, `pushDraft({ model: draft.model, edges })`) | **No**. The draft still uses the original imported UVs. |
| **Knife cut** (`confirmKnife`) | **Yes** — `applyKnifeStroke` splices the mesh and interpolates UVs | Only slightly — a clean surface-preserving knife keeps the UV parametrization, so it should *not* blow up the CV by itself. |
| **Apply / "Calculate pattern"** (`apply()` → `rebuildPattern` → `rebuildFromSeams`) | **Yes** — the model's `uvs` are **rewritten** for re-projected pieces | **Yes — and this is where the all-red comes from** (§5). |

`useCutToolController.ts:128`:
```ts
const rebuilt = await rebuildPattern({ sourceMesh: { ...project.sourceMesh, model: draft.model }, ... }, draft.edges)
```
and `apply()` then persists `rebuilt.model` as the new `sourceMesh.model`, replacing the document's model.

`rebuildPattern` (`app/src/workers/processModel.ts:34`) runs **in a web worker** in the browser (`import.meta.env.MODE !== 'test'`); in tests it calls `rebuildFromSeams` directly. `apply()` then dispatches `{ type: 'replace-cut-result', model: rebuilt.model, edges: rebuilt.seamEdges, pieces, elements }` (`useCutToolController.ts:129`) which **replaces the saved model** — that is exactly where the corrupted UVs become the persisted document.

So the user-visible "seam change → heatmap change" is the **Apply / Calculate pattern** step. That matches the reference where "Calculate pattern" re-unfolds and recomputes quality.

---

## 5. Root cause: the planar re-projection collapses curved pieces

`app/src/geometry/seams.ts` — `rebuildFromSeams`:

```ts
const reuses = groups.map((faceIds) => reusableLayout(project.model, faceIds))
const projections = groups.map((faceIds, pieceId) =>
  reuses[pieceId] ? preserveComponent(project.model, faceIds)   // keep existing UV island
                  : projectComponent(project.model, faceIds))   // <-- re-project (naive planar)
```

- `preserveComponent` keeps the original UVs → heatmap unchanged.
- `projectComponent` (**seams.ts:152**) is called whenever `reusableLayout` returns `false`:

```ts
function reusableLayout(model, faceIds) {
  return uvConnected(model, faceIds) && faceIds.every((faceId) => uvFaceArea(model, faceId) > AREA_EPSILON)
}
```

`projectComponent` is just a **planar axis-drop**:

```ts
const normal = faceIds.reduce((sum, faceId) => sum + cross(b−a, c−a))   // area-weighted normal
const drop   = normal.map(Math.abs).indexOf(Math.max(...normal.map(Math.abs)))   // strongest axis
const axes   = [0, 1, 2].filter((axis) => axis !== drop)
points.set(vertexId, [vertex[axes[0]], vertex[axes[1]]])   // crude flatten, NOT a proper unwrap
```

For a **curved** region this is the problem:

- Faces whose normal is **near the drop axis** project well.
- Faces whose normal is **perpendicular to the drop axis** (the *silhouette/rim* of a curved surface) collapse to a **line** → `uvArea ≈ 0` → `ratio = Infinity`.

There are no authoring seams to cut the curved region into flat pieces first, so one big curved island simply cannot be laid flat by an axis-drop projection, and a chunk of its faces collapse.


---

## 6. Why it is "all red" and not just a few red faces

This is the subtle part, and it explains A2/A3 perfectly. The CV metric is **global**:

`o = totalModelArea / totalUvArea`

Collapsed faces contribute their **3D area to `totalModelArea` but ~0 to `totalUvArea`**. So:

- If a few faces collapse, `totalUvArea` drops while `totalModelArea` stays → **`o` inflates**.
- For the surviving normal faces, `ratioᵢ` is roughly the true local scale, but `o` is now much larger, so `perFaceᵢ = |ratioᵢ − o| / o` **jumps toward 1 (≈100%)**, which is deep red.

So the **entire curved region turns red**, not just the collapsed faces. The collapsed faces themselves render magenta. This is exactly the `buckets` signature we captured (see §8).

The archived report itself calls this out (`analyze_low_stretch_uv_map_report.md` §3.3 and §4.4): *"one collapsed UV triangle slightly inflates `o` without being penalized"* and *"a single strongly-distorted face raises the score for the whole model"*.

---

## 7. Why "reverting" and "reopening" don't fix it

The seams.ts code already has a **recovery guard** for this class of bug — the comment at `reusableLayout` (seams.ts:95-110) literally describes the user's symptom:

> *"Reusing those coordinates preserves the collapse forever: every later rebuild sees 'already UV-connected', keeps the dead layout, and the reading stays broken even after the edit that caused it is undone. Re-projecting is the recovery path."*

And the `seams.test.ts` "seam rebuild stability" tests were added to pin this down. **But the recovery only works when the re-projection can actually flatten the piece.** For a genuinely curved region, `projectComponent` produces the **same collapse** every time:

1. **Reverting the seam and re-Calculating** re-runs `rebuildFromSeams`. If the piece is again not UV-connected (or already has a collapsed face), it re-projects → same planar drop → same collapse → still red. (The cube test proves the finite-score recovery; it does **not** prove the curved case recovers, because a cube face is planar.)

2. **Reopening** loads the **persisted** `sourceMesh.model` — which is the *rebuilt* model whose `uvs` were already rewritten by `projectComponent`. The corrupted UVs are baked into the saved document, so reopening shows the same red.

So the "even after reverting / reopening it stays red" tells us the corrupted UVs are being **persisted** (Apply → `replace-cut-result` → saved) and that the recovery path re-applies the same lossy projection.

---

## 8. Empirical reproduction

I wrote a throwaway reproduction that runs the **exact same projection** `projectComponent` uses on a curved UV-sphere-top ("belly dome", 144 faces) and then calls `calculateStretch` on the result:

| | Original isometric-ish UVs | After planar axis-drop projection |
|---|---|---|
| `score` (CV) | 0.43 | **1.23** |
| red faces (`perFace ≥ .3`) | 36 / 144 | **108 / 144** |
| degenerate / magenta | 0 | **12** |
| `worstValue` | finite | **Infinity** |

The projection roughly **tripled the CV** and turned **75% of the faces red**, plus 12 magenta. That IS the A2/A3 look.

The enhanced logging I added reproduces the same signature on the existing test suite. From `seams.test.ts > keeps the score finite and local while some faces cannot be flattened`:

```
[stretch heatmap] seam rebuild { pieces: 1, preserved: 0, projected: 1, projectedPieces: [{piece:0, faces:12}] }
[stretch heatmap] recomputed   { score: 0.38, o: 3, worstValue: Infinity, degenerateFaces: 8, nearZero: 8,
                                 buckets: { white: 0, low: 0, mid: 0, red: 4, high: 0, magenta: 8 }, ratioRange: [1,1] }
```

The tell-tale all-red signature: **`nearZero: 8` (collapsed UV faces) → `o: 3` → 0 white, 4 red, 8 magenta.**

(The throwaway reproduction test was removed after confirming the mechanism.)


---

## 9. Why the reference (plushify.net) is fine

`plushify-reference/editor/seams.md` (and `implementing_plan.md`) describe the reference algorithm:

> *"cuts mesh along all seams → **flattens each component independently using geodesic unfolding** → lays out pieces into a UV atlas → computes quality metrics based on stretch/distortion."*

- A **geodesic / area-preserving unfold** lays a curved piece flat with low distortion, so the CV stays low and a better seam genuinely makes the heatmap less red.
- The reference has an "**Calculate Automatically**" mode that **recalculates the pattern whenever seams change** — so the heatmap updates live with seam edits (the B2 behavior the user expects).
- **Observed live on plushify.net:** the default seam pattern shows a **low score (~13%)** with the **worst face off by ~94%** (`#10792`), and the legend reads `0-5% | 15% | 30% | High | Invalid`. So the reference's own default is **not all-red** — it is mostly low-stretch. The local app is the same *until* a re-projecting seam change (§8), after which it collapses to all-red.

The local app does **not** re-unfold geodesically. It:
- Keeps the archived **CV metric** (`calculateStretch`) but computes it on `model.uvs`;
- Rebuilds UVs with a **crude planar axis-drop** (`projectComponent`), which is *not* an unwrap;
- Does **not** auto-recalculate the pattern in the draft (`stretchDiagnostics` only changes when `model` changes, which for path edits it does not).

So the local app has the reference's *metric* but a much weaker *UV generator* behind it. The gap is the real defect.

---

## 10. Assessment of the user's hypotheses

| User hypothesis | Verdict |
|---|---|
| "The stretch heatmap isn't broken (maybe partly), nor is the seam edit" | **Correct.** Both are fine on their own. |
| "The broken part is **recalculating the seam**" | **Correct — this is the root cause.** `rebuildFromSeams` → `projectComponent` re-projects curved pieces and collapses them. |
| "Maybe because we use old/outdated plushify code from `plushify.net-old_archived`; old plushify was only for showcase / didn't support seam change" | **Partly.** The *metric* (`calculateStretch`) is a faithful port of the archived site. But the archived site's heatmap is computed on the **current model UVs** and never re-unfolded the way the local `rebuildFromSeams` does — so the local app introduced a new, weaker UV-rebuild path that the old code did not have. The defect is in the **new `projectComponent`** (planar projection), not the old metric. |
| "Reopening doesn't fix it" | **Explained.** The corrupted UVs are persisted on Apply. |

---

## 11. Logging added (so future debugging is self-explanatory)

Both logs share the `[stretch heatmap]` namespace so they are greppable.

**`app/src/geometry/obj.ts` → `calculateStretch`** — richer recompute log:
```ts
{ faces, score, o: averageAreaRatio, worstFace, worstValue,
  degenerateFaces, nearZero, tiny,
  buckets: { white, low, mid, red, high, magenta }, ratioRange }
```
- `nearZero` / `tiny` — faces whose UV triangle is collapsed (the "why all red" trigger).
- `buckets` — histogram of `perFace` across the heatmap ramp; **all-red = 0 `white`, many `red`/`high`, and/or non-zero `magenta`**.

**`app/src/geometry/seams.ts` → `rebuildFromSeams`** — per-piece projection decision log:
```ts
{ pieces, preserved, projected, projectedPieces: [{ piece, faces }, ...] }
```
- This fires on **every** recalculation and tells you **which pieces were re-projected** (the lossy path) and their face counts. `projected > 0` on a curved region ⇒ expect red.

**Existing logs kept:**
- `useCutToolController.ts` — `[knife] …` activity logs.
- `App.tsx` — `[stretch heatmap] toggle`.

---

## 12. Recommended fix direction (implemented — Phase 1 + Phase 3)

The correct fix is to stop flattening curved pieces with an axis-drop. Options, in increasing size/effort:

1. **Make `projectComponent` area-preserving** — replace the planar axis-drop with an isometric / angle-based flattening (least-squares conformal or a simple edge-length-preserving relaxation) so curved islands don't collapse. This directly removes the `nearZero` faces and keeps `o` sane.
2. **Cut curved islands into flat-able pieces automatically** (insert seams at high-curvature boundaries) before projecting, so no single curved region is forced flat.
3. **Guard the metric against the inflation** — e.g. exclude collapsed faces' 3D area from `o` (a `ponytail:` deviation from the archived site, but it prevents one projection from reddening the whole model). This is the smallest change and would stop "all red" even if the unfold is imperfect.

Recommendation: do **(1) + (3)**. (3) bounds the damage immediately; (1) gives the real, reference-matching behaviour. A proper geodesic unwrap (reference parity) is the long-term goal.

**Key files/lines:**
- `app/src/geometry/seams.ts` — `rebuildFromSeams` (29), `reusableLayout` (119), `preserveComponent` (144), `projectComponent` (152), `pack` (171).
- `app/src/geometry/obj.ts` — `calculateStretch` (268), `nearZero`/`tiny`/`buckets` + recompute log (300–311).
- `app/src/workers/processModel.ts` — `rebuildPattern` (34); runs in a **web worker** when `import.meta.env.MODE !== 'test'`.
- `app/src/App.tsx` — `Model` `qualityValues` prop (106), per-face vertex colors via `heatmapColor` (134–145), `heatmapColor` ramp (192–197), `displayedQuality = stretchDiagnostics?.perFace` (426).
- `app/src/features/workbench/tools/useCutToolController.ts` — `stretchDiagnostics` memo (39), `apply` → `rebuildPattern` (128) & `dispatch replace-cut-result` (129).
- `docs/superpowers/plans/2026-09-01-low-stretch-uv-heatmap.md`, `Stretchheatmap_archive/`, `plushify-reference/editor/seams.md`, `plushify.net-old_archived/analyze_low_stretch_uv_map_report.md` — historical context.

---

## 13. Verification & regression status

Everything was verified against the running repo after the analysis:

- **Geometry tests** (`seams`, `obj`, `knifeCut`, `knifeIntegrity`): **32 passed**.
- **Cutter / tool tests** (`CutTool.test.tsx`, `toolRegistry.test.ts`): **5 passed**.
- **Typecheck:** `npx tsc --noEmit` → **exit 0** (no type errors from the added logging).
- **No stale references:** `findstr` for the removed `redFaces`/`magentaFaces` locals in `obj.ts` returns nothing; the throwaway reproduction test `app/src/geometry/_repro_stretch.test.ts` was **deleted** after confirming the mechanism.

The added logging fires in both test and browser builds (verified in the `seams.test.ts` output, §8), and it **changes no behaviour** — it only computes and prints diagnostic fields already available to `calculateStretch`/`rebuildFromSeams`.

**Implemented (see §12 recommendation 1 + 3, and `docs/stretch-heatmap-all-red-fix-plan.md`):**
- **Phase 1 (option 3)** — `calculateStretch` now computes `o` over **measurable** faces only (`obj.ts`), so a
  collapsed face can no longer inflate the mean and redden every finite face. The incorrect `ponytail:` comment
  was corrected, and a duplicate `return` at `obj.ts:312-313` removed.
- **Phase 3 (option 1)** — `projectComponent` (naive planar axis-drop) was replaced with `unfoldComponent`
  (`seams.ts`), an edge-length-preserving isometric BFS trilateration. Openable (developable) pieces no
  longer collapse; the no-seam closed-cube fixture still legitimately collapses (a closed surface has no flat
  net) but keeps `o` finite and isolates the collapsed faces as magenta instead of reddening the model.
- Regression tests added/updated in `obj.test.ts` and `seams.test.ts`; the geometry + `toolRegistry` suites
  passed (66 tests) and `npx tsc --noEmit` → exit 0.
- **Still to confirm by a human:** re-open the app (Cutter), change a belly seam, and confirm the heatmap
  no longer goes all-red and matches the reference.

