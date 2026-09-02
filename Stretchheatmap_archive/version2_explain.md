# Stretch heatmap — Version 2 (per-piece area balance) — explained

> Archived reference for `version2_code.ts`. This is the second stretch heatmap that lived in
> `/app` before the "low-stretch UV map" (archived CV metric) replacement.
> Source: `app/src/geometry/obj.ts` (`calculateAreaBalance` + `median`, lines 358-406) +
> `app/src/App.tsx` (v2 wiring, lines 427 / 429 / 431 / 433).

## Goal

Isolate **area error** — the signal that says "add a dart here" — from shear. A face can be
badly sheared while keeping its area, and can hold its shape while doubling in area; only the
second is fixable by adding a dart, so it is worth reading on its own. v2 reaches the same
goal as v1 (show where flattening fought the shape) from the opposite direction: **area only**.

## How it works

### 1. Group faces by piece
Faces are bucketed by `face.pieceId` (the UV-island / pattern piece they belong to).

### 2. Per-piece baseline = MEDIAN of the per-face ratios
For each piece, collect `ratio = 3Darea / UVarea` over the piece's **measurable** faces
(`modelArea > 1e-12 && uvArea > 1e-12`). The baseline is the **median** of those ratios —
not the mean — so a few blown-out faces read as outliers instead of dragging the whole
piece's reference toward "fine".

### 3. Per-face value = |log(ratio / baseline)|
For every measurable face in the piece:
`perFace[face] = |log(ratio / baseline)|`.

The **log ratio** is the key choice: doubling (`ratio = 2·baseline`) and halving
(`ratio = 0.5·baseline`) both give `|log 2|`, so growth and shrinkage weigh the same. A plain
relative difference `|ratio − baseline|/baseline` does not — it saturates at 1 for any
compression while stretch runs unbounded.

Degenerate faces (no usable UV area) and pieces with no usable face stay `+Infinity` so they
render as **invalid** rather than as a perfect score.

### 4. Aggregate score (area-weighted RMS)
`score = cleanScore(weightedScore(perFace))` — reuses the SAME area-weighted RMS and
clean-near-zero helpers defined inside `calculateStretch` (see version1_code). So the
aggregate is comparable in spirit to v1's `score` but built from the per-piece log-ratio
values.

### 5. Extras
- `worstFace` — argmax of `perFace`.
- `pieceCount` — number of pieces that contributed.

## The four design choices (from the source docblock)
1. **Area only** — `shapePerFace` (v1) already reports shear; v2 deliberately ignores it.
2. **Per piece, not per model** — each piece is scored against its own typical face, so a
   piece that cannot be flattened stays local instead of dragging every other piece's
   reading with it.
3. **Median baseline, not mean** — a few blown-out faces cannot move a median.
4. **Log ratio** — doubling and halving weigh the same (symmetric growth vs shrinkage).

## The UI (App.tsx)
- `ActiveHeatmap = 'none' | 'v1' | 'v2'` — the same tri-state; v2 is a separate `ViewportTool`
  (icon ◑), no submenu.
- `displayedQuality` (v2 branch) = `stretchDiagnostics.areaBalance.perFace`.
- `inspectedFace` (v2 branch) defaults to `areaBalance.worstFace`.
- `inspectedBalance` = the hovered/worst face's `areaBalance.perFace[face]` for the legend.

## Color
Same shared `heatmapColor` gradient as v1; non-finite (degenerate) faces render magenta
`#f04fc4`.

## Strengths / weaknesses
- **Strengths:** shear-blind area signal ("dart here"); one unflattenable piece stays local
  (per-piece normalization); symmetric growth/shrinkage; median is outlier-robust.
- **Weaknesses:** blind to shear (a badly skewed but area-preserving face scores 0 — v1's
  `shapePerFace` catches that, v2 cannot); per-piece normalization means a *uniformly* bad
  piece scores 0 (every face agrees with the piece median), so it cannot compare distortion
  across pieces.

## Relation to the replacement
The archived CV metric this folder's replacement restores is the **ancestor** of v2: it is
also area-only and mean-normalized, but global (one number for the whole mesh) instead of
per-piece, and uses the coefficient of variation (`sqrt(Σ(r−o)²/N)/o`) instead of the
log-ratio. v2's per-piece + log-ratio + median choices were later refinements over that
original.
