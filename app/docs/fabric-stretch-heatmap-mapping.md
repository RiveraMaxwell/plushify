# Fabric Stretch Heatmap — Research-to-Project Mapping (Deliverable B)

| Research Requirement | Existing Implementation | Relevant Files | Missing Components | Recommended Adaptation |
|---|---|---|---|---|
| UV-mapped 3D geometry source | `ProjectModel` with per-corner positions + UVs | `types/project.ts`, `geometry/obj.ts` | None | Reuse directly; input layer reads `vertices`/`uvs`/`faces` |
| Triangle topology | Face-major `MeshFace[]`, non-indexed | `types/project.ts` | None | Reuse; per-face-corner access |
| Mode A: UV-calibrated reference | Area ratio `3Darea/UVarea` only | `features/lab/labStretch.ts`, `geometry/unfold.ts` | RCSS calibration, length/angle/shear channels, directional stretch | Build Mode A on shared engine; UV metric as reference, RCSS normalization |
| Mode B: original flat-pattern reference | None (UVs ≠ flat pattern per spec) | — | Reference flat-pattern mesh + pattern↔3D correspondence | Define minimum reference data structure; UI to supply it; engine shared with Mode A |
| Automatic RCSS calibration | None; term not in codebase | — | RCSS definition, calibration algorithm | Research phase; implement as calibration layer separate from measurement |
| Length distortion | None | — | Edge-length comparison 3D vs reference | Per-triangle edge length ratios |
| Area distortion | `3Darea/UVarea` | `labStretch.ts`, `geometry/obj.ts` `calculateStretch` | Reference-aware area ratio (Mode B) | Extend area math to both modes |
| Angular distortion | None | — | Triangle angle / basis comparison | Per-triangle angle delta |
| Directional stretch | None | — | Singular values / principal stretches | 2×2 Jacobian / metric tensor per triangle |
| Shear | None | — | Shear separable from area | Conformal vs non-conformal decomposition |
| Combined physical distortion | None | — | Justified multi-channel combine (not arbitrary average) | Research-chosen combination preserving channels |
| Three.js geometry processing | `BufferGeometry` built in `App.tsx` `Model` | `App.tsx` | CPU measurement pipeline | Worker-based computation; geometry input from `ProjectModel` |
| Indexed vs non-indexed | Non-indexed (face-major) | `types/project.ts` | Per-vertex interpolation across duplicated corners | Average vertex values across corners |
| UV seams | Explicit per-corner discontinuity | `geometry/obj.ts` `findSeamMasks` | Seam-aware interpolation | Interpolate per-face or seam-aware vertex averaging |
| Heatmap visualization | Lab only; vertex colors; removed from Cutter | `features/lab/Lab.tsx`, `features/lab/labColor.ts` | Production integration, shader option, thresholds, legend | Adapt `LabViewport` pattern into `lab2`; extend gradient |
| Synthetic validation | None | — | Test geometries with known results | New test suite under `features/lab2/` |
| Real-world validation | Lab fixtures (`test_file/*.riverify`) | `features/lab/labFixtures.ts` | Mode B reference data | Validate Mode A on fixtures; Mode B gated on reference data |
| Worker architecture | `geometry.worker.ts`, `processModel.ts` | `workers/` | Measurement offload | Reuse worker pattern for stretch computation |

## What can be reused directly
- `types/project.ts` types (`ProjectModel`, `Vec2`, `Vec3`, `MeshFace`, `SourceMesh`)
- `geometry/obj.ts` area functions, island detection, seam masks
- `geometry/seams.ts` `faceComponents`, `meshEdges`, `uvFaceArea`
- `geometry/unfold.ts` area-scaling logic
- `features/lab/labStretch.ts` two-layer structure (as template, not algorithm)
- `features/lab/labColor.ts` gradient
- `features/lab/labFixtures.ts` fixture-loader pattern
- `features/lab2/Lab2.tsx` document-picker + viewport shell
- `workers/` computation-offload pattern

## What must be developed
- Measurement engine (length, area, angle, directional, shear per face)
- RCSS calibration system
- Mode B reference data structure + loading
- Reference-mode selection (A/B) + calibration UI
- Synthetic + real-world validation suite
- Heatmap visualization integration (vertex colors → optional shader)

## Incompatible / must not reuse without justification
- Legacy `calculateStretch` global-mean CV — known all-red artifact; superseded by lab `twolayer`.
- `labStretch` area-only metric — insufficient channel set; not Mode-aware.
