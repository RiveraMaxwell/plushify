---
name: cut-quality-heatmap
overview: Add a new "Cut quality" heatmap alongside the existing stretch heatmap in the Cutter tool. The new heatmap computes a composite per-face score (unfold distortion + piece shape/compactness + cut efficiency) that better indicates which cuts are good or bad, and updates live as the user makes draft changes. The two heatmaps are mutually exclusive (only one on at a time), and the new heatmap reuses the existing green→yellow→orange→red color gradient.
todos:
  - id: create-cut-quality-module
    content: Create `geometry/cutQuality.ts` with `calculateCutQuality()` and export `faceComponents` from `seams.ts`; write unit tests in `cutQuality.test.ts`
    status: completed
  - id: wire-controller
    content: Add `cutQualityDiagnostics` useMemo to `useCutToolController.ts` and expose in return object; wire through `CutTool.tsx` props
    status: completed
    dependencies:
      - create-cut-quality-module
  - id: integrate-ui
    content: Add `activeHeatmap` state, new ViewportTool button, and cut-quality legend to `App.tsx`; update `App.css` and `viewportTools.test.tsx`
    status: completed
    dependencies:
      - wire-controller
---

## Product Overview

A new "Cut quality" heatmap for the Cutter tool that scores each face based on a composite metric — unfold distortion, piece compactness, and seam efficiency — giving users a more accurate view of which cuts produce good or bad pattern pieces. The heatmap updates live as draft cuts are made (before apply), helping users iterate on cut decisions. The existing stretch heatmap remains untouched.

## Core Features

- New `calculateCutQuality()` geometry function computing per-face composite quality scores from draft model + draft cut-graph edges
- New "Cut quality heatmap" ViewportTool button in the Cutter viewport, mutually exclusive with the existing stretch heatmap
- Reuses the existing green→yellow→orange→red color gradient (`heatmapColor`)
- New quality legend showing composite score, piece count, and inspected piece details
- Live recomputation as the user edits the draft (same reactive pattern as existing `stretchDiagnostics`)

## Tech Stack

- Language: TypeScript (React + Three.js / react-three-fiber)
- Geometry engine: pure TypeScript functions (same pattern as `calculateStretch` in `obj.ts`)
- Testing: Vitest + Testing Library (same as existing `viewportTools.test.tsx` and `obj.test.ts`)

## Implementation Approach

### Strategy

The existing heatmap calls `calculateStretch()` on the draft model's **original imported UVs** — it does not reflect how the current cut graph would actually produce pieces. The new heatmap fixes this by:

1. Taking the draft model + draft cut-graph edges (available in `useCutToolController` as `draft.model` and `draft.edges`)
2. Running `faceComponents()` (currently private in `seams.ts`) to determine which faces would form each piece under the current cut graph
3. Computing three per-piece quality metrics:

- **Unfold distortion** (primary, highest weight): Average per-face stretch/compression within each piece, using `calculateStretch()` per-piece on the piece's faces and UVs
- **Piece compactness**: Bounding-box aspect ratio of each piece's 3D face set — well-proportioned (near-unity) pieces score better
- **Seam efficiency**: Ratio of seam-edge total length to piece surface area — shorter seams producing good pieces score better

4. Combining into a composite per-piece score (weighted sum), then mapping to per-face values for vertex coloring

### Key Technical Decisions

- **Export `faceComponents` from `seams.ts`**: Currently private; the new function needs it to determine piece groupings from draft edges. Minimal change — just add `export`.
- **Reuse `meshEdges` and `meshEdgeKey`**: Already exported. The new function calls `meshEdges(model)` then builds the seam set the same way `rebuildFromSeams` does (draft edges + boundary edges).
- **Reuse `calculateStretch`**: Call it per-piece (sub-array of faces) to get per-piece distortion rather than reimplementing Jacobian SVD.
- **Reuse `heatmapColor`**: No new color function — the same gradient is used, just with different input values.
- **Mutual exclusivity via single state**: Replace `showQuality: boolean` with `activeHeatmap: 'none' | 'stretch' | 'cutQuality'`. When `'stretch'` is selected, the old `heatmapMode` submenu appears; when `'cutQuality'` is selected, no submenu (single composite view). The old `showQuality`/`setShowQuality` is preserved as a derived value `showQuality = activeHeatmap === 'stretch'`.

### Performance

