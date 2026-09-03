# Bake "Show info" piece labels onto a UV-space texture

## Problem

The **Pieces / Pattern** 3D preview renders one floating **`<Html>` DOM badge per piece**
(`App.tsx` `Model`, line 180) whenever the "Show info" toggle is on. With many pieces:

- **Heavy:** N pieces → N tracked DOM overlays, each re-projected world→screen every frame.
- **Clutter:** yellow pills over every centroid overlap into an unreadable wall.

Two adjacent pain points confirmed in the workspace:

1. The `Model` subtree (and its canvas-bake `useEffect`s) fully unmounts/remounts on every
   tool switch, so reopening Pattern silently **rebakes the canvas from scratch**.
2. Labels are anchored to the per-face-incenter centroid, not a readable spot centered in the
   piece's UV projection.

Goal: show piece ids/names baked directly onto the mesh (one texture, no per-frame DOM),
computed once and cached across opens, sized at **40% of the piece's smaller UV side**, centered
on the piece's UV bounding box.

## Approach

Reuse the codebase's existing bake-to-cloth pipeline (`useDirectionTexture`, `useMarkingTexture`
in `App.tsx`): draw into an offscreen canvas in **UV space**, wrap as `CanvasTexture` (SRGB),
mount on a second mesh sharing the model geometry with a transparent basic material. This yields
zero added render cost per frame and removes the `<Html>` pills.

## Design change (2026-09-03, after Task 4): 20% size + automatic best placement

User feedback after the 40% bake landed:
- **Ratio:** `fontSize` is now **20%** of the piece's smaller UV side (was 40%), so the pill is small enough to sit wholly inside the piece.
- **Automatic placement:** instead of always centering on the bbox midpoint, the helper now **searches** for the best spot: try rotations {0°, 90°} over a grid of candidate centers (sampled across the piece bbox) *plus* the bbox center, keep every candidate whose (sub-sampled) pill rectangle lies **fully inside** the piece's triangle union, and pick the one closest to the bbox center. If nothing fits, fall back to the bbox center + clip (partial text).
- **Real text measurement:** the bake passes a `measureText` callback so the search uses actual canvas-measured text widths, not estimates (the pure helper falls back to a `0.6em/glyph` estimate for non-canvas callers).
- **Rotated drawing:** the bake translates to `(cx, cy)`, rotates by `label.rotation` (only 0° or 90°, text never upside-down), draws the pill at `(-pillW/2, -pillH/2)`, then fills the centered text.
- **Interface:** `PieceInfoLabel` gained `rotation` (+ keeps `pillW`/`pillH` so the bake uses the exact dims the search planned with).
- **Tests:** updated 0.4→0.2; added: tall-narrow → 90° rotation; L-shaped piece (bbox center in the empty notch) → label moves fully inside the footprint.

## Design change 2 (2026-09-03): print-parity anchor + arbitrary-angle rotation

Follow-up user request: allow 180°/arbitrary-angle rotations, and reuse the print
layout's `print-piece-label` positioning (largest inscribed circle) for the baked ID label.

- **Position:** `findPlacement` now anchors at `largestInscribedCircle` reused from
  `features/print/printLayout` (the exact code that positions print labels): the piece's
  outer boundary loop is extracted from the triangle union (`trianglesOutline`, boundary-edge
  chaining with a visited-vertex guard so degenerate graphs terminate), and the label prefers
  that anchor; the bbox grid search remains as fallback, ranked by distance to the anchor.
- **Rotation:** candidates are {0°, 90°, 180°, 270°} plus the piece's dominant-axis angle
  (PCA of the outline vertices, `dominantAngle`; axis-symmetric pieces stay at 0°). Ranking:
  distance to anchor → alignment with the dominant axis → smallest unsigned angle. A piece
  UV'd diagonally gets a diagonal label; the bake already renders any angle via `ctx.rotate`.
- **Root-cause fix in `clipperOffset.ts`:** clipper-lib's Chrome UA path truncates with a
  32-bit `~~` (`Cast_Int64`), overflowing at ~2³¹ with SCALE=1e6 coordinates and hanging
  `ClipperOffset` forever (this is why the print tests never ran under vitest/jsdom). The
  wrapper now forces the safe floor/ceil cast, unblocking `printLayout.test.ts` (13 tests)
  and every other clipper caller.
- **Tests:** 8 total — updated anchor expectations (LIC anchor ≠ bbox center), L-shape fixture
  made conforming, new: wide-flat stays horizontal; diagonal bar label follows its principal
  axis (~135°/315°) with all rotated corners inside the footprint.

