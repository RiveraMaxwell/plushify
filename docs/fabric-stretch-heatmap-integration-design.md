# Fabric Stretch Heatmap - Integration Design (Deliverable, Phase 6)

Status: design only, read-only; no application/source files created or modified (this deliverable lives under docs/).
Builds on: fabric-stretch-heatmap-architecture.md (D, conceptual), fabric-stretch-heatmap-math-spec.md (Phase 4, contracts/guard classes), fabric-stretch-heatmap-rcss-calibration.md (Phase 5, calibration layer), fabric-stretch-heatmap-spec.md (adapted requirements + Mode A/B gap analysis).
Related repo facts (verified Phase 1): app/src/features/lab2/Lab2.tsx (picker + standalone viewport, no stretch code), app/src/features/lab/labFixtures.ts (shared loader), app/src/workers/ (worker client pattern with test-mode import fallback), app/src/features/lab/Lab.tsx (per-face vertex-color heatmap precedent: BufferGeometry with color attribute + vertexColors material).

## 1. Scope guard
- Phase 6 fixes contracts and wiring, not behavior: no measurement math, no calibration values, no color thresholds, no code files.
- Lab 2 only: nothing here touches the Cutter, App.tsx production routes, features/lab/, or shared geometry modules (read-only imports only).
- Engine modules stay pure (no React, no three imports); the single .tsx consumer owns all rendering wiring, mirroring Lab.tsx split between LabViewport (rendering) and pure metric modules.
- Contract sketches below are signatures/names for approval; typing details may adjust during Phase 9 implementation without re-opening the architecture.


## 2. Composition root (who owns what)
```
Lab2 page (React, features/lab2/Lab2.tsx - modified in Phase 9)
  |  owns: source list/selection, mode, results state, diagnostics surface
  |  wires: loader (labFixtures) -> StudioDocument -> ProjectModel
  |
  +--> geometryInput.build(model)            [pure, sync, memoized on model]
  +--> measurement.measure(tables, ref)       [pure; sync small / worker large - see 5]
  +--> calibration.calibrate(input)           [pure]
  +--> heatmap.faceColorTable(result, viewOpts) [pure]
  +--> Lab2Viewport  (existing, extended): BufferGeometry + color attribute, OrbitControls, hover readout
  |
  +--> Diagnostics  : flags, provenance, coverage, mode label, calibration identity
```
## 3. Engine contracts (sketch signatures; implementation in Phase 9)
```ts
// geometryInput.ts - pure, sync
type FaceClass = measurable | degenerate3d | singularChart | unmeasurable | extreme
buildFaceTables(model: ProjectModel): FaceTables
  // tables: faceIds, p (3x3), q (2x2), groups (pieceId | faceComponents), flags
```
```ts
type ReferenceMode = uv-chart | flat-pattern
interface ReferenceDef
  kind: ReferenceMode
  id: string                    // provenance
  basis: uv-chart | pattern-coords
  calibration: similarity | scale-unit | none   // rcss reserved (Phase 5 D1)
  validity: ValidityConditions      // per mode (math spec sec 6)
  physicalScale?: number         // cm/unit; Mode B claims only (Q4)
referenceAvalid(def, tables, doc): ok | reason
```

## 4. Lifecycle and data flow
1. Load document (existing loader) -> model (memo on model identity; repo conventions).
2. buildFaceTables(model) memoized; classification deterministic.
3. measure(tables, reference): worker when the heuristic trips (section 5), else sync; Worker failure path keeps app usable (pattern: workers/processModel.ts).
4. calibrate only when a definition is selected and valid; parked-RCSS (D1) -> relative-only results flagged.
5. faceColorTable for view; viewport consumes measurement and view only.
6. Selection/mode/view changes re-run 3-5; doc changes re-run 1-5.
7. No disposal needs beyond existing BufferGeometry disposal in Lab2; no GPU/persistence introduced; nothing crosses network or storage.

## 5. Worker-vs-main decision rule (pattern reuse, thresholds TBD in Phase 7)
- Small meshes: main-thread, memoized (lab-scale meshes already do per-frame work in-repo, e.g. Lab.tsx memos).
- Large meshes: Web Worker following the existing workers/ client shape (module worker, request/response with ok/error, worker.terminate(), test-mode direct import fallback as workers/processModel.ts does).
- Both paths produce identical FaceMeasurements (same core function); transport only serializes plain data across boundary.

## 6. Rendering integration (extends existing Lab2Viewport; Lab.tsx precedent)
- Colors ride the existing per-face path: BufferGeometry color attribute (3 floats per corner) when results and view exist
- Same technique as Lab.tsx (memo on [model, lab, showHeatmap], vertexColors material); rebuild attribute on result/view change
- Hover readout, edges, lights, background, OrbitControls unchanged; disposal per existing Lab2 viewport
- Flagged/degenerate faces keep designated display color; legend labels non-finite or calibrated-relative values
- Shader path: not in scope; a later GPU view needs no engine change

## 7. Diagnostics and UI surface
- Always-visible: source name, mode (A/B), reference id when Mode B, active channels, flag counts by class, aggregation coverage (n, flagged, area weight), calibration definitionId and status (incl. parked when D1 unresolved), stability probe result.
- Controls: channel selector, per-channel toggle, palette/threshold (view state), mode switch; re-run via section 4 triggers.
- Empty/degenerate/error states follow the existing Lab2 patterns (lab-empty, error div, picker behavior); no new document-level errors.
## 8. Boundary rules (isolation invariants)
- features/lab2 imports: types/project (types), geometry helpers (read-only), workers client pattern, generic utils. Nothing from features/lab/ beyond the existing labFixtures import.
- No mutation of imported models or UVs (pure reads, as seams.ts builds new arrays).
- No shared-module changes; Lab2 stays deletable without touching the rest (stretch-lab-2.md invariant).
- Deterministic outputs for identical inputs (Phase 7 prerequisite).

## 9. Phase 6 gate
1. Contracts in section 3 approved (sketches; semantics binding).
2. Composition/wiring (section 2) and lifecycle (section 4) approved.
3. Section 6 per-face attribute rendering accepted as default.
4. Worker decision rule (section 5) accepted; thresholds are Phase 7 data work.
5. Open item: roadmap E lists validation (Phase 7) before prototype (Phase 9); planned resolution - Phase 7 runs analytical/tabletop checks of the math spec (expected values, estimator properties, guard behavior, hand-built micro meshes) - to be confirmed by you at the gate; alternative is reordering. Nothing was implemented or reordered.
6. This phase wrote no application/source files and changed none; Phase 9 implements features/lab2/* per fabric-stretch-heatmap-files.md (F).
Worker contract pre-exists: app/src/workers/processModel.ts (module worker, ok/error envelope, worker.terminate(), test-mode direct import fallback) and app/src/workers/geometry.worker.ts (handles obj and seams messages). The measurement worker follows this shape; no new infrastructure.