- `faceComponents` is O(F + E) flood-fill — same cost as the existing `rebuildFromSeams` call that happens on Apply.
- `calculateStretch` per-piece is O(F) total across all pieces — same complexity as the existing single call.
- Seam length computation is O(E) — iterate seam edges, sum vertex-pair distances.
- All wrapped in `useMemo` keyed on `[active, model, draft.edges]` — recomputed only when the draft changes, same pattern as existing `stretchDiagnostics`.
- Bottleneck: none beyond what already exists. The expensive operation (full `rebuildFromSeams`) is NOT called — we only compute the piece groupings and metrics, not the full UV rebuild/pack.

## Architecture Design

```mermaid
flowchart TD
    A[useCutToolController] -->|draft.model, draft.edges| B[calculateCutQuality]
    B --> C[faceComponents from seams.ts]
    B --> D[calculateStretch per-piece from obj.ts]
    B --> E[seam length + compactness]
    B --> F[CutQualityDiagnostics]
    A --> F
    A -->|stretchDiagnostics| G[existing stretch heatmap]
    F --> H[CutToolViewport]
    G --> H
    H --> I[Preview component]
    I --> J[Model: qualityValues vertex colors]
    I --> K[quality-legend panel]
    I --> L[ViewportTool buttons]
```

### Data Flow

`useCutToolController` computes both `stretchDiagnostics` (existing) and `cutQualityDiagnostics` (new) via `useMemo` from the draft state. Both are passed through `CutToolViewport` → `Preview`. In `Preview`, the `activeHeatmap` state determines which diagnostics source feeds `displayedQuality` (the `qualityValues` prop on `Model`).

## Directory Structure Summary

One new geometry module with tests, plus targeted modifications to the controller, viewport wiring, and Preview component.

```
app/src/
├── geometry/
│   ├── cutQuality.ts          # [NEW] calculateCutQuality() — composite cut-quality scoring
│   ├── cutQuality.test.ts     # [NEW] Unit tests for cut-quality computation
│   ├── seams.ts               # [MODIFY] Export faceComponents (add `export` keyword)
│   └── obj.ts                 # [UNCHANGED] Export calculateStretch, triangleArea3d, triangleArea2d
├── features/workbench/tools/
│   ├── useCutToolController.ts # [MODIFY] Add cutQualityDiagnostics useMemo + return it
│   └── CutTool.tsx             # [MODIFY] Add cutQualityDiagnostics to CutPreviewProps + CutToolViewport
├── features/preview/
│   └── viewportTools.test.tsx  # [MODIFY] Update ViewportTool count assertion from 6 to 7
├── App.tsx                    # [MODIFY] activeHeatmap state, new ViewportTool button, legend, wiring
└── App.css                    # [MODIFY] Add .quality-legend variant styles for cut-quality mode
```

### File Details

**`app/src/geometry/cutQuality.ts`** [NEW]

- Purpose: Compute composite per-face cut-quality scores from a draft model and draft cut-graph edges.
- Functionality: Exports `calculateCutQuality(model: ProjectModel, edges: string[]): CutQualityDiagnostics`. Steps: (1) build seam set via `meshEdges` + boundary edges, (2) call `faceComponents` to get piece groups, (3) for each piece compute distortion (via `calculateStretch` on sub-arrays), compactness (bounding-box aspect ratio), seam efficiency (seam length / area), (4) composite weighted score per piece, (5) map to per-face array, (6) compute aggregate score, worst piece, affected area.
- Implementation requirements: Must handle degenerate/empty pieces gracefully (return `Infinity` scores like `calculateStretch` does). Reuse `meshEdges`, `faceComponents`, `calculateStretch` from existing modules. Weight unfold distortion highest (e.g., 0.6), compactness 0.25, seam efficiency 0.15. Output type `CutQualityDiagnostics` with `{ score, perFace, pieceScores, pieceCount, worstPiece, affectedAreaRatio }`.

**`app/src/geometry/cutQuality.test.ts`** [NEW]

- Purpose: Unit tests for `calculateCutQuality`.
- Functionality: Test with simple models — no cuts (single piece), one cut splitting into two pieces, degenerate UVs. Assert per-face scores are finite, piece count matches, worst piece is identified correctly.
- Implementation requirements: Follow patterns from `obj.test.ts` and `seams.test.ts`. Use minimal hand-built `ProjectModel` fixtures.

