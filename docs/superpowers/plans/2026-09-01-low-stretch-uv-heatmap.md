# Low-stretch UV heatmap (replace SVD heatmap with archived CV metric) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the modern SVD-based stretch heatmap (v1 directional modes + v2 per-piece area-balance) with the archived Plushify "low-stretch UV map" metric — the coefficient of variation of per-face `3D area / UV area` — collapsed into a single heatmap, keeping the modern green→red gradient.

**Architecture:** Swap `calculateStretch()`'s body in `app/src/geometry/obj.ts` for a faithful port of `plushify.net-old_archived/_beautified_main.js:1598-1631` (CV = `sqrt(Σ(rᵢ−o)²/N)/o`; per-face = `|rᵢ−o|/o`), narrow `ImportDiagnostics.stretch` to the five fields the old metric produces, delete the now-dead `calculateAreaBalance`/`median`/SVD helpers, and collapse the App.tsx viewport UI from two heatmaps + a 4-mode submenu into one boolean toggle. `PreparationPanel` already reads `stretch.score` with the `<0.2 / <1` thresholds, so it becomes the archived site's import criterion unchanged.

**Tech Stack:** TypeScript, React 19, Three.js / react-three-fiber, Vitest (+ @testing-library/react for source-text scan tests).

**Spec:** `plushify.net-old_archived/analyze_low_stretch_uv_map_report.md` (the analysis report this plan implements). User decision recorded: collapse v1+v2 → one heatmap; keep the modern `heatmapColor` gradient (do not replicate the old red `[1, 1−s, 1−s]` ramp).

## Global Constraints

- Metric must match the archived site: `singleNumber = sqrt(Σ over finite ratios (ratioᵢ − o)² / N) / o` where `o = total3Darea / totalUVarea` (summed over ALL faces), `N` = total face count, degenerate faces (ratio = Infinity) are excluded from the sum but their 3D area is still counted in `o`.
- Per-face heatmap value: `|ratioᵢ − o| / o`; degenerate faces render as `Infinity` (magenta `#f04fc4` via the existing `heatmapColor` non-finite branch at `App.tsx:193-199`).
- Keep `heatmapColor` (`App.tsx:193-199`) and `ViewportTool` (`App.tsx:321`) unchanged.
- Keep `calculateStretch(vertices, uvs, faces)` signature and `processObj`'s `distortion: stretch.score` / `diagnostics.stretch` wiring unchanged.
- Keep `triangleArea3d` / `triangleArea2d` (`obj.ts:269-278`) — the new metric reuses them.
- Thresholds `<0.2 → pass`, `<1 → warning`, else `fail` (`PreparationPanel.tsx:22` + `importDraftLifecycle.ts:15`) are NOT changed — they already match the archived site's `<0.2 → true / <1 → warning / else false` classifier.
- Commands run from the `app/` directory: `npm test` (vitest run), `npm run build` (`tsc -b && vite build`), `npm run lint` (oxlint).

## File Structure

| File | Action | Responsibility |
|---|---|---|
| `app/src/geometry/obj.ts` | MODIFY | Narrow `ImportDiagnostics.stretch` (lines 28-57) to 5 fields; rewrite `calculateStretch` (280-355) to the CV metric; delete `calculateAreaBalance` + docblock (358-399) and `median` (401-406). |
| `app/src/geometry/obj.test.ts` | MODIFY | Rewrite the `calculateStretch` block (180-206) for CV semantics; delete the `calculateStretch area balance` block (209-265); leave `processObj` assertions (18-28, 118, 171-177) — they still pass under CV. |
| `app/src/geometry/seams.test.ts` | MODIFY | Remove the `areaBalance.score` assertion (line 110); keep degenerate/score assertions. |
| `app/src/App.tsx` | MODIFY | Drop `HeatmapMode`/`ActiveHeatmap` types (50-52); replace two state hooks (349-350) with one boolean; simplify derived values (425-431); in the Preview return (line 433) remove the v2 `ViewportTool`, relabel v1 + drop its mode submenu, simplify the `quality-legend`. |
| `app/src/features/preview/viewportTools.test.tsx` | MODIFY | Update the labels array (67) to drop v2 (count 6); rewrite the mutual-exclusivity test (72-79) for the single-boolean wiring. |
| `app/src/features/preparation/PreparationPanel.tsx` | UNCHANGED | Reads `stretch.score` with `<0.2/<1` — already the archived criterion. |
| `app/src/features/preparation/importDraftLifecycle.ts` | UNCHANGED | Reads `stretch.score >= .2` — already the archived threshold. |
| `app/src/features/workbench/tools/useCutToolController.ts` | UNCHANGED | Calls `calculateStretch(...)` — signature unchanged. |
| `app/src/features/workbench/tools/CutTool.tsx` | UNCHANGED | `stretchDiagnostics?: ImportDiagnostics['stretch']` prop — type alias tracks the narrowing automatically. |

