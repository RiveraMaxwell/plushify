# Stretch Heatmap Analysis — Blender vs. plushify (lab 1 & lab 2)

## Purpose
Diagnose why plushify's stretch heatmap "doesn't work" and evaluate whether porting Blender's UV heatmap source approach fixes it. Lab 1 and lab 2 are intentionally left untouched; this is read-only analysis plus an implementation sketch.

## 1. Blender UV heatmap — what it does (public knowledge, inferred)

Blender's UV Editor has a stretch visualization (Paint/Mask mode + "Stretch" display) that colors each UV face island based on how much the UV unwrap distorts the 3D surface.

**Core ideas (from Blender's public UV unwrapping / LSCM documentation and developer discussions):**
 - It measures per-face **stretch** as the deviation between the 3D triangle metric and the 2D UV triangle metric.
 - The deformation gradient `J` maps UV space to 3D space per triangle; `C = J^T J` (right Cauchy–Green tensor) gives the local metric.
 - Eigenvalues of `C` are squared principal stretches `s1^2, s2^2`. `sqrt(det C)` = area distortion ratio.
 - Two common readouts: **Area** distortion (`s1*s2` vs 1) and **Angle** (conformal) distortion (`s1/s2` anisotropy, i.e. how much right angles are skewed).
 - Visualization: per-face vertex colors blended from green (undistorted) → yellow → orange → red (distorted), driven by a user-set min/max range. Non-manifold/degenerate faces shown differently.
 - Implementation lives in Blender's C++ source under `source/blender/` — UV editing (`space_uvs.cpp`, `ui_view2d`, `draw_uv`), the LSCM/unwrapping solver (`intern/graph.cpp`, `source/blender/blenkernel/intern/mesh.cc` / `BKE_uv` helpers), and the stretch paint/`uv_stretch` draw code. Exact file paths vary by Blender version and were not re-verified against a live checkout here.

**Key takeaway:** Blender's heatmap is a **per-triangle local metric comparison** (3D first fundamental form vs UV metric → principal stretches), visualized per face with a fixed green→red gradient. It is NOT a global mean-of-ratios metric.

## 2. plushify current state — lab 1 (`/lab`)

**Files:** `app/src/features/lab/Lab.tsx`, `labStretch.ts`, `labColor.ts`, plus seam machinery from `geometry/seams.ts`.

**Metric (`labStretch.ts`):** Three modes:
 - `cv` — global-mean coefficient of variation: per-face `ratio = 3Darea/UVarea`, scored against mesh-wide mean `o`. **Known all-red artifact:** one distorted piece reddens every healthy face (global baseline poisoning). Documented as the old/broken mode.
 - `median` — per-piece median baseline + `abs(log(ratio / groupMedian))`. Fixes global poisoning, BUT a uniformly-compressed piece reads ~0 (its own median == its ratio) — invisible distortion.
 - `twolayer` (recommended) — Layer A (local deviation) + Layer B (piece severity = `abs(log(pieceMedian / globalMedianOfPieceMedians))`, λ=1). Fixes both problems. No global mean on faces.

**Visualization (`labColor.ts`):** Fixed green `#287f68` → yellow `#e5c15c` → orange `#ee884f` → red `#d9363e` gradient by raw value thresholds (0.05/0.15/0.3). Non-finite = magenta `#f04fc4`. Value is a pure `abs(log(...))` stretch deviation, **not** normalized to a user range.

**Reactivity:** Heatmap scores the **current cut graph's face components** (`faceComponents` over `draft.edges`), so every seam re-slices groupings immediately. It deliberately does NOT read the `rebuildFromSeams` output because `preserveComponent` copies imported UVs back for unsplit pieces, leaving area ratios unchanged while cutting — the heatmap would look frozen (verified: 0/40 single-edge additions changed a per-face value).

**Problem summary:** The `cv` mode is the "all-red" broken default historically shipped; `twolayer` fixes it but is lab-only diagnostics, not wired into the production Cutter heatmap. The gradient is value-thresholded, not range-normalized, so it can read "all red" or "all green" depending on data scale.

## 3. plushify current state — lab 2 (`/lab2`)

**Files:** `Lab2.tsx`, `lab2GeometryInput.ts`, `lab2Measurement.ts`, `lab2Calibration.ts`, `lab2Heatmap.ts`, `lab2Types.ts`.

**Approach:** Mode A (UV-chart reference) per-triangle Jacobian / metric-tensor comparison — closer to Blender's actual math than lab 1.
 - `lab2GeometryInput.buildFaceTables`: per-face 3D positions + UV corners, classifies each face `degenerate3d` / `singularChart` / `measurable`.
 - `lab2Measurement.measure`: builds `C = J^T J` per triangle in an orthonormal tangent frame, extracts principal stretches `s1, s2`, area ratio `sqrt(det C)`, angle deviation `ang`, anisotropy `s1 - s2`, shear `F/sqrt(E*G)`. Channels: area, length (max |log s|), angle, directional, shear. **No combined score** (deliberately, per spec §6.6 — "not an arbitrary average").
 - `lab2Calibration.calibrate`: per-group median scale (phase-5 firewall — display-only, never rewrites stored values).
 - `lab2Heatmap.heatmapColorForValue`: maps a channel value through green→yellow→orange→red by a **fixed per-channel min/max range** (e.g. area 0.7–1.4, length 0–0.4 log). Non-measurable = magenta.

**Problem summary:** Lab 2 is the mathematically sounder of the two (local metric tensor, principal stretches, per-channel range normalization). But it is a **prototype / "empty container"** — Lab2.tsx wires it to a 3D pane only; it is not connected to the Cutter or the production heatmap path, and Mode B (flat-pattern reference) is explicitly not implemented (plushify lacks the data).

## 4. Why "the heatmap doesn't work" — root causes (verified from code)

1. **Global mean poisoning (`cv` mode in lab 1).** `scoreCv` computes one mesh-wide `o = totalModelArea / totalUVArea` and scores every face `abs(ratio - o) / o`. One stretched island skews `o`, turning all other faces red. This is the archived "all-red" artifact the lab was built to reproduce/fix.
2. **No normalization to a display range.** `labColor.heatmapColor(value)` uses hard absolute thresholds (0.05/0.15/0.3) on a raw `abs(log(...))`. Data outside that range clips to green or red; there's no per-document autoscale or user min/max, so results look arbitrary.
3. **Heatmap frozen during cutting (lab 1).** Because it avoids reading `rebuildFromSeams` output (correctly, to react to cuts), it scores draft components on **imported UVs**. On imported UVs that are already decent, the heatmap barely moves as you cut — looks like it "doesn't work" even though the metric is reactive.
4. **Lab 2 is disconnected.** Its measurement engine is sound but only renders to the `/lab2` 3D pane; nothing feeds the Cutter's production viewport.

## 5. Porting Blender's source heatmap approach to plushify

### What to adopt (blender-like, already close to lab 2)

Blender's method and lab 2's `lab2Measurement.faceMetrics` are structurally the same: per-triangle `J`, `C = J^T J`, principal stretches `s1, s2`, area ratio, angle deviation. The port is **low-risk** because lab 2 already implements this exact math in pure TypeScript (no Blender C++ deps needed).

| Blender concept | plushify equivalent | Gap to close |
|---|---|---|
 Per-triangle deformation gradient `J` (UV→3D) | `lab2Measurement.faceMetrics` J | none (present) |
 `C = J^T J`, eigenvalues → principal stretches `s1, s2` | present (`s1`, `s2`) | none |
 Area distortion `s1*s2` | `ratio = sqrt(det C)` | none |
 Angle/conformal distortion `s1/s2` | `aniso = s1 - s2`, `ang` | none |
 Per-face vertex-color heatmap | `Lab2Viewport` + `lab.tsx` vertexColors | none (pattern present) |
 User min/max range normalization | `CHANNEL_VIEW` fixed ranges (lab 2) | make ranges configurable/autoscale |
 Combined stretch score (area + angle) | **absent** (lab 2 deliberately has none) | add if product wants a single "stretch" value |

### What NOT to copy blindly
 - **Blender is C++ with its own mesh data structure (BMesh/Mesh), UV loops, and draw pipeline.** plushify is TypeScript/Three.js over `ProjectModel` (flat arrays of faces/vertices/uvs). Do **not** port Blender source files or C++ patterns; port only the **metric math** into the existing TypeScript structure.
 - **Blender's LSCM solver.** plushify already has `geometry/lscm.ts` and lab 1's flattener-compare (planar vs LSCM). The heatmap measures distortion of *existing* UVs; it does not need to re-solve unwrapping. Reusing Blender's solver is out of scope.

### Recommended implementation (additive, touches no lab 1 / lab 2 source)

Build this in **lab 3** (`app/src/features/lab3/`, the empty sandbox just created) so lab 1 and lab 2 stay frozen:

1. **Metric module** `lab3Stretch.ts` — per-face principal stretches from `lab2Measurement.faceMetrics`-style `C = J^T J` (reimplement in lab 3 to keep lab 2 untouched, or import `lab2` only if you decide to share). Output per-face `stretch = max(s1, 1/s2)` or area ratio + angle blend — your choice of combined score (lab 2 explicitly avoids one; lab 3 is where you experiment).
2. **Normalized display** `lab3Color.ts` — gradient driven by a **per-document min/max** (autoscale from data percentiles, or user sliders), not hard absolute thresholds. This directly fixes the "all red / all green" clipping.
3. **Viewport** — reuse the `Lab3.tsx` plain mesh + vertexColors pattern, gated by a heatmap toggle.
4. **Wire into Cutter later** — once validated in lab 3, port the metric + normalized color into the production `Preview`/Cutter heatmap path (currently `showStretchHeatmap` in `Preview` / `calculateStretch` in `geometry/obj.ts`).

### Do you need to rework UV entirely?

**No.** None of lab 1, lab 2, or a Blender-like port requires changing UV generation, import, or the `ProjectModel` UV layout. The heatmap reads existing `model.uvs` per face.

What you **do** need (if not already present):
 - Correct per-face UV corner access (`model.uvs[face.uvs[k]]`) — already present in both labs.
 - Non-degenerate UV triangles (area > eps) — already classified (`singularChart`).
 - A consistent face↔UV correspondence — already present.

The UV **layout quality** (how well islands are packed/unwrapped) determines the heatmap values; that's a data/unwrap problem, not a UV data-structure problem. If imported UVs are badly stretched, the heatmap will correctly show red — that's the heatmap working, not broken.

## 6. Verdict

| Question | Answer |
|---|---|
 Does Blender source map 1:1 to plushify? | No — Blender is C++/BMesh; port the **math** (per-triangle `C = J^T J`, principal stretches, area + angle distortion) into TypeScript, not the source files. |
 Is our math close to Blender? | Lab 2 is already essentially Blender-aligned (local metric tensor, principal stretches). Lab 1's `cv` is the outlier (global mean — the known broken mode). |
 Do we need to rework UV? | No. Read existing UVs; no data-model change. |
 Where to implement? | **Lab 3** (`/lab3`, newly created, empty sandbox). Add `lab3Stretch.ts`, `lab3Color.ts`, wire into `Lab3.tsx`. Validate, then port to production Cutter heatmap. |
 What actually fixes "heatmap doesn't work"? | (a) Stop using global-mean `cv`; use per-piece/local principal stretches. (b) Normalize colors to a per-document/user min-max range instead of hard absolute thresholds. |

Lab 1 and lab 2 remain untouched per your constraint; all experimentation goes in lab 3.