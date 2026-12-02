# Fabric Stretch Heatmap — Adapted Architecture (Deliverable D)

Conceptual responsibilities (not mandatory separate files), implemented under `features/lab2/` following existing repo conventions. No source modified yet.

## Data flow

```
ProjectModel (positions, UVs, topology, pieceId, seamMask)
        │
        ▼
[Geometry Input Layer]  extract per-face 3D/UV corner arrays;
                         detect degenerate triangles;
                         expose per-face + per-vertex accessors
        │
        ▼
[Measurement Engine]   pure functions (no Three.js/React);
                         per-triangle: edge lengths, area, angles,
                         2×2 Jacobian → singular values (directional,
                         principal stretch, shear);
                         output per-face measurement channels
        │
        ▼
[Reference System]     Mode A: UV metric as reference (automatic RCSS)
                       Mode B: reference flat-pattern mesh + correspondence
                       (shared engine, independent references)
        │
        ▼
[Calibration System]   RCSS normalization separate from measured distortion;
                       calibration ≠ display normalization
        │
        ▼
[Heatmap Visualization] per-face color attribute on BufferGeometry
                         (reuse LabViewport pattern); optional shader;
                         gradient; thresholds; legend
        │
        ▼
Three.js Canvas (existing Model / Lab2Viewport)
```

## Module responsibilities

**Geometry Input Layer** (`features/lab2/geometryInput.ts`)
- Accept `ProjectModel`; build typed arrays for positions/UVs/topology.
- Compute per-face 3D area, UV area, edge lengths (3D and UV).
- Detect degenerate triangles (EPS guard).
- Provide per-face and per-vertex (seam-averaged) accessors.
- Pure, no rendering deps. Style mirrors `lab/labStretch.ts`.

**Measurement Engine** (`features/lab2/measurement.ts`)
- Per-triangle local metric comparison: 3D first fundamental form vs UV metric.
- Jacobian / metric tensor → singular values → max/min principal stretch, direction, anisotropy, shear.
- Channels: length (edge ratios), area (ratio), angle (delta), directional (principal stretches), shear.
- Output per-face `MeasurementResult { length, area, angle, directional, shear, combined }`.
- Independent of reference mode; reference injected as parameter.

**Reference System** (`features/lab2/reference.ts`)
- `ReferenceMode = 'uv' | 'flatPattern'`.
- Mode A: reference = UV metric (automatic RCSS).
- Mode B: reference = flat-pattern mesh + correspondence (data structure TBD by research).
- Shared engine; independent reference definitions + calibration.

**Calibration System** (`features/lab2/calibration.ts`)
- RCSS definition (research output): global / local / adaptive reference density.
- UV island scale differences, triangle density, model-scale differences.
- Output: calibration factor per region; measured distortion kept distinct from calibrated value and from display normalization.
- Must not hide actual distortion.

**Heatmap Visualization** (`features/lab2/heatmap.tsx`, `features/lab2/heatmapColor.ts`)
- Per-face `color` attribute on `BufferGeometry` (reuse `LabViewport` pattern).
- `heatmapColor` gradient (reuse/adapt `lab/labColor.ts`).
- Mode selector (A/B), channel selector, threshold, legend, toggle.
- No production Cutter changes until sign-off.

## Geometry processing
- Read `ProjectModel.vertices`/`uvs`/`faces` (face-major).
- Build non-indexed per-face arrays; duplicated shared vertices handled by per-face output + optional corner-averaging for vertex display.
- UV seams respected: no interpolation across seam edges.
- `modelToPhysicalScale` applied for physical-length interpretation (Mode B), not for dimensionless UV ratios.

## Measurement processing
- CPU, per-triangle, O(faces). Worker offload via existing `geometry.worker.ts` pattern for large meshes.
- Numerical stability: EPS guards, non-finite handling, singular-matrix fallback.

## Reference modes
- Mode A (UV-calibrated): no extra input data; RCSS auto-calibrated from mesh.
- Mode B (flat-pattern): requires reference mesh + correspondence; engine identical, reference swapped.

## Calibration
- Three layers kept separate: (1) reference calibration, (2) measured distortion, (3) display normalization.
- Calibration reported alongside raw values; never silently applied.

## Visualization
- Vertex-color heatmap via `BufferGeometry.color` attribute; `meshBasicMaterial vertexColors toneMapped={false}`.
- Gradient: green → yellow → orange → red; magenta for non-finite/degenerate.
- Independent channel visualization + combined score.
