# Baked "Show info" Piece Labels Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the per-piece floating `<Html>` badges in the 3D Pieces preview with a single baked UV-space `CanvasTexture` of piece ids/names, cached across workspace opens, sized at 40% of each piece's smaller UV side and centered on its UV bounding box.

**Architecture:** Reuse the existing bake-to-cloth pipeline already in `App.tsx` (`useMarkingTexture`, `useDirectionTexture`): draw labels into an offscreen canvas in UV space, wrap as a `CanvasTexture`, and mount it on a second mesh sharing the model geometry with a transparent basic material. A pure geometry helper computes per-piece label placement (testable without WebGL); a module-level texture cache makes reopening the workspace a cache hit.

**Tech Stack:** TypeScript, React, three.js / react-three-fiber, Vitest.

**Spec:** `docs/superpowers/plans/2026-09-03-baked-piece-info-labels.md` (design doc above the `## Approach` section).

## Global Constraints

- Only "Show info" label rendering changes; the `id | name` semantics and its existing gating (`showPieceInfoControl && showPieceInfo ? pieceInfoMode : undefined`) are preserved.
- Bake operates in UV space exactly like `useDirectionTexture`: per piece, gather `piece.faceIds → model.faces[faceId].uvs`, map `(u,v) → (u*size, (1-v)*size)` (canvas y grows downward).
- Label font size for a piece = `0.4 * min(bboxW, bboxH)` in canvas pixels; label centered on the piece UV bounding-box midpoint `((minX+maxX)/2, (minY+maxY)/2)`.
- A piece is omitted when its fitted font size is below `PIECE_LABEL_MIN_FONT = 5` px.
- Text is drawn inside a `context.clip()` of the piece's face triangles so it never bleeds across a seam.
- Reopening the workspace must NOT rebake: a module-level `Map<signature, CanvasTexture>` cache is reused; old textures are disposed on eviction, not on every unmount.
- No `<Html>` piece labels remain in the Pieces path once complete.

---
### Task 1: Pure label-placement helper

**Files:**
- Create: `app/src/geometry/pieceInfoLabels.ts`
- Test: `app/src/geometry/pieceInfoLabels.test.ts`

**Interfaces:**
- Produces:
```ts
export interface PieceInfoLabel {
  pieceId: number
  text: string
  cx: number   // canvas-pixel x of the UV bbox midpoint (v already flipped)
  cy: number
  fontSize: number
  triangles: [number, number][][]  // per face, canvas-pixel triangle for clip()
}
export type PieceInfoMode = 'id' | 'name'
export function computePieceInfoLabels(
  model: ProjectModel, pattern: PatternPiece[], mode: PieceInfoMode, size: number
): PieceInfoLabel[]
```

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { computePieceInfoLabels } from './pieceInfoLabels'
import type { PatternPiece, ProjectModel, Vec2 } from '../types/project'

function model(uvs: Vec2[]): ProjectModel {
  const triangles: number[][] = []
  for (let f = 0; f < uvs.length / 3; f++) triangles.push([f * 3, f * 3 + 1, f * 3 + 2])
  const vertices: Vec2[] = uvs.map(([u, v]) => [u * 2, v * 2] as Vec2)
  return {
    vertices: vertices as ProjectModel['vertices'],
    uvs,
    faces: triangles.map((t) => ({ vertices: t as [number, number, number], uvs: t as [number, number, number], pieceId: 0, seamMask: 0 })),
    originalSize: [1, 1, 1],
  }
}

