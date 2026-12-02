# Fabric Stretch Heatmap — Existing Project Analysis (Deliverable A)

Status: investigation complete, read-only. No source code modified.
Source: `app/` repository, inspected at `d:\source_code\plushify\app`.

## 1. Application architecture

**Stack**: React 19, Three.js r185.1, Vite, vitest, oxlint, TypeScript ~6. IndexedDB (dexie) persistence. Web Worker for geometry processing (`src/workers/geometry.worker.ts`, `src/workers/processModel.ts`).

Routes: `/` dashboard, `/workspace/:id` editor (workbench tools: Showcase, Cutter, Pattern, Color, Marking, Size, Print), `/lab` (Stretch lab 1, finished), `/lab2` (Stretch lab 2, clean-slate empty container), `/lab-marking`.

Entry: `src/main.tsx` → `src/App.tsx`. The shell owns routing and the `Editor`/`Dashboard` split. Each workbench tool pairs an inspector + viewport rendered through a shared `Preview` component hosting a `Model` (Three.js mesh) inside a `<Canvas>`.

## 2. Core data model

File: `src/types/project.ts` (authoritative schema).

```ts
ProjectModel { vertices: Vec3[]; uvs: Vec2[]; faces: MeshFace[]; originalSize: Vec3 }
MeshFace { vertices: [number, number, number]; uvs: [number, number, number]; pieceId: number; seamMask: number }
SourceMesh { model: ProjectModel; coordinateFrame: CoordinateFrame; modelToPhysicalScale: number }
PatternPiece { id, templateId?, faceIds[], direction?: [Vec2, Vec2], directionType?, mirrored?, rotation }
StudioDocument { sourceMesh: SourceMesh; cutGraph: CutGraph; pieceSet: PieceSet; materialPlan: MaterialPlan; ... }
```

Key facts:
- `ProjectModel` is **non-indexed / face-major**: every face carries its own 3 corner vertex indices and 3 corner UV indices. Shared vertices are duplicated per corner. UVs are per-corner, so UV seams are explicit discontinuities.
- `face.pieceId` = UV-island id assigned at import (`findUvIslands` in `obj.ts`). Pieces = UV islands.
- `SourceMesh.modelToPhysicalScale` = cm per model unit (set at project creation: `50 / maxRange`). `normalizeVertices` in `obj.ts` collapses absolute scale to unit cube; physical meaning survives only via `originalSize` (bounding box) + `modelToPhysicalScale`.
- Every project carries one fabric by default; `MaterialPlan` maps pieces → `FabricColor`. `PatternPiece.direction` gives grain (two piece-local UV points); `directionType` is `stretch` or `nap`.

## 3. Geometry pipeline

### Import (`src/geometry/obj.ts` `processObj`)
Parses `v`, `vt` (required — throws if missing), `f` with `v/vt` corners; quads split to two tris.
1. `normalizeVertices` — center + scale to unit max axis. Absolute 3D scale is discarded here. `originalSize` and `modelToPhysicalScale` are the only physical-scale carriers.
2. `findUvIslands` — BFS over faces sharing UV coordinates → `face.pieceId`.
3. `findSeamMasks` — UV edges used by exactly one face → seam bitmask per face edge.
4. `calculateStretch` — legacy global-mean CV metric. Used only for an import diagnostic number, not per-face coloring.

### Rendering (`src/App.tsx` `Model`)
Builds `BufferGeometry` (memo on `model`): `position` and `uv` face-major attributes, `computeVertexNormals`, optional `color` attribute (vertex colors) when a heatmap is active. Geometry rebuilt wholesale when `model` changes; no incremental updates.

### Cut graph / rebuild (`src/geometry/seams.ts`)
`meshEdges`/`faceComponents` — connected components over non-seam edges. `projectComponent` — planar axis-drop projector. `flattenComponent` — LSCM projector with planar fallback (lab-only). `rebuildFromSeams`/`rebuildFromSeamsWith` — re-projects components that lose their UV island; reuses imported UVs otherwise. `reprojectAll` — force every component through a projector (lab diagnostic).

### Worker (`src/workers/geometry.worker.ts`, `processModel.ts`)
`processModel` runs `obj.processObj` in a worker. `rebuildPattern` runs `seams.rebuildFromSeams` in a worker. Test mode imports modules directly.

