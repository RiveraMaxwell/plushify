# Fabric Stretch Heatmap — Adapted Development Roadmap (Deliverable E)

| Phase | Objectives | Relevant Files | Deliverable | Dependencies | Risks | Approval |
|---|---|---|---|---|---|---|
| 1 Investigation (done) | Map spec to codebase; confirm data structures | all inspected files | Analysis report (A) | — | — | This review |
| 2 Fundamental research | UV/distortion/fabric math; method survey | docs + `features/lab/labStretch.ts` | Research report | Phase 1 | Method choice | Phase 2 sign-off |
| 3 Algorithm comparison | Compare texel density, edge-length, area, angle, conformal, LSCM, Jacobian, SVD, strain | `labStretch.ts`, `geometry/lscm.ts`, `geometry/seams.ts` | Comparison matrix + method selection | Phase 2 | Interchangeability assumption | Phase 3 sign-off |
| 4 Mathematical design | Equations, reference modes, RCSS, combined score, interpolation | new `features/lab2/` | Math spec | Phase 3 | Mode B data gap | Phase 4 sign-off |
| 5 RCSS calibration design | Define RCSS; global/local/adaptive density; outliers | new `features/lab2/` | Calibration design | Phase 4 | Hiding distortion | Phase 5 sign-off |
| 6 Architecture adaptation | Integrate engine + calibration + viz into lab2 | `features/lab2/Lab2.tsx` + new modules | Tech arch doc (D); prototype scaffold | Phase 5 | Perf / worker comms | Phase 6 sign-off |
| 7 Synthetic validation | Known-result cases: plane, stretch, shear, seams, degenerate | `features/lab2/*.test.ts` | Validation report | Phase 6 | Numerical stability | Phase 7 sign-off |
| 8 Real-world validation | Real fixtures + garment models; Mode B gated on reference data | `test_file/*.riverify` | Validation report | Phase 7 | Reference data for Mode B | Phase 8 sign-off |
| 9 Experimental prototype | Standalone prototype accepting `BufferGeometry`/`ProjectModel` | `features/lab2/` | Prototype + test suite | Phase 8 | — | Phase 9 sign-off |
| 10 Production integration | Port to Cutter / `Preview` after sign-off | `App.tsx`, `CutTool`, `Preview` | Production heatmap | Phase 9 | Shipped behavior change | Final |

Independent phases: 2–5 proceed with shared math-review checkpoints. 6 depends on 4–5. 7–9 depend on 6. 10 gated on 8–9 (and production sign-off equivalent to lab plan P4/P5).

Approval checkpoints: end of phases 2, 4, 5, 7, 9, and before phase 10.
