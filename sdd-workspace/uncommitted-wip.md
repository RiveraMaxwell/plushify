> **RESOLVED 2026-09-04:** All three workstreams are committed (`ceb7389` teardown, `b3f445e` seam marks, `a8cd333` piece labels) and the 6 type errors are fixed in `7b5e4da`. Gate at `7b5e4da`: `tsc -b` clean, vitest print+geometry 52/52, oxlint 0/0, `vite build` ✓. Details below are the pre-fix state, kept for reference.
# Uncommitted WIP — `app/` (as of 2026-09-04)

Base: `4c35348` (last commit of the color-plan work). **15 modified + 4 new untracked files, ~+124/−163 lines.**

> **Note:** App.tsx / App.css WIP is *not* in this list — it was swept into commit `181d7a3` during the color-plan execution (flagged previously). Everything below is the remaining untouched WIP.

The WIP is **three workstreams**, all pointing the same direction: better print-output quality, plus teardown of stretch-heatmap debug scaffolding.

---

## Workstream 1 — Seam marks on printed patterns (biggest chunk)

**New files:**
- `src/features/print/seamMarks.ts` (~150 lines) — port of the old archived bundle's `Mt` function (orig. lines 4328–4433). `getConnectedPatterns()` builds a UV-vertex → connected-pieces map (mirror-copies resolved via `templateId`); `computeSeamMarks()` walks each seam loop, finds **junction vertices** (where the set of connected pieces changes), and emits `SeamMark { x, y, tick, label }` positioned on the allowance-offset contour.
- `src/features/print/seamMarks.test.ts` — tests for the above.

**Modified:**
- `printLayout.ts` — `boundaryLoops()` return changed from `Vec2[][]` to `{ idx, point }[][]` so mark placement can address **junction vertices** (raw UV indices), not just points; `seamMarks` added to `PrintPiece` and threaded through `piecePrintPlan` (new `pieceNames` arg).
- `productionCompiler.ts` — maps `.point` before allowance offsetting (1 tsc error here — caller mid-migration).
- `PrintStudio.tsx` — new `<SeamMarks>` SVG group (dot + tick + rotated label) per piece on pattern pages; cover sheet lost `<div class="cover-rule" />` (visual-only).
- `clipperOffset.ts` — `offsetClosedPolygon` now treats the loop-closing edge as a valid offset edge (closing-edge fix, supports WS1).
- `printLayout.test.ts` — asserts `piecePrintPlan` carries `seamMarks`.

---

## Workstream 2 — Stretch-heatmap diagnostic teardown (mostly deletions)

**Deleted:** `src/geometry/stretchHeatmapLog.ts` — the 36-line in-memory structured logger (`pushLog`/`downloadLog`, `window.downloadStretchHeatmapLog` + Ctrl+Shift+D JSON-dump facility wired in App.tsx).

**Modified:**
- `seams.ts` — removed console.log + `pushLog('seam-rebuild', …)` block from `rebuildFromSeams` (−31 lines of diagnostics).
- `obj.ts` — removed `pushLog('calculate-stretch', …)` + bucket-histogram console diagnostics. **Metric rewritten:** the per-face deviation array is **removed** from `ImportDiagnostics.stretch` (kept: `score`, `averageAreaRatio`, `worstFace`, `degenerateFaces`); score is now a **single-pass area-weighted RMS** of per-face deviation instead of coefficient-of-variation of ratios. All perFace asserts in `obj.test.ts` dropped; tests re-anchored on `score`/`worstFace`.
- `useCutToolController.ts` / `CutTool.tsx` — `stretchDiagnostics` memo + `calculateStretch` import + prop removed from the controller's return (the Cut tool had recomputed stretch every render while active).
- `viewportTools.test.tsx` — label assertions updated ('Stretch heatmap on' → 'Stretch heatmap', dropped '-on/-off' suffixes — matches the legend removal already committed in `181d7a3`).

### 2b — uvMirror.ts (small related addition, +5)
- New exported helper `isMirroredCopy(piece)` (mirrored && templateId !== id) extracted from `mirroredUvMaps`'s filter, so WS3's `pieceInfoLabels` can reuse it.

---

## Workstream 3 — Piece info labels baked into the 3D texture (new feature)

**New files:** `src/geometry/pieceInfoLabels.ts` + `.test.ts` — bakes piece name/ID labels **into the 3D texture**: computes a "pill" (rounded-rect) footprint per piece using `largestInscribedCircle` (borrowed from printLayout); font = 20% of the smaller UV side; min readable font 5px — pieces too small are skipped instead of painting a smear; mirrored copies handled via `isMirroredCopy`.

**Modified:** `PatternWorkspace.tsx` — three parallel `.map()`s (face paths / seam paths / labels) regrouped into per-piece `<g>` so **labels render above seams** (z-order within a piece group); trailing-newline fix.

---

## Known broken state (leave-WIP-alone ruling — I have not fixed these)

`npx tsc -b` fails with **6 errors, all in WIP files** (zero in committed/plan files):
1. `productionCompiler.ts` ×1 — mid-migration to `boundaryLoops`' new `{ idx, point }` return shape.
2. `seamMarks.ts` ×3 — port in progress (references missing members).
3. `seams.test.ts` ×2 — still asserts the removed `perFace` field (stale asserts).

The author's obvious next steps: delete the two stale perFace asserts in `seams.test.ts` (obj.test.ts shows the intended pattern — drop perFace asserts, keep score-based ones), fix the `productionCompiler` caller site, finish the seamMarks port. None attempted — the leave-WIP-alone ruling held throughout the color-plan execution.

---

*Documented from diffs only; exact tsc error codes/messages are from earlier session records.*