## 4. UV system

- UVs stored as `Vec2[]` in `ProjectModel.uvs`; indexed per face-corner via `MeshFace.uvs[3]`.
- Single UV channel only. No multiple UV sets.
- UV seams = explicit per-face-corner discontinuity (seamMask bit per edge; `findSeamMasks`).
- UV islands = `pieceId` groups from `findUvIslands` (connectivity over shared UV coordinates).
- No UV overlap detection beyond island connectivity.
- No UV normalization/scaling at runtime; import OBJ UVs are used as-is. `unfoldTargets` area-scales UVs to match 3D area for the flatten preview only (display, not measurement).
- UV data can be rewritten by `rebuildFromSeams` (Apply) — the known heatmap-corruption path (planar axis-drop collapses curved regions).

### Available UV info
Per-face-corner UVs, UV area per face (`uvFaceArea` in `seams.ts`), UV island membership (`pieceId`), seam edges, UV layout SVG (`buildUvMapGeometry` in `uvMap.ts`).

### Missing UV info
- Original flat-pattern reference geometry for Mode B.
- Pattern↔3D correspondence beyond UVs (the spec explicitly warns UVs ≠ flat pattern).
- UV overlap detection. Multiple UV channels.

## 5. Existing heatmap implementation

**Production (Cutter)**: heatmap **removed**. `Preview.showStretchHeatmap` prop is unused. `useCutToolController` computes legacy `calculateStretch` (global-mean CV) as a number only — no per-face values, no coloring. See `docs/stretch-heatmap-lab-plan.md` §1.

**Lab (`/lab`)**: the only working per-face heatmap.
- `src/features/lab/labStretch.ts` — `calculateLabStretch(model, mode, lambda)`. Pure. Modes: `cv` (global-mean baseline, the all-red artifact), `median` (per-piece median, hides uniformly-bad pieces), `twolayer` (default: Layer A local log-deviation vs piece median + Layer B piece severity vs global median of piece scales; combined `A + λB`). Degenerate faces → non-finite → excluded from score, drawn magenta.
- `src/features/lab/labColor.ts` — `heatmapColor(value)`: green → yellow → orange → red, magenta for non-finite.
- `src/features/lab/Lab.tsx` `LabViewport` — rebuilds `BufferGeometry` with per-face `color` attribute; `meshStandardMaterial vertexColors`.

### Reusable
- Area math (`triangleArea3d`/`triangleArea2d`) — duplicated in `obj.ts`, `seams.ts`, `unfold.ts`, `labStretch.ts`.
- `faceComponents` / `meshEdges` — grouping. `uvFaceArea` — UV area.
- Vertex-color heatmap pattern (`LabViewport`). Gradient (`heatmapColor`). Worker architecture.

### Not reusable as-is
- `calculateStretch` (legacy CV) — global-mean artifact. `labStretch` modes — area-only; no length/angle/directional/shear channels; no Mode A/B; no RCSS.

## 6. Existing fabric / pattern system

| Capability | Status | Evidence |
|---|---|---|
| Garment/fabric geometry | Implemented | `ProjectModel` + `SourceMesh` |
| Flat 2D pattern representation | Partially | UV layout (`uvMap.ts` SVG); `unfoldTargets` flat positions; no separate flat-pattern mesh |
| Pattern↔3D correspondence | Partially | UVs for Mode A; Mode B has no independent reference |
| Sewing/stitching info | Implemented | `cutGraph.edges`, `face.seamMask` |
| Fabric direction metadata | Implemented | `PatternPiece.direction` (2 UV points), `directionType` (`stretch`/`nap`) |
| Warp/weft info | Partially | `direction` axis = grain; no explicit warp/weft labels |
| Material properties | Partially | `FabricColor` + `FabricFurSettings` (simulation, not physical stretch) |
| Simulation data | Not implemented | No cloth simulation |
| Reference dimensions | Partially | `originalSize` (bounding box), `modelToPhysicalScale`; no per-piece reference dims |

## 7. Verified vs assumed

**Verified** (read from source): all of §1–§6 above.

**Assumed (not verified)**: physical meaning of `modelToPhysicalScale` beyond project-creation default; exact RCSS definition (term does not appear in codebase); whether `vt` can be absent in saved `.riverify` (import requires it).