### Task 0: Archive both internal stretch-heatmap versions (PRE-FLIGHT)

**Files:**
- Create: `Stretchheatmap_archive/version1_code.ts`, `version1_explain.md` (SVD v1)
- Create: `Stretchheatmap_archive/version2_code.ts`, `version2_explain.md` (area-balance v2)

Rationale: the replacement removes both internal heatmap versions (v1 SVD modes + v2 area-balance).
Archive their code + explanations at the repo root (`plushify\Stretchheatmap_archive\`) — outside
every tsconfig include scope, so the `.ts` files are never compiled or tested. Each carries
`// @ts-nocheck` and a source-citation header. Done before executing Tasks 1-4 so nothing is lost.

- [x] **Step 1: Archive created** — `version1_code.ts` (SVD `calculateStretch` + directional scales + 4 modes + v1 UI wiring), `version1_explain.md`, `version2_code.ts` (`calculateAreaBalance` + `median` + v2 UI wiring), `version2_explain.md`.

---

### Task 1: Port the archived CV metric into `calculateStretch`

**Files:**
- Modify: `app/src/geometry/obj.ts:28-57` (type), `:280-355` (`calculateStretch`), delete `:358-406` (`calculateAreaBalance` + `median`)
- Test: `app/src/geometry/obj.test.ts:180-265`

**Interfaces:**
- Consumes: `triangleArea3d`/`triangleArea2d` (`obj.ts:269-278`); `MeshFace`/`Vec2`/`Vec3` from `../types/project`.
- Produces: `ImportDiagnostics['stretch']` = `{ score, averageAreaRatio, perFace, worstFace, degenerateFaces }`. All existing callers (`useCutToolController`, `processObj`, `CutTool` props, tests) keep working — after this plan they only read `score`/`perFace`/`degenerateFaces`/`worstFace`.

- [ ] **Step 1: Write the failing tests** — replace the `describe('calculateStretch', ...)` block (`obj.test.ts:180-206`) with:

```ts
describe('calculateStretch', () => {
  const vertices: Vec3[] = [[0, 0, 0], [1, 0, 0], [0, 1, 0]]
  const face: MeshFace = { vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 }

  it('is zero when every face shares the same 3D-to-UV area ratio', () => {
    // A single face always has ratio == mean, so the coefficient of variation is 0 (uniform UV scale).
    const scaled: Vec2[] = [[3, -2], [3, 2], [-1, -2]]
    const result = calculateStretch(vertices, scaled, [face])
    expect(result.score).toBeCloseTo(0)
    expect(result.perFace[0]).toBeCloseTo(0)
  })

  it('is blind to area-preserving shear (archived area-only metric)', () => {
    // 2x along one axis, 0.5x along the other: area is preserved but the face is badly sheared.
    // The archived metric measures area distortion only, so it cannot see this (known limitation).
    const sheared: Vec2[] = [[0, 0], [2, 0], [0, .5]]
    const result = calculateStretch(vertices, sheared, [face])
    expect(result.score).toBeCloseTo(0)
    expect(result.perFace[0]).toBeCloseTo(0)
  })

  it('scores a non-uniform UV map above zero and flags the worse face', () => {
    // Two faces: one packed at half UV scale (quarter UV area) -> ratio 4x the other.
    const faces = [face, { ...face, uvs: [3, 4, 5] } as MeshFace]
    const uvs: Vec2[] = [[0, 0], [1, 0], [0, 1], [0, 0], [1, 0], [0, .25]]
    const result = calculateStretch(vertices, uvs, faces)
    expect(result.score).toBeGreaterThan(0)
    expect(result.perFace[1]).toBeGreaterThan(result.perFace[0])
    expect(result.worstFace).toBe(1)
  })

  it('marks collapsed UV triangles as invalid', () => {
    const result = calculateStretch(vertices, [[0, 0], [1, 0], [2, 0]], [face])
    expect(result.score).toBe(Number.POSITIVE_INFINITY)
    expect(result.perFace[0]).toBe(Number.POSITIVE_INFINITY)
    expect(result.degenerateFaces).toEqual([0])
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm test -- src/geometry/obj.test.ts`
Expected: FAIL — the current SVD `calculateStretch` returns `directionalScales`/`stretchPerFace`; "blind to shear" fails (SVD shape mode ≠ 0) and the field-shape tests fail to compile against the old type.

- [ ] **Step 3: Narrow the `ImportDiagnostics.stretch` type** — replace `obj.ts:33-56` (the `stretch: { ... }` block) with:

```ts
  stretch: {
    /** Archived "low-stretch UV map" value: coefficient of variation of the per-face 3D-area / UV-area ratio. */
    score: number
    /** Global mean ratio o = total3Darea / totalUVarea. */
    averageAreaRatio: number
    /** Per-face relative deviation |ratio - o| / o (feeds the heatmap gradient; Infinity = unflattenable). */
    perFace: number[]
    /** Face id with the largest perFace deviation. */
    worstFace: number
    /** Faces whose UV triangle is collapsed (uv area <= 1e-12). */
    degenerateFaces: number[]
  }
```

- [ ] **Step 4: Rewrite `calculateStretch`** — replace `obj.ts:280-355` (the whole function body) with:

```ts
export function calculateStretch(vertices: Vec3[], uvs: Vec2[], faces: MeshFace[]): ImportDiagnostics['stretch'] {
  const modelAreas: number[] = []
  const uvAreas: number[] = []
  faces.forEach((face) => {
    modelAreas.push(triangleArea3d(...face.vertices.map((id) => vertices[id]) as [Vec3, Vec3, Vec3]))
    uvAreas.push(triangleArea2d(...face.uvs.map((id) => uvs[id]) as [Vec2, Vec2, Vec2]))
  })
  const degenerateFaces = uvAreas.flatMap((area, faceId) => area <= 1e-12 ? [faceId] : [])
  // Archived "low-stretch UV map" metric - coefficient of variation of the per-face 3D-area / UV-area
  // ratio around the mesh-wide mean ratio o. Ported from plushify.net-old_archived/_beautified_main.js
  // :1598-1631 so the import value and the viewport heatmap match the archived site end-to-end.
  // ponytail: known ceiling - a single collapsed UV triangle (ratio = Infinity) is excluded from the
  // deviation sum but its 3D area still inflates o; the archived site had this same bias and the user
  // asked to keep the end result identical. An all-degenerate mesh scores +Infinity here (the archived
  // site returned 0 via sqrt(0)/Infinity); surfacing it as invalid is a deliberate upgrade.
  const totalModelArea = modelAreas.reduce((sum, area) => sum + area, 0)
  const totalUvArea = uvAreas.reduce((sum, area) => sum + area, 0)
  const averageAreaRatio = totalUvArea > 1e-12 ? totalModelArea / totalUvArea : Number.POSITIVE_INFINITY
  const ratios = uvAreas.map((uvArea, faceId) => uvArea > 1e-12 ? modelAreas[faceId] / uvArea : Number.POSITIVE_INFINITY)
  const count = faces.length
  let varianceSum = 0
  ratios.forEach((ratio) => { if (Number.isFinite(ratio)) varianceSum += (ratio - averageAreaRatio) ** 2 / count })
  const score = Number.isFinite(averageAreaRatio) && averageAreaRatio > 0 ? Math.sqrt(varianceSum) / averageAreaRatio : Number.POSITIVE_INFINITY
  const perFace = ratios.map((ratio) => Number.isFinite(ratio) && averageAreaRatio > 0 ? Math.abs(ratio - averageAreaRatio) / averageAreaRatio : Number.POSITIVE_INFINITY)
  const worstFace = perFace.reduce((worst, value, faceId) => value > (perFace[worst] ?? -1) ? faceId : worst, 0)
  return { score, averageAreaRatio, perFace, worstFace, degenerateFaces }
}
```

- [ ] **Step 5: Delete the now-dead v2 helpers** — remove `obj.ts:358-406` entirely (the `calculateAreaBalance` docblock + function at 358-399, and `median` at 401-406). Nothing else calls them after Step 4.

- [ ] **Step 6: Run the tests to verify they pass**

Run: `npm test -- src/geometry/obj.test.ts`
Expected: the four new tests PASS. The `calculateStretch area balance` block (209-265) now fails to compile (references removed `areaBalance`) — that is the next step.

- [ ] **Step 7: Delete the obsolete area-balance test block** — remove `obj.test.ts:209-266` (the whole `describe('calculateStretch area balance', ...)` block, including its doc comment at 209-212).

- [ ] **Step 8: Confirm the `processObj` assertions still hold under the CV metric**

Run: `npm test -- src/geometry/obj.test.ts`
Expected: PASS. Reference values (computed by hand, for the executor's confidence):
- Perfect QUAD (`vt 1 1`): two triangles, both 3D area 0.5 + UV area 0.5 → ratios 1,1 → `score = 0`, `distortion = 0` ✓ (`obj.test.ts:25-26`).
- `vt 1 .25` stretched quad: 3D areas 0.5/0.5, UV areas .125/.5 → `o = 1.6`, ratios 4.0/1.0 → `score = sqrt(((4−1.6)²+(1−1.6)²)/2)/1.6 ≈ 1.09` → `> 0.2` ✓ (`obj.test.ts:173`).
- Degenerate quad (`vt 1 0` + `vt 0 0`): one UV triangle collapsed → `score = Infinity`, `degenerateFaces.length > 0` ✓ (`obj.test.ts:175-176`).

If `obj.test.ts:118` (`perFace[0] not closeTo perFace[1]`) regresses, the per-face deviations there are 1.5 vs 0.375 — still not close; leave it.

- [ ] **Step 9: Commit**

```bash
git add app/src/geometry/obj.ts app/src/geometry/obj.test.ts
git commit -m "feat(geometry): port archived low-stretch CV metric into calculateStretch"
```

### Task 2: Drop the area-balance assertion in `seams.test.ts`

**Files:**
- Modify: `app/src/geometry/seams.test.ts:110`

- [ ] **Step 1: Remove the obsolete assertion** — delete line 110:

```ts
    expect(measure(restored).areaBalance.score).toBeCloseTo(0)
```

Keep line 109 (`expect(measure(restored).score).toBeCloseTo(0)`) — under the CV metric a properly-seamed unit cube has every face at ratio 1 → CV 0. The other assertions (degenerateFaces, `score < Infinity`, `perFace[degenerate] === Infinity`) all hold under the new metric: degenerate faces keep `perFace = Infinity`, and the score stays finite because at least one face is measurable.

- [ ] **Step 2: Run the tests to verify they pass**

Run: `npm test -- src/geometry/seams.test.ts`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add app/src/geometry/seams.test.ts
git commit -m "test(seams): drop removed areaBalance assertion"
```

---

### Task 3: Collapse the viewport heatmap UI to a single toggle

**Files:**
- Modify: `app/src/App.tsx:50-52`, `:349-350`, `:425-431`, and the Preview return JSX on `:433`
- Test: `app/src/features/preview/viewportTools.test.tsx:65-79`

The whole Preview JSX sits on `App.tsx:433` (one very long line). Read it verbatim before editing — the editor's exact-match needs the real text.

- [ ] **Step 1: Update the source-text scan tests first (TDD)** — in `viewportTools.test.tsx`:

Replace the labels array (line 67):

```ts
    const labels = ['Mirror: ', 'Show info', 'Stretch heatmap ', 'Grid ', 'Dimensions ', 'Rotate mode']
```

Replace the whole `it('keeps the two stretch heatmaps mutually exclusive through a single state', ...)` block (72-79) with:

```ts
  it('drives the single stretch heatmap through one boolean state', () => {
    // One boolean instead of a tri-state: with only one heatmap, "both on" was never representable.
    expect(appSource).toContain('const [showStretch, setShowStretch] = useState(false)')
    expect(appSource).not.toContain('setShowQuality')
    expect(appSource).not.toContain('ActiveHeatmap')
    expect(appSource).not.toContain('HeatmapMode')
    expect(appSource).not.toContain("'v1'")
    expect(appSource).not.toContain("'v2'")
  })
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm test -- src/features/preview/viewportTools.test.tsx`
Expected: FAIL — App.tsx still has the old wiring.

- [ ] **Step 3: Drop the heatmap types and collapse the state and derived values** — in `App.tsx`:

Delete lines 50-52 (the `type HeatmapMode`, the `ActiveHeatmap` comment + type). Keep line 53 (`type StretchDiagnostics = import('./geometry/obj').ImportDiagnostics['stretch']`).

Replace lines 349-350:

```ts
  const [activeHeatmap, setActiveHeatmap] = useState<ActiveHeatmap>('none')
  const [heatmapMode, setHeatmapMode] = useState<HeatmapMode>('overall')
```

with:

```ts
  const [showStretch, setShowStretch] = useState(false)
```

Replace lines 425-431:

```ts
  const modeValues = stretchDiagnostics && (heatmapMode === 'overall' ? stretchDiagnostics.perFace : heatmapMode === 'stretch' ? stretchDiagnostics.stretchPerFace : heatmapMode === 'compression' ? stretchDiagnostics.compressionPerFace : stretchDiagnostics.shapePerFace)
  const showQuality = activeHeatmap !== 'none'
  const displayedQuality = activeHeatmap === 'v1' ? modeValues : activeHeatmap === 'v2' ? stretchDiagnostics?.areaBalance.perFace : undefined
  const modeScore = stretchDiagnostics && (heatmapMode === 'overall' ? stretchDiagnostics.score : stretchDiagnostics.modeScores[heatmapMode])
  const inspectedFace = hoveredQualityFace ?? (activeHeatmap === 'v2' ? stretchDiagnostics?.areaBalance.worstFace : stretchDiagnostics?.worstFace)
  const inspectedScales = inspectedFace === undefined ? undefined : stretchDiagnostics?.directionalScales[inspectedFace]
  const inspectedBalance = inspectedFace === undefined ? undefined : stretchDiagnostics?.areaBalance.perFace[inspectedFace]
```

with:

```ts
  const showQuality = showStretch
  const displayedQuality = showStretch ? stretchDiagnostics?.perFace : undefined
  const score = stretchDiagnostics?.score
  const inspectedFace = hoveredQualityFace ?? stretchDiagnostics?.worstFace
  const inspectedValue = inspectedFace === undefined ? undefined : stretchDiagnostics?.perFace[inspectedFace]
```

- [ ] **Step 4: Restructure the Preview JSX on line 433** — read `App.tsx:433` verbatim first (it is one very long line). Make three exact-match edits inside it:

**(a) Replace the v1 + v2 `ViewportTool` pair with a single toggle (no submenu).** The old pair looks like `<ViewportTool icon="◐" label={`Stretch heatmap v1 ${activeHeatmap === 'v1' ? 'on' : 'off'}`} ... onClick={() => setActiveHeatmap((current) => current === 'v1' ? 'none' : 'v1')}>{...mode submenu using setHeatmapMode...}</ViewportTool>` immediately followed by `<ViewportTool icon="◑" label={`Stretch heatmap v2 ${activeHeatmap === 'v2' ? 'on' : 'off'}`} ... onClick={() => setActiveHeatmap((current) => current === 'v2' ? 'none' : 'v2')} />`. Replace both with:

```tsx
<ViewportTool icon="◐" label={`Stretch heatmap ${showStretch ? 'on' : 'off'}`} active={showStretch} onClick={() => setShowStretch(!showStretch)} />
```

**(b) Simplify the `quality-legend` block.** The old block renders `modeScore`/`inspectedScales`/`inspectedBalance`/`affectedAreaRatio` (all removed). Replace its inner content so the legend reads the CV score, the inspected face, the worst face, and the unflattenable count:

```tsx
{showStretch && stretchDiagnostics && <div className="quality-legend"><span>Stretch CV {Number.isFinite(score) ? score.toPrecision(3) : 'invalid'}</span><span>Face {inspectedFace ?? '—'}: {inspectedValue === undefined ? '—' : Number.isFinite(inspectedValue) ? inspectedValue.toPrecision(3) : 'invalid'}</span><span>Worst face {stretchDiagnostics.worstFace}</span>{stretchDiagnostics.degenerateFaces.length > 0 && <span>{stretchDiagnostics.degenerateFaces.length} unflattenable</span>}</div>}
```

Keep the `Model` prop wiring `qualityValues={displayedQuality}` and `onQualityHover={showQuality ? setHoveredQualityFace : undefined}` exactly as-is — `displayedQuality` now resolves to `stretchDiagnostics.perFace` and `showQuality` is `showStretch`.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npm test -- src/features/preview/viewportTools.test.tsx`
Expected: PASS — the labels array now lists 6 controls (one `'Stretch heatmap '`), the `<ViewportTool>` count matches, and the single-boolean wiring assertions hold.

- [ ] **Step 6: Commit**

```bash
git add app/src/App.tsx app/src/features/preview/viewportTools.test.tsx
git commit -m "feat(viewport): collapse stretch heatmap to single archived-metric toggle"
```

### Task 4: Full-suite verification (typecheck + tests + lint)

**Files:** none (verification only).

- [ ] **Step 1: Typecheck** — Run: `npx tsc -b` (from `app/`).
Expected: no errors. This catches any leftover references to removed fields (`stretchPerFace`, `directionalScales`, `areaBalance`, `modeScores`, `affectedAreaRatio`) anywhere in App.tsx or beyond.

- [ ] **Step 2: Full test suite** — Run: `npm test`.
Expected: all green. `importDraftLifecycle.test.ts` and `PreparationWorkspace.test.tsx` still pass — their `stretch: { score: ... }` fixtures typecheck via `as ProcessedObj` casts over fewer required fields.

- [ ] **Step 3: Lint** — Run: `npm run lint`.
Expected: clean. If oxlint flags an unused import left by deleting `HeatmapMode`/`ActiveHeatmap`, remove it (Step 6 commits that).

- [ ] **Step 4: Build** — Run: `npm run build`.
Expected: succeeds.

- [ ] **Step 5: Manual end-result check** — in `npm run dev`, import the stretched QUAD (`vt 1 .25`):
- PreparationPanel "Surface distortion" criterion shows `Score 1.09` with state `fail` (CV ≥ 1) — matching the archived site's `< 1 → warning, ≥ 1 → false` for this model.
- The perfect QUAD shows `Score 0.00` / `pass`.
- The viewport Stretch heatmap toggle paints faces via the green→red `heatmapColor` gradient keyed on `|ratio − o| / o`; a collapsed UV triangle renders magenta (`#f04fc4`).

- [ ] **Step 6: Commit** (only if the lint pass trimmed an orphaned import)

```bash
git add -A
git commit -m "chore: remove orphaned heatmap imports"
```

---

## Self-Review

**1. Spec coverage.** The user asked to replace the current Stretch heatmap with the archived "low-stretch UV map" metric, collapsed to one heatmap, modern gradient, end result matching the archived site.
- Archived CV metric (`singleNumber`) + per-face deviation → Task 1. ✓
- Collapse v1+v2 to a single toggle, drop the 4-mode submenu, keep `heatmapColor` → Task 3. ✓
- "End result same": `PreparationPanel` (`<0.2 / <1`) + `importDraftLifecycle` (`.2`) already match the archived classifier, and now read the CV `score` → covered by Task 1 + Task 4 Step 5. ✓

**2. Placeholder scan.** None. Every code step shows the exact code or the exact line numbers + before/after text. The one piece that requires reading the file at execution time is the JSX on `App.tsx:433` (a single ~5.8k-char line) — Step 4 of Task 3 names the substrings to match and the concrete replacement blocks.

**3. Type consistency.** `ImportDiagnostics['stretch']` after Task 1 = `{ score, averageAreaRatio, perFace, worstFace, degenerateFaces }`. Task 3's derived values use only `score`, `perFace`, `worstFace`, `degenerateFaces` — all present. The `showStretch`/`setShowStretch` boolean is the single name used in both the App.tsx wiring and the `viewportTools.test.tsx` source-text scan. No `modeScore`/`inspectedScales`/`inspectedBalance`/`activeHeatmap`/`heatmapMode`/`areaBalance` references remain after the plan.

**Edge cases deliberately carried over from the archived site (documented in `ponytail:` comments):** a collapsed UV triangle is excluded from the variance sum but its 3D area still inflates `o`; an all-degenerate mesh scores `+Infinity` here (the archived site returned `0` via `sqrt(0)/Infinity`) — surfaced as `invalid` instead, a deliberate upgrade.

---

## Execution Handoff

Plan complete and saved to `docs/superpowers/plans/2026-09-01-low-stretch-uv-heatmap.md`. Two execution options:

**1. Subagent-Driven (recommended)** — I dispatch a fresh subagent per task, review between tasks, fast iteration.

**2. Inline Execution** — Execute tasks in this session using executing-plans, batch execution with checkpoints.

**Which approach?**





