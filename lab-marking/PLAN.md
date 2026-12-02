# lab-marking — Marking workspace lab

Status: planning · created 2026-11-19

## What this is

A standalone copy of the current Riverify **Marking** workspace, mounted at `/lab-marking` in
the app. Its only job is to grow the missing Plushify "Details" capabilities without touching
the shipped tool at `app/src/features/markings/`.

Access: `npm --prefix app run dev` → `http://localhost:5173/lab-marking` (or **Marking lab** on
the dashboard). The page reads `lab-marking/src` live via the `@lab-marking` alias; edits stay
in memory. Wiring lives in `app/src/features/labMarking/LabMarkingPage.tsx`. Both panes are live:
the 3D artwork preview (app's `Preview`, dynamically imported to avoid the App↔page cycle) and
the 2D piece map, so edits in the lab show immediately in both.

Origin (read-only until a decision is made to adopt):

| Copied file | Origin |
|---|---|
| `src/markings/MarkingsEditor.tsx` | `app/src/features/markings/MarkingsEditor.tsx` |
| `src/markings/MarkingsWorkspace.tsx` | `app/src/features/markings/MarkingsWorkspace.tsx` |
| `src/markings/markingActions.ts` | `app/src/features/markings/markingActions.ts` |
| `src/markings/MarkingsWorkspace.test.tsx` | `app/src/features/markings/MarkingsWorkspace.test.tsx` |
| `src/markings/markingActions.test.ts` | `app/src/features/markings/markingActions.test.ts` |
| `src/geometry/uvMap.ts` | `app/src/geometry/uvMap.ts` |
| `src/pattern/MapViewport.tsx` | `app/src/features/pattern/MapViewport.tsx` |
| `src/types/project.ts` | `app/src/types/project.ts` |

Not copied: the editor CSS lives inline in `app/src/App.css` (rules for `.markings-editor`,
`.asset-library`, `.map-marking`, `.map-viewport`, `.map-stage`, `.pattern-face`,
`.marking-seam`, `.marking-bounds`, `.marking-handle`, `.marking-upload`, `.marking-inspector`).
Grab those when the lab gets a runnable UI; the test harness needs no CSS.

## Specs and evidence (read these first)

- `d:\source_code\plushify\plushify-reference\editor\markings.md` — live DOM/behaviour capture.
- `d:\source_code\plushify\plushify-reference\guide-text.txt:531-688` — official guide, Details chapter.
- `d:\source_code\plushify\plushify-reference\implementing_plan.md` — prior gap analysis. Some of it
  is stale (it says fur simulation is absent; `app/src/features/preview/fur*` exists now).
- `d:\source_code\plushify\plushify.net-old_archived\js\_beautified_main.js` — archived implementation.
  `Ai(e,t)` emits `<image href="${e.drawnTexture}">` into the printed SVG. That proves the
  bake-to-print path is real; copy the idea, not the minified code.

## Baseline: what the copied code already does

- PNG upload → asset library (`createMarkingAsset`, PNG-only, <1 MB in reference, uncapped here).
- Insert on a piece → `DecorationElement {assetId, pieceId, position, scale, rotation, mirrored}`.
- `MarkingsWorkspace` = 2D UV map. Drag to move, corner handle to scale/rotate, double-click
  mirrors, Delete removes. Dedicated seam paths via `buildUvMapGeometry`.
- Symmetry across twins: only manual, one element per piece. `representativePieceId` exists but
  is not used to propagate edits.
- 3D preview: `App.tsx:634 useMarkingTexture` bakes assets into a 2048² UV `CanvasTexture`.
  `zIndex` is declared on `DecorationElement` but never written or read.

## Gap list (target state)

| # | Reference capability | Current state | Lab plan |
|---|---|---|---|
| G1 | Freehand strokes on the model | absent | Stage 2 |
| G2 | Pen size / colour / eyedropper | absent | Stage 2 (eyedropper deferred) |
| G3 | Eraser, Clear Drawings + confirm modal | absent | Stage 2 (delete whole stroke, no pixel erase) |
| G4 | Exclude from Printed Pattern / 3D, per detail | absent | Stage 1 flags, Stage 4 bake use |
| G5 | Automatic mirrored copies across twins | manual | Stage 1 `representativePieceId` propagation |
| G6 | Edit brings detail to front | `zIndex` unused | Stage 1 write `zIndex = max+1`, bake sorts |
| G7 | Drawings/images embedded in SVG | `printLayout` ignores decoration | Stage 4 |
| G8 | Cut Into Fur | absent | deferred — shader masking, needs fur integration |
| G9 | Hold Ctrl / Shift / Ctrl+wheel shortcuts | absent | deferred — keyboard layer belongs to app shell |
| G10 | Piece names shown on image placement | absent | deferred — cosmetic |



## Proposed local schema (lab-only until adopted)

Additive; no migration, no change to existing files until adoption.

```ts
interface DecorationElement {
  // ...existing fields unchanged
  showInPattern?: boolean   // default true; false = "Exclude From Printed Pattern"
  showIn3D?: boolean        // default true; false = "Exclude From 3D Rendering"
  zIndex?: number           // edit order; highest wins on overlap
}

interface DecorationStroke {
  id: string
  pieceId: number
  points: Vec2[]            // piece-local UV, not 3D
  color: string             // #rrggbb
  size: number              // reference 0-100 slider; store raw, clip at draw time
  showInPattern?: boolean
  showIn3D?: boolean
}

interface DecorationLayer {
  assets: DecorationAsset[]
  elements: DecorationElement[]
  strokes?: DecorationStroke[]   // optional so old documents stay valid
}
```

Model-space surface projection (`positionFromUv`) stays where it is. Strokes are UV-space, which
matches how the reference stores them and how both the 3D texture and the print SVG are baked.

## Stages

### Stage 0 — baseline copy (done)

- [x] Copy the eight files above.
- [ ] Optional: scaffold `package.json` / `vitest.config.ts` / `tsconfig.json` so the two copied
      tests run here. Do not install new deps — reuse `app/node_modules` via junction if needed.

### Stage 1 — schema + pure logic

- [x] Add the additive types above in `src/types/project.ts` (lab copy only).
- [x] Extend `src/markings/markingActions.ts`:
      `createStroke`, `updateStroke`, `removeStroke`, `clearStrokes`,
      `withSymmetry(before, after, pieces, changedId)` and `bringToFront(elements, id)`.
- [x] Tests: extend `markingActions.test.ts` for symmetry propagation, z-order, stroke CRUD.
      Pure functions, no DOM. This is the runnable check for the stage.
- [x] Gate: both test files pass (6 tests), `npm run typecheck` clean.

### Stage 2 — 2D workspace interaction

- [x] `MarkingsWorkspace.tsx`: draw-mode toggle, pen size + colour inputs in the inspector or
      toolbar; pointer sequence on `.pattern-face` records a `DecorationStroke` in UV space.
- [ ] `Ctrl` temporarily enables draw, `Shift` switches to erase, `Ctrl+wheel` changes size —
      deferred to G9 (keyboard layer belongs to the app shell).
- [x] Render strokes as `<path>` with `stroke-linecap="round"` / `stroke-linejoin="round"`.
- [x] Select/delete a whole stroke. "Clear Drawings" button gated on `strokes.length > 0`, with
      a confirm step. Does not touch assets/elements (matches reference).
- [x] Test: pointer-down/move/up produces one stroke with >=2 points; clear empties only strokes.
      Gate: lab 7/7 tests pass, app typecheck clean.

### Stage 3 — visibility, symmetry, z-order

- [x] `MarkingsEditor.tsx`: per-element toggles for Exclude from Pattern / 3D, bring-to-front on
      select, mirrored-copy indicator.
- [x] On insert or transform edit, propagate to all members of the template family via
      `representativePieceId`. Preserve per-copy offsets: copy position delta, not absolute UV.
- [x] Test: edit template element → twin element moved by same delta, flags identical.
      Gate: lab tests pass, app typecheck clean.

### Stage 4 — bake parity (3D + print)

- [x] Extract `useMarkingTexture`'s canvas loop into a pure `bakeDecorationCanvas(assets, elements,
      strokes, size)` helper inside the lab. Draw strokes before images; sort by `zIndex`.
- [x] Honour `showIn3D` in the 3D bake; honour `showInPattern` in a second bake used for print.
- [x] Print: per-piece texture, clipped to the piece contour (reuse `isUsableContour` / clipper if
      available; otherwise clip via canvas path from `buildUvMapGeometry` paths). Emit an `<image>`
      per piece, same shape as archived `drawnTexture`. Lab preview only; shipped PrintStudio untouched.
- [x] Tests: bake helper called with `showInPattern:false` omits that element; stroke colour and
      point count reach the canvas calls. Mock canvas context — no real browser needed.
      Gate: lab 10/10 tests pass, app typecheck clean.

### Stage 5 — adoption gate

- [ ] Diff lab vs `app/src/features/markings/`.
- [ ] Decide: adopt as a replacement, or port selected pieces back.
- [ ] If adopted: update `ADR-005-decoration.md`, `docs/FORMAT.md` (schema still 3, optional fields),
      `docs/tool-wiki-coverage.md` (Marking row), and add archive notes beside
      `plushify-reference/editor/markings.md`.

## Explicitly out of scope in this lab

- Fur shader work, "Cut Into Fur", EyeDropper API, 3D-surface raycast drawing, Ctrl/Shift shortcuts,
  modal parity, free-plan limits, accounts/cloud. These are either SaaS-only or need changes
  outside the Marking workspace.

## Verification commands

```sh
npm --prefix lab-marking test
npm --prefix lab-marking run typecheck
```

Baseline: both pass (3 tests). Verify the copy is byte-identical to origin with:

```sh
fc /b app\src\features\markings\markingActions.ts lab-marking\src\markings\markingActions.ts
```


