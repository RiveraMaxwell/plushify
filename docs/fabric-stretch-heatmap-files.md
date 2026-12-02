# Fabric Stretch Heatmap — Recommended File Structure (Deliverable F)

All new files under `app/src/features/lab2/` (isolated container per `docs/stretch-lab-2.md`; no imports from `features/lab/` except `labFixtures` loader pattern, none from production geometry unless consciously shared). Do not create files yet — structure only.

```
app/src/features/lab2/
  Lab2.tsx                  # existing page + viewport shell (keep, extend)
  geometryInput.ts          # Geometry Input Layer
  measurement.ts            # Measurement Engine (pure, no Three.js/React)
  reference.ts              # Reference System (Mode A / Mode B)
  calibration.ts            # RCSS Calibration System
  heatmapColor.ts           # gradient (adapt features/lab/labColor.ts)
  heatmap.tsx               # Heatmap Visualization (viewport extension)
  types.ts                  # local measurement types
  lab2.test.ts              # synthetic validation suite
  lab2.validation.test.ts   # real-world fixture checks
```

Consistent with existing conventions:
- `features/lab/` holds Lab 1 (`Lab.tsx`, `labStretch.ts`, `labColor.ts`, `labFixtures.ts`).
- `geometry/` holds shared geometry math (`obj.ts`, `seams.ts`, `lscm.ts`, `uvMap.ts`, `unfold.ts`).
- `workers/` holds offload (`geometry.worker.ts`, `processModel.ts`).
- `types/project.ts` holds the shared data model.

Lab 2 files import only from `types/project.ts`, `geometry/` (read-only helpers), and `workers/` (offload) — never from `features/lab/` logic, preserving the two-lab separation.
