# Fabric Stretch Heatmap — Gap Analysis (Deliverable C)

## Missing functionality

1. **Mode B reference data**: no original flat-pattern geometry, no pattern↔3D correspondence independent of UVs. The spec forbids assuming UVs reconstruct the flat pattern reliably.
2. **RCSS calibration**: term undefined in project; no calibration algorithm or definition.
3. **Measurement channels**: only area ratio exists. Length, angle, directional stretch, shear all absent.
4. **Reference-mode separation**: no Mode A / Mode B UI or engine separation.
5. **Interpolation strategy**: no per-face vs per-vertex vs hybrid decision; no seam-aware vertex averaging.
6. **Shader heatmap**: vertex colors only; no fragment-shader path.
7. **Validation suite**: no synthetic geometries with known expected distortion; no real-world Mode-B validation data.
8. **Mode B UI**: no way to supply/view a flat-pattern reference.

## Missing data

- Reference flat-pattern mesh (vertices + UVs + topology) for Mode B.
- Correspondence map from pattern coordinates to 3D vertices/faces (beyond UVs).
- RCSS parameters (definition TBD by research).
- Per-piece physical dimensions (for physical strain interpretation in Mode B).
- Material properties (warp/weft stretch coefficients) — optional; spec says geometry cannot determine material behavior.

## Technical limitations

- `normalizeVertices` discards absolute scale; physical lengths need `modelToPhysicalScale` + `originalSize` applied carefully per face.
- Non-indexed geometry: shared vertices duplicated per corner — per-vertex values must average across corners, not index.
- UV seams → discontinuous per-corner UVs; smooth per-vertex interpolation across seams is invalid.
- Area-only metric conflates stretch/compression; no shear/angle separation.
- UV distortion ≠ physical strain (Mode A only); Mode B physical claims require reference data.

## Architectural conflicts

None identified. Lab 2 is explicitly designed as an isolated container (`docs/stretch-lab-2.md`) so the heatmap can be prototyped without touching Lab 1 or production Cutter. Production `Model` builds geometry with `position` + `uv` (+ optional `color`); heatmap values can be fed via `color` attribute without changing geometry pipeline.

## Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Geometry scale lost by `normalizeVertices` | Mode B physical lengths wrong | Use `modelToPhysicalScale` + `originalSize`; document unit assumptions |
| Non-indexed shared vertices | Per-vertex interpolation errors | Average across corners; prefer per-face output |
| UV seams | Smooth interpolation across seams invalid | Per-face or seam-aware vertex averaging |
| Wrong reference density (RCSS) | Distortion hidden or exaggerated | Separate calibration from measurement; no silent normalization |
| UV distortion mistaken for physical strain | False Mode B claims | Explicit mode labels; Mode B requires reference data |
| Mesh-resolution sensitivity | Scores vary with triangulation | Report resolution dependence; validate on multiple densities |
| Large meshes | CPU cost, worker comms | Worker offload; per-face computation is O(faces) |
| Degenerate triangles | NaN/Infinity | EPS guards (1e-12), non-finite → magenta, excluded from score |