describe('computePieceInfoLabels', () => {
  it('sizes a label at 40% of the piece smaller UV side and centers it on the bbox', () => {
    // A single square piece spanning UV x:[0,0.6], y:[0,0.8] on a 2048 canvas.
    const uvs: Vec2[] = [[0, 0], [0.6, 0], [0, 0.8], [0.6, 0], [0, 0.8], [0.6, 0.8]]
    const pattern: PatternPiece[] = [{ id: 0, displayId: 3, name: 'Ear', faceIds: [0, 1], colorId: 'fabric-1', rotation: 0 }]
    const size = 2048
    const [label] = computePieceInfoLabels(model(uvs), pattern, 'id', size)
    expect(label.text).toBe('#3')
    expect(label.cx).toBeCloseTo(0.3 * size, 0)
    expect(label.cy).toBeCloseTo((1 - 0.4) * size, 0)
    expect(label.fontSize).toBeCloseTo(0.4 * 0.6 * size, 0)
  })

  it('omits pieces whose 40% font size is below the legibility floor', () => {
    const uvs: Vec2[] = [[0, 0], [0.001, 0], [0, 0.001], [0.001, 0], [0, 0.001], [0.001, 0.001]]
    const pattern: PatternPiece[] = [{ id: 0, displayId: 1, name: 'Tiny', faceIds: [0, 1], colorId: 'fabric-1', rotation: 0 }]
    expect(computePieceInfoLabels(model(uvs), pattern, 'name', 2048)).toEqual([])
  })

  it('produces one label per physical piece', () => {
    const uvs: Vec2[] = [[0, 0], [0.5, 0], [0, 0.5], [0.6, 0], [1, 0], [0.6, 0.5]]
    const pattern: PatternPiece[] = [
      { id: 0, displayId: 1, name: 'Ear', faceIds: [0], colorId: 'fabric-1', rotation: 0 },
      { id: 1, displayId: 2, name: 'Ear2', faceIds: [1], colorId: 'fabric-1', rotation: 0 },
    ]
    expect(computePieceInfoLabels(model(uvs), pattern, 'name', 2048)).toHaveLength(2)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/geometry/pieceInfoLabels.test.ts`
Expected: FAIL with "Failed to resolve import './pieceInfoLabels'".

- [ ] **Step 3: Write minimal implementation**

```ts
import { type PatternPiece, type ProjectModel, type Vec2 } from '../types/project'

export type PieceInfoMode = 'id' | 'name'

export interface PieceInfoLabel {
  pieceId: number
  text: string
  cx: number
  cy: number
  fontSize: number
  triangles: [number, number][][]
}

/** A font this small is unreadable; the piece is skipped instead of painting a smear. */
export const PIECE_LABEL_MIN_FONT = 5

const flip = (uv: Vec2, size: number): [number, number] => [uv[0] * size, (1 - uv[1]) * size]

export function computePieceInfoLabels(
  model: ProjectModel, pattern: PatternPiece[], mode: PieceInfoMode, size: number,
): PieceInfoLabel[] {
  const labels: PieceInfoLabel[] = []
  pattern.forEach((piece) => {
    const triangles: [number, number][][] = []
    let minX = Number.POSITIVE_INFINITY, maxX = Number.NEGATIVE_INFINITY
    let minY = Number.POSITIVE_INFINITY, maxY = Number.NEGATIVE_INFINITY
    piece.faceIds.forEach((faceId) => {
      const face = model.faces[faceId]
      const pts = face?.uvs.map((uvId) => flip(model.uvs[uvId], size))
      if (!pts || pts.some((p) => !p.every(Number.isFinite))) return
      triangles.push(pts)
      pts.forEach(([x, y]) => {
        minX = Math.min(minX, x); maxX = Math.max(maxX, x)
        minY = Math.min(minY, y); maxY = Math.max(maxY, y)
      })
    })
    if (!triangles.length || !Number.isFinite(minX)) return
    const fontSize = 0.4 * Math.min(maxX - minX, maxY - minY)
    if (fontSize < PIECE_LABEL_MIN_FONT) return
    labels.push({
      pieceId: piece.id,
      text: mode === 'id' ? `#${piece.displayId}` : piece.name,
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
      fontSize,
      triangles,
    })
  })
  return labels
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/geometry/pieceInfoLabels.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add app/src/geometry/pieceInfoLabels.ts app/src/geometry/pieceInfoLabels.test.ts
git commit -m "feat: pure helper for baking piece info labels"
```

### Task 2: Canvas bake hook with module cache

**Files:**
- Modify: `app/src/App.tsx` (import block near line 20; add `usePieceInfoTexture` near `useMarkingTexture`/`useDirectionTexture`, ~line 494–581)

**Interfaces:**
- Consumes: `computePieceInfoLabels`, `PieceInfoMode` (Task 1).
- Produces:
```ts
function usePieceInfoTexture(model: ProjectModel, pattern: PatternPiece[] | undefined, mode: PieceInfoMode | undefined): CanvasTexture | undefined
```

- [ ] **Step 1: Add the import**

In `app/src/App.tsx`, add to the existing geometry imports (after line 22 `unfoldTargets` import):
```ts
import { computePieceInfoLabels, type PieceInfoMode } from './geometry/pieceInfoLabels'
```
Remove the local `type PieceInfoMode = 'id' | 'name'` at line 50 and keep usages (they resolve to the import).

- [ ] **Step 2: Write the hook + cache** (insert after `useDirectionTexture` ends, line ~581)

```ts
const infoTextureCache = new Map<string, CanvasTexture>()
const INFO_TEXTURE_CACHE_MAX = 8

function usePieceInfoTexture(model: ProjectModel, pattern: PatternPiece[] | undefined, mode: PieceInfoMode | undefined) {
  const [texture, setTexture] = useState<CanvasTexture | undefined>()
  const signature = mode && pattern
    ? `${mode}|${pattern.map((piece) => `${piece.id}:${piece.name}:${piece.displayId}`).join('|')}`
    : ''
  useEffect(() => {
    if (!signature) { setTexture(undefined); return }
    const cached = infoTextureCache.get(signature)
    if (cached) { setTexture(cached); return }
    const size = 2048
    const canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size
    const context = canvas.getContext('2d'); if (!context) return
    const labels = computePieceInfoLabels(model, pattern!, mode, size)
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    labels.forEach((label) => {
      const { cx, cy, fontSize, triangles } = label
      context.font = `800 ${fontSize}px 'DM Mono', monospace`
      const textWidth = context.measureText(label.text).width
      const pillW = Math.min(textWidth + fontSize, fontSize * 8)
      const pillH = fontSize * 1.35
      const pillX = cx - pillW / 2, pillY = cy - pillH / 2
      context.save()
      context.beginPath()
      triangles.forEach((pts) => { context.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach(([x, y]) => context.lineTo(x, y)); context.closePath() })
      context.clip()
      context.beginPath()
      context.roundRect(pillX, pillY, pillW, pillH, fontSize * .5)
      context.fillStyle = 'rgba(16,21,19,.92)'
      context.fill()
      context.fillStyle = '#fff0ad'
      context.fillText(label.text, cx, cy + 1)
      context.restore()
    })
    const next = new CanvasTexture(canvas)
    next.colorSpace = SRGBColorSpace
    infoTextureCache.set(signature, next)
    while (infoTextureCache.size > INFO_TEXTURE_CACHE_MAX) {
      const oldest = infoTextureCache.keys().next().value as string
      const evicted = infoTextureCache.get(oldest)
      infoTextureCache.delete(oldest)
      evicted?.dispose()
    }
    setTexture(next)
  }, [model, pattern, mode, signature])
  return texture
}
```

Note: `roundRect` needs a recent TS DOM lib. If `tsc` rejects it, fall back to `context.fillRect(pillX, pillY, pillW, pillH)`.

- [ ] **Step 3: Type-check**

Run: `npx tsc --noEmit` (in `app/`)
Expected: PASS. If `roundRect` is missing from the lib types, replace it with `fillRect`.

- [ ] **Step 4: Run the source-scan suite**

Run: `npx vitest run src/features/preview/viewportTools.test.tsx`
Expected: PASS (still finds "Show info" wiring).

- [ ] **Step 5: Commit**

```bash
git add app/src/App.tsx
git commit -m "feat: baked piece-info canvas texture with module cache"
```
### Task 3: Mount the texture mesh and remove the `<Html>` labels

**Files:**
- Modify: `app/src/App.tsx` in the `Model` function body (label memo ~lines 157–163, mesh render ~lines 178–180)

**Interfaces:**
- Consumes: `usePieceInfoTexture` (Task 2).
- Result: `Model` no longer renders `<Html>` `pieceLabels`; it mounts the baked-texture mesh.

- [ ] **Step 1: Replace the label `useMemo` with the hook**

In `Model`, delete the `pieceLabels` `useMemo` (lines 157–163) and add:
```ts
const pieceInfoTexture = usePieceInfoTexture(model, pattern, pieceInfoMode)
```
`pieceInfoMode` is already a prop; when the toggle is off it is `undefined`, so the hook returns `undefined` and no texture is baked.

- [ ] **Step 2: Mount the baked mesh and remove the `<Html>` render**

After the existing `directionTexture` mesh (line 178), add:
```tsx
{pieceInfoTexture && <mesh geometry={geometry} renderOrder={1} raycast={() => null}>
  <meshBasicMaterial map={pieceInfoTexture} transparent alphaTest={.02} side={DoubleSide} toneMapped={false} fog={false} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
</mesh>}
```
Then **delete** line 180 (the `<Html>` map):
```tsx
{pieceLabels.map((label) => <Html key={label.id} position={label.center} center><span className={`piece-info-label ${pieceInfoMode}`}>{label.text}</span></Html>)}
```
Do NOT remove the `Html` import — it is still used by the dimension label near line 473.

- [ ] **Step 3: Type-check**

Run: `npx tsc --noEmit` (in `app/`)
Expected: PASS (no unused `pieceLabels` references remain).

- [ ] **Step 4: Run source-scan suite**

Run: `npx vitest run src/features/preview/viewportTools.test.tsx src/features/workbench/tools/PiecesTool.test.tsx`
Expected: PASS. If any test asserts `.piece-info-label` or `pieceLabels` presence, update it to the baked-texture reality (none currently do).

- [ ] **Step 5: Commit**

```bash
git add app/src/App.tsx
git commit -m "feat: render piece info from baked texture, remove Html pills"
```
### Task 4: Geometry regression + full check

**Files:**
- Modify: `app/src/geometry/pieceInfoLabels.test.ts` (add a case)
- No source changes expected unless a test fails.

- [ ] **Step 1: Add a regression case for the smaller-side rule**

In `pieceInfoLabels.test.ts`, inside the existing `describe`, add:
```ts
it('uses the SMALLER side, not width, for the 40% sizing', () => {
  // Wide-short piece: 0.9 wide x 0.1 tall -> smaller side = 0.1 * size.
  const uvs: Vec2[] = [[0, 0], [0.9, 0], [0, 0.1], [0.9, 0], [0, 0.1], [0.9, 0.1]]
  const pattern: PatternPiece[] = [{ id: 0, displayId: 1, name: 'Wide', faceIds: [0, 1], colorId: 'fabric-1', rotation: 0 }]
  const [label] = computePieceInfoLabels(model(uvs), pattern, 'name', 2048)
  expect(label.fontSize).toBeCloseTo(0.4 * 0.1 * 2048, 0)
})
```

- [ ] **Step 2: Run the helper test**

Run: `npx vitest run src/geometry/pieceInfoLabels.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 3: Run the geometry + preview + pattern subset**

Run: `npx vitest run src/geometry src/features/preview src/features/pattern`
Expected: PASS.

- [ ] **Step 4: Type-check and production build**

Run: `npx tsc --noEmit` then `npm run build` (in `app/`)
Expected: both PASS.

- [ ] **Step 5: Commit**

```bash
git add app/src/geometry/pieceInfoLabels.test.ts
git commit -m "test: confirm 40%-of-smaller-side sizing and full check"
```
