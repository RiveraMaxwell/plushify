# Stretch heatmap — Version 1 (SVD directional modes) — explained

> Archived reference for `version1_code.ts`. This is the stretch heatmap that lived in
> `/app` before the "low-stretch UV map" (archived CV metric) replacement.
> Source: `app/src/geometry/obj.ts` (`calculateStretch`, lines 280-355) + `app/src/App.tsx`
> (heatmap wiring, lines 50-53 / 193-199 / 349-350 / 425-431 / 433).

## Goal

Show **where the flattening had to fight the shape**, decomposed into the three independent
ways a triangle can be distorted when it is flattened into UV space:

1. **Stretch** — the surface is pulled apart (UV triangle larger than it should be).
2. **Compression** — the surface is squeezed (UV triangle smaller than it should be).
3. **Shape / shear** — the triangle is skewed without changing area (non-conformal).

This is the modern evolution of the archived "low-stretch UV map" idea: same source data
(per-triangle 3D area vs UV area) but it adds a proper **Jacobian singular-value
decomposition** per triangle to separate the three failure modes instead of blending them
into one number.

## How it works

### 1. Per-face areas
For every triangle: `modelArea` = 3D triangle area (half the cross-product magnitude),
`uvArea` = 2D shoelace area. Faces with `uvArea ≤ 1e-12` are **degenerate** (collapsed UV
triangle → unflattenable).

### 2. Global mean ratio (measurable faces only)
`averageAreaRatio = measurableModelArea / measurableUvArea` — the average 3D-units² per
UV-unit², computed over faces that can be measured. Degenerate faces are **excluded** from
this ratio so one collapsed triangle cannot inflate the global scale for everyone else.
`globalUvScale = 1 / sqrt(averageAreaRatio)` brings UV distances onto the 3D scale.

### 3. Per-triangle Jacobian → directional scales
Each face builds the 2×2 affine Jacobian mapping the local 3D triangle basis onto UV space,
then takes its two singular values `σmax, σmin` (the "directional scales"), each divided by
`globalUvScale` so a uniform UV scale reads as `1`. These are the amount the surface is
stretched along its two principal axes.

### 4. The three modes
- `stretchPerFace = max(0, σmax − 1)` — how far the worst axis is stretched beyond 1.
- `compressionPerFace = max(0, 1/σmin − 1)` — how far the best axis is compressed below 1.
- `shapePerFace = σmax/σmin − 1` — shear / non-conformality (area-preserving skew shows here).
- `perFace` (overall) = `max(stretch, compression)` — the worst of the two area modes.

### 5. Aggregate score (area-weighted RMS, skip degenerate)
`weightedScore(values)` = `sqrt(Σ value²·modelArea / Σ modelArea)` over faces where the value
is finite **and** the 3D area is non-trivial. `cleanScore` snaps ~0 results to exactly 0.

- `score = cleanScore(weightedScore(perFace))` — the headline number (overall).
- `modeScores.{stretch,compression,shape}` — same RMS per mode.

A single collapsed face stays `+Infinity` per face (so it renders as invalid) but is **skipped**
from the aggregate, so it no longer takes the whole model's score to `Infinity`. This is the
explicit fix for the archived CV metric's all-or-nothing behavior.

### 6. Extras
- `affectedAreaRatio` — fraction of total 3D area where `perFace ≥ 0.15` (how much of the
  surface is visibly distorted).
- `worstFace` — argmax of `perFace`.

## The UI (App.tsx)
- `ActiveHeatmap = 'none' | 'v1' | 'v2'` — a single tri-state so v1 and v2 are mutually
  exclusive (you can never turn both on).
- v1 is a `ViewportTool` (icon ◐) whose click toggles `activeHeatmap` to/from `'v1'`, and
  whose submenu offers four buttons — **overall / stretch / compression / shape** — driven by
  `heatmapMode`.
- `displayedQuality` (v1 branch) selects `perFace`/`stretchPerFace`/`compressionPerFace`/
  `shapePerFace` according to `heatmapMode`.
- `modeScore` selects `score` (overall) or `modeScores[heatmapMode]` for the legend.
- `inspectedScales` shows the hovered/worst face's `[σmax, σmin]`.

## Color
Faces are painted by the shared `heatmapColor` gradient (green → yellow → orange → red), keyed
on the selected per-face value. Non-finite values (degenerate faces) render magenta `#f04fc4`.
This gradient is SHARED with v2 and is kept by the replacement.

## Strengths / weaknesses
- **Strengths:** separates area distortion from shear; area-weighted so large faces dominate
  the score; robust to a single degenerate face; four readable sub-views.
- **Weaknesses:** complex (Jacobian + SVD per triangle); "overall" still blends stretch +
  compression; normalizes against the whole model, so one unflattenable piece reddens
  everything (this is exactly what v2 / the archived metric avoid).
