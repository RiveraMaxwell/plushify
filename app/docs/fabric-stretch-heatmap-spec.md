# Fabric Stretch Heatmap — Adapted Research Specification (Deliverable G)

Revised version of `app/docs/fabric_stretch_heatmap_research_prompt.md`, adapted to the plushify architecture. Scientific objectives preserved; terminology, data assumptions, integration, architecture, validation, and constraints adapted. Requirements that cannot currently be supported are explicitly identified.

Status: specification only. No algorithm implemented. No source modified.

## Project mission

Develop a physically meaningful Fabric Stretch Heatmap for the plushify Three.js application, analyzing UV-mapped 3D geometry (`ProjectModel`) to measure distortion between a 3D surface and its 2D UV representation, with two reference modes and automatic RCSS calibration. Mathematically defensible, numerically stable, performant. Research-first; approval at major milestones.

## Target environment (adapted)

- Three.js r185.1 via `@react-three/fiber` ^9.6.1 and `@react-three/drei` ^10.7.7.
- Geometry source: UV-mapped 3D model as `ProjectModel` (`src/types/project.ts`): `vertices: Vec3[]`, `uvs: Vec2[]`, `faces: MeshFace[]` (per-corner indices, non-indexed, shared vertices duplicated per corner).
- Primary application: fabric and clothing analysis (plush garment workflow).
- Computation: CPU on main thread or Web Worker (`src/workers/` pattern); visualization via `BufferGeometry` vertex colors (existing `Model` / `Lab2Viewport` pattern), optional fragment shader later.

## Confirmed requirements (adapted)

| Category | Requirement | Adaptation |
|---|---|---|
| Application | Fabric and clothing | plush garment workflow |
| Geometry source | UV-mapped 3D model | `ProjectModel`; non-indexed face-major; UVs per corner |
| Primary measurement | Combined physical distortion | Dimensionless UV ratio (Mode A) + physical strain (Mode B, if reference available) |
| Measurement channels | Length, area, angle, directional, shear | All to be built; area exists in lab |
| Reference mode A | UV-calibrated reference | UV metric as reference; automatic RCSS |
| Reference mode B | Original flat-pattern reference | **Not currently supported** — no flat-pattern data or correspondence; minimum structure to be defined |
| Calibration | Automatic RCSS reference-density | RCSS definition TBD; calibration separate from measurement |
| Algorithm scope | Existing or novel | Reuse `features/lab/labStretch.ts` two-layer structure as template |
| Validation | Synthetic and real-world | Fixtures at `test_file/*.riverify`; Mode B gated on reference data |
| Visualization | Three.js heatmap | Vertex colors (existing); optional shader |
| Workflow | Approval at each major phase | Roadmap checkpoints |

## Two reference modes (adapted)

### Mode A: UV-calibrated reference

**Purpose:** Measure distortion between the 3D surface and its UV representation.

Input (all present in `ProjectModel`):
- 3D vertex positions.
- UV coordinates.
- Triangle topology.

Research and implement a method that compares the local 3D surface metric with the corresponding UV metric. Investigate automatic RCSS reference-density calibration.

Determine how much of the measured difference represents actual local distortion rather than arbitrary UV scale, rotation, or normalization.

Important considerations:
- UV coordinates can have arbitrary scale.
- UV islands can have different scales.
- UV coordinates can be rotated or translated.
- UV layouts can contain seams.
- UV islands can overlap.
- UV coordinates do not automatically represent physical fabric dimensions.

Determine how reference calibration should work without hiding genuine local distortion.

This mode measures UV parameterization distortion. It must not automatically claim to measure physical fabric strain.

### Mode B: Original flat-pattern reference

**Purpose:** Measure physical deformation relative to the original flat fabric pattern.

Input:
- Current 3D geometry.
- UV coordinates.
- Original flat-pattern geometry or equivalent reference data.
- Correspondence information between the pattern and the 3D surface.

Investigate how to compare the original flat fabric dimensions against the corresponding deformed 3D surface.

Research:
- Original pattern dimensions.
- Correspondence between pattern coordinates and 3D vertices.
- Reference triangle construction.
- Reference edge lengths.
- Reference area.
- Directional deformation.
- Shear deformation.
- Pattern-to-surface mapping.

The system must identify what additional data is necessary.

**Gap:** plushify has no independent flat-pattern geometry; UVs are the only 2D representation. Do not assume that the original flat pattern can always be reconstructed accurately from UV coordinates.

If the reference pattern is unavailable, explain what can and cannot be measured.

This mode should provide actual deformation measurements only when the reference configuration is sufficiently defined.

### Mode separation

Both modes should use a shared mathematical measurement engine where appropriate, but retain independent reference definitions and calibration.

Their outputs must be clearly identified.

Do not silently convert a UV distortion measurement into a physical strain measurement.