## Mechanics

### 1. Pure geometry helper — `computePieceInfoLabels(model, pieces, mode)`

New pure function (kept beside `buildUvMapGeometry` in `geometry/` so it is unit-testable without
WebGL, mirroring the existing per-piece bbox logic in `uvMap.ts`). Returns, per **representative**
piece (mirrored copies share their template — same grouping as `uvMap.ts`):

- `text`: `#${displayId}` for `id` mode, else `piece.name`.
- `center` (UV, already flipped to canvas pixel space via `y → size − y`).
- `boxWidth`, `boxHeight`, `fontSize` derived from the piece's UV bounding box.
- `triangles` (piece's face UVs as canvas-pixel triangles) used only for the `clip()` so text never
  bleeds across a seam.

**Sizing rule (40% of smaller side):**
```
pieceMinX..pieceMaxX, pieceMinY..pieceMaxY  = piece UV bbox (flipped pixels)
boxWidth  = maxX − minX
boxHeight = maxY − minY
labelSize = 0.40 * min(boxWidth, boxHeight)          // e.g. 30×40 bbox → 12
fontSize  = labelSize;  pill height ≈ labelSize
```

**Legibility floor / skip rule:** if `labelSize` drops below a small constant (a piece so small
that 40% of its shorter side is ~3–4 px), the label is **omitted** so dense patterns stay light and
unreadable pills are never painted.

**Centering:** pill box spans are centered on `(centerX, centerY)` = bbox midpoint
`((minX+maxX)/2, (minY+maxY)/2)`, satisfying "auto reposition + resize to the UV middle."

### 2. Canvas bake + module cache — `usePieceInfoTexture(model, pieces, mode)`

Thin hook inside `App.tsx`, same shape as `useMarkingTexture`/`useDirectionTexture`:

```
if (!mode || !pieces || no labels) return undefined      // zero cost when toggle off

signature = mode + pieces.map(p => `${p.id}:${p.name}:${p.displayId}:${p.templateId}`).join('|')

if moduleCache.has(signature) → reuse cached CanvasTexture (no redraw on reopen)
else:
   canvas = 2048²
   for each label from computePieceInfoLabels:
       clip to piece triangles; draw pill; measure text; draw centered clipped text
   texture = new CanvasTexture(canvas); SRGBColorSpace
   moduleCache.set(signature, texture)

dispose texture only when evicted / replaced (NOT on every unmount), so reopening Pattern
does not rebake and does not leak textures.
```

- Module-level `Map<string, CanvasTexture>` survives across mounts → reopening the workspace is a
  cache hit (no silent re-render/flicker).
- When the effect is skipped (no mode) or the signature changes, the previous entry is disposed and
  replaced. A small cap (e.g. keep most recent N entries) bounds memory across different projects.

### 3. Render path in `Model`

Add a third baked mesh alongside `markingTexture`/`directionTexture`:
```
{pieceInfoTexture && <mesh geometry={geometry} renderOrder={1} raycast={() => null}>
  <meshBasicMaterial map={pieceInfoTexture} transparent alphaTest={.02} side={DoubleSide}
    toneMapped={false} fog={false} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
</mesh>}
```
Delete the `<Html>` `pieceLabels` loop (and its `useMemo`, line 157–163). `pieceInfoMode` still
drives `id | name`; pass it down to the new hook where the current `<Html>` block lives.

## Files touched

- `app/src/geometry/` — new pure `computePieceInfoLabels` helper (+ `uvMap.ts` style exports).
- `app/src/App.tsx` — `usePieceInfoTexture` hook, cache, third baked mesh, remove `<Html>` labels.
- `app/src/geometry/…infoLabels.test.ts` — unit tests (pure, no WebGL).
- Optionally: `app/src/features/preview/viewportTools.test.tsx` source-scan still passes since the
  "Show info" wiring/labels remain.

## Why this stays light

- **One** texture over the whole model vs N DOM overlays → no per-frame projection cost.
- Redraw only when signature changes (or first open); reopening hits the cache.
- Skip rule + 40%-of-smaller-side sizing keeps small/curved pieces from producing unreadable pills
  while leaving broad pieces fully labeled.
- Reuses only already-present primitives (`CanvasTexture`, per-piece UV bbox, `context.clip()`).

## Known tradeoffs

- Labels lie flat on the surface (no billboarding); readability on tightly curved regions is capped
  by UV resolution — mitigated by the skip rule.
- One-time bake latency (~tens of ms) on first signature; acceptable, and cached thereafter.
