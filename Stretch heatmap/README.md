# Stretch Heatmap Archive

This directory contains all artifacts related to the stretch heatmap feature,
which has been removed from the app. The button remains but shows
"currently heatmap doesn't available" on click.

## Contents

| File | Source | Description |
|------|--------|-------------|
| version1_code.ts | Stretchheatmap_archive/ | Archived v1 implementation (SVD-based) |
| version1_explain.md | Stretchheatmap_archive/ | Explanation of v1 |
| version2_code.ts | Stretchheatmap_archive/ | Archived v2 implementation (per-piece area-balance) |
| version2_explain.md | Stretchheatmap_archive/ | Explanation of v2 |
| fix-plan.md | docs/ | Fix plan for the all-red bug |
| root-cause-investigation.md | docs/ | Root cause analysis |
| cut-quality-heatmap-plan.md | .codebuddy/plans/ | Plan for the cut-quality heatmap feature |
| removed-code-snapshot.md | (generated) | Snapshot of the code removed from the app |

## What was removed

- `ImportDiagnostics.stretch.perFace` and `pieceCount` fields from `obj.ts`
- `heatmapColor` function from `App.tsx` and `uvMap.ts`
- `qualityValues` prop from `PatternWorkspace` and `CutToolWorkspace`
- `facePaths` rendering in `uvMap.ts` and `PatternWorkspace.tsx`
- `stretchDiagnostics` wiring through `App.tsx` → `Preview` → `Model` (per-face parts)
- `StretchLogControls` component and `stretchHeatmapLog.ts` module
- `activeHeatmap` / `showQuality` / `displayedQuality` / `hoveredQualityFace` / `onQualityHover` state
- Heatmap test cases in `uvMap.test.ts`, `viewportTools.test.tsx`, `obj.test.ts`, `seams.test.ts`
- `pushLog` calls in `obj.ts` and `seams.ts`
- CSS classes: `.stretch-log-controls`, `.quality-legend`, `.quality-summary`, `.quality-scale`, `.quality-face`

## What was kept

- `calculateStretch` (still called for `stretch.score` — used by the import criterion)
- `ImportDiagnostics.stretch` (narrowed to `score`, `averageAreaRatio`, `worstFace`, `degenerateFaces`)
- `stretchDiagnostics` prop on `Preview` / `CutToolViewport` (still needed for `score` only)
- The Stretch heatmap toggle button in the viewport toolbar (now shows "not available" popup)