## Research phases (adapted)

**Phase 1 — Investigation (complete):** geometry/UV pipeline, existing heatmap, data model. Deliverable: analysis report (`fabric-stretch-heatmap-analysis.md`).

**Phase 2 — Fundamental research:** UV/distortion/fabric math; metric tensors, Jacobian, SVD, principal stretches. Deliverable: research report. Stop for approval.

**Phase 3 — Existing algorithm comparison:** texel density, edge-length, area, angle, conformal, LSCM, Jacobian, SVD, strain; comparison matrix; applicability to Mode A/B. Deliverable: comparison report. Stop for approval.

**Phase 4 — Mathematical design:** local surface mapping, length/area/angle/directional/shear distortion, combined score (not arbitrary average), interpolation (per-face vs per-vertex vs hybrid; seam-aware). Deliverable: math spec. Stop for approval.

**Phase 5 — Automatic RCSS calibration:** define RCSS; global/local/adaptive density; island scale; triangle density; model scale; outliers; stability. Distinguish calibration / measured distortion / display normalization. Calibration must not hide distortion. Deliverable: calibration design. Stop for approval.

**Phase 6 — Architecture adaptation:** geometry input, measurement engine, reference system, calibration, visualization; Three.js compatibility (`BufferGeometry`, indexed/non-indexed, shared vertices, UV seams, workers); numerical stability (degenerate triangles, zero area, division by zero, NaN/Inf). Deliverable: tech arch doc (`fabric-stretch-heatmap-architecture.md`). Stop for approval.

**Phase 7 — Synthetic validation:** undistorted plane, uniform expansion/compression, anisotropic stretch, angle distortion, shear, irregular triangulation, different densities, UV seams, overlapping islands, degenerate triangles. Expected vs actual; error measurements; both modes where applicable. Deliverable: validation report. Stop for approval.

**Phase 8 — Real-world validation:** real garment models/UV layouts from `test_file/*.riverify`; Mode B only when reference data available. Deliverable: validation report. Stop for approval.

**Phase 9 — Experimental prototype:** standalone, accepts `BufferGeometry`/`ProjectModel`, Mode A + B where reference available, RCSS, combined + independent channels, invalid-geometry handling, heatmap-compatible output. Measurement engine independent of rendering. Not integrated into production yet. Deliverable: prototype + test suite. Stop for approval.

**Phase 10 — Production integration:** port to Cutter/`Preview` after sign-off (equivalent to lab plan P5). Only after validation.

## Visualization

- Heatmap color mapping; numerical interpretation; thresholds; combined + independent channel visualization; display normalization; directional visualization.
- Same physical measurement interpretable across models/reference configs; avoid misleading normalization.
- Reuse `features/lab/labColor.ts` gradient; vertex-color pattern from `features/lab/Lab.tsx` `LabViewport`.

## Final deliverables

A. Research documentation (UV/distortion/fabric fundamentals)
B. Mathematical specification (equations, variables, reference modes, RCSS, combined scoring, interpolation, numerical stability)
C. Architecture (pipeline, Three.js integration, module responsibilities, performance)
D. Experimental prototype (calculations, synthetic suite, real-world validation, performance)
E. Implementation specification (file structure, interfaces, integration plan, sequence)
F. Final technical report (selected algorithm, justification, alternatives, accuracy, limitations, performance, production recommendations)

## Strict development rules (adapted)

1. Research before implementation.
2. Do not invent formulas without mathematical justification.
3. Support claims with reputable sources.
4. Distinguish facts from hypotheses.
5. Do not confuse UV distortion with physical strain.
6. Do not assume UV coordinates contain the original flat pattern.
7. Do not hide distortion through automatic calibration.
8. Preserve individual measurement channels.
9. Validate against mathematically known results.
10. Do not modify production code during research.
11. Request approval at every major milestone.
12. Reconsider assumptions when evidence contradicts.
13. Document unsuccessful approaches.
14. Make experiments reproducible.

## Requirements that cannot currently be supported

- Mode B (original flat-pattern reference): no flat-pattern geometry or pattern↔3D correspondence in plushify. Requires new data structure + loading UI.
- Physical strain values in absolute units: `normalizeVertices` discards absolute scale; physical lengths need careful application of `modelToPhysicalScale` + `originalSize`.
- Shader-based heatmap: vertex colors only today; fragment shader is a later option.

## Initial execution

Begin with Phase 2 (fundamental research). Do not implement. Do not modify project files. Produce structured research report; summarize findings, critical assumptions, missing info, next phase; request explicit approval before proceeding.

**Ultimate objective:** Build a reliable UV-driven Fabric Stretch Analysis system for Three.js that can distinguish UV parameterization distortion from actual physical fabric deformation, with mathematically justified measurements, automatic reference calibration, and validated heatmap output.