**`app/src/geometry/seams.ts`** [MODIFY]

- Purpose: Export `faceComponents` so the new module can call it.
- Change: Add `export` keyword to `function faceComponents` (line 63). No other changes.
- Implementation requirements: Backward compatible — existing callers are unaffected.

**`app/src/features/workbench/tools/useCutToolController.ts`** [MODIFY]

- Purpose: Compute and expose cut-quality diagnostics reactively.
- Changes: (1) Import `calculateCutQuality` from `geometry/cutQuality`, (2) add `cutQualityDiagnostics = useMemo(() => active && model ? calculateCutQuality(model, draft?.edges ?? []) : undefined, [active, model, draft?.edges])`, (3) add `cutQualityDiagnostics` to the return object (line 135).
- Implementation requirements: `useMemo` deps must include `draft?.edges` so it recomputes when edges change. The `calculateStretch` import line 2 stays as-is.

**`app/src/features/workbench/tools/CutTool.tsx`** [MODIFY]

- Purpose: Wire `cutQualityDiagnostics` through to `Preview`.
- Changes: (1) Import `CutQualityDiagnostics` type, (2) add `cutQualityDiagnostics?: CutQualityDiagnostics` to `CutPreviewProps` (line 17), (3) add it to `CutToolViewport` props and pass through to `Preview`.
- Implementation requirements: Follow the exact same prop-passing pattern as `stretchDiagnostics`.

**`app/src/App.tsx`** [MODIFY]

- Purpose: Add new heatmap button, mutual-exclusivity state, and cut-quality legend.
- Changes:
- Line 50: Add `'cutQuality'` to a new `type ActiveHeatmap = 'none' | 'stretch' | 'cutQuality'` (keep existing `HeatmapMode` for the old heatmap's submenu)
- Lines 347-348: Replace `const [showQuality, setShowQuality] = useState(false)` with `const [activeHeatmap, setActiveHeatmap] = useState<ActiveHeatmap>('none')`; derive `const showQuality = activeHeatmap === 'stretch'` for backward compat with old heatmap logic
- Lines 423-427: Add `cutQualityValues` selection when `activeHeatmap === 'cutQuality'`; use `cutQualityDiagnostics?.perFace` as `displayedQuality`
- In the `viewport-tools` JSX: Add a new `ViewportTool` with icon "◑" and label `Cut quality heatmap ${activeHeatmap === 'cutQuality' ? 'on' : 'off'}`, `active={activeHeatmap === 'cutQuality'}`, `onClick` sets `activeHeatmap(activeHeatmap === 'cutQuality' ? 'none' : 'cutQuality')`. Update the old stretch heatmap button's `onClick` to set `activeHeatmap` instead of `setShowQuality`.
- Add `cutQualityDiagnostics` to `Preview` props (alongside `stretchDiagnostics`)
- Legend: When `activeHeatmap === 'cutQuality'` and `cutQualityDiagnostics`, show a variant of `quality-legend` with composite score, piece count, and worst-piece info.
- Implementation requirements: The old `showQuality` logic (lines 423-427) must remain functionally identical when `activeHeatmap === 'stretch'`. The `Model` component's `qualityValues` prop already accepts any `number[]` — no changes needed there, just feed it the right array.

**`app/src/App.css`** [MODIFY]

- Purpose: Add cut-quality legend variant styles.
- Changes: Add `.quality-legend.cut-quality` variant with piece-count display and composite score formatting. Minor — mostly reuses existing `.quality-legend` classes.
- Implementation requirements: Keep the existing `.quality-legend` styles untouched.

**`app/src/features/preview/viewportTools.test.tsx`** [MODIFY]

- Purpose: Update the ViewportTool count assertion.
- Changes: Line 69: Change `expect(strip.match(/<ViewportTool/g)).toHaveLength(labels.length)` — add `'Cut quality heatmap '` to the `labels` array (line 68), making the expected count 7.
- Implementation requirements: The test checks source text of `App.tsx`, so the new label string must appear in the strip.

## Agent Extensions

### SubAgent

- **code-explorer**
- Purpose: Verify all integration points and prop-passing chains are correct during implementation, especially the `CutPreviewProps` → `CutToolViewport` → `Preview` → `Model` wiring for the new `cutQualityDiagnostics` prop
- Expected outcome: Confirmed that all prop types match and the data flows correctly from `useCutToolController` through to vertex colors