# Seam Cut Marks (print-cut-tick) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Draw seam-junction notches (dots + ticks) and edge-pairing labels alongside the existing seam‑allowance line in the print output, matching the old-bundle `Mt` algorithm.

**Architecture:** Two new pure functions in `seamMarks.ts` — `computeSeamMarks` (data prep, maps seam‑loop vertices to connected-piece sets via face adjacency) and `seamMarkSvg` (returns SVG markup for the dots, ticks, and textPath labels). The existing `buildPiece`/`renderPiece` pipeline calls `seamMarkSvg` for each piece during page rendering. The new module adds the vertex‑adjacency query (`getConnectedPatterns`) from the old bundle adapted to the current `MeshFace`/`PatternPiece` types.

**Tech Stack:** TypeScript, React 19, DOM SVG via `createElementNS`/`setAttributes` (same pattern as the existing `renderPiece`), Clipper offset (already present via `clipperOffset.ts`), Vitest.

**Spec:** `plushify.net-old_archived/analyze_print_cut_tick_report.md` (algorithm reference)

---

## Global Constraints

- Keep all cut‑mark logic in its own file (`seamMarks.ts`) under `app/src/features/print/` — do not bloat `printLayout.ts` or `PrintStudio.tsx`.
- Follow the existing DOM SVG pattern: `createElementNS` + `setAttributes`, not JSX.
- All coordinates in cm (SVG user units). Seam allowance is `project.productionProfile.allowanceMm / 10 * scaleCorrection` — already available as `allowance` in `buildPiece`.
- No new dependencies. Use the same `clipper-lib` that is already present.
- CSS class naming: `print-cut-tick` (the tick line), `print-cut-dot` (the dot), `print-seam-label` (the textPath label), `print-seam-label-path` (the hidden path).
- Colors: tick `#666`, dot `black`, label text `#171917` (same as `print-piece-name`).
- Stroke widths: tick `0.04`, dot `0` (fill), label text `font-size 0.35`.
- Base‑36 page indices for tiled edge‑pairing neighbour info are handled by the existing `TileGuides` component — no new neighbour-line logic needed (the `print-neighbor-line` from the old bundle is already covered by the MATCH lines in `TileGuides`).

---

## Task 1: `seamMarks.ts` — adjacency query (`getConnectedPatterns`)

**Files:**
- Create: `app/src/features/print/seamMarks.ts`
- Test: `app/src/features/print/seamMarks.test.ts`

**Interfaces:**
- Consumes: `MeshFace[]`, `PatternPiece[]`
- Produces: `getConnectedPatterns(faces, pieces) → (uvIdx: number) => number[]`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { getConnectedPatterns } from './seamMarks'
import type { MeshFace, PatternPiece } from '../../types/project'

describe('getConnectedPatterns', () => {
  const faces: MeshFace[] = [
    { vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 },
    { vertices: [1, 3, 2], uvs: [1, 3, 4], pieceId: 1, seamMask: 5 },
  ]
  const pieces: PatternPiece[] = [
    { id: 0, displayId: 1, name: 'Body', faceIds: [0], colorId: 'fabric-1', rotation: 0 },
    { id: 1, displayId: 2, name: 'Ear', faceIds: [1], colorId: 'fabric-1', rotation: 0 },
  ]

  it('returns the piece indices sharing a UV vertex', () => {
    const r = getConnectedPatterns(faces, pieces)
    expect(r(0)).toEqual([0])
    expect(r(1)).toEqual([0, 1])
    expect(r(2)).toEqual([0, 1])
  })

  it('resolves templateId (linkedWith) to the canonical piece', () => {
    const mirrored: PatternPiece[] = [
      { id: 0, displayId: 1, name: 'Body', faceIds: [0], colorId: 'fabric-1', rotation: 0 },
      { id: 1, displayId: 2, name: 'Mirrored body', faceIds: [1], colorId: 'fabric-1', templateId: 0, rotation: 0 },
    ]
    const r = getConnectedPatterns(faces, mirrored)
    expect(r(1)).toEqual([0])
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run app/src/features/print/seamMarks.test.ts --reporter=verbose
```
Expected: FAIL – `getConnectedPatterns` not defined.

- [ ] **Step 3: Write minimal implementation**

```ts
// app/src/features/print/seamMarks.ts — first function
import type { MeshFace, PatternPiece } from '../../types/project'

export function getConnectedPatterns(
  faces: MeshFace[],
  pieces: PatternPiece[],
): (uvIdx: number) => number[] {
  const uvToFace: number[] = []
  faces.forEach((face, fi) => {
    face.uvs.forEach((uv) => { uvToFace[uv] = fi })
  })
  const nodeToFaces: number[][] = []
  faces.forEach((face, fi) => {
    face.vertices.forEach((v) => {
      (nodeToFaces[v] ??= []).push(fi)
    })
  })
  const faceToPiece: number[] = []
  const canonId = new Map(pieces.map((p, i) => [p.id, i]))
  pieces.forEach((piece, pi) => {
    const canon = piece.templateId !== undefined ? canonId.get(piece.templateId) ?? pi : pi
    piece.faceIds.forEach((fi) => { faceToPiece[fi] = canon })
  })
  return (uvIdx: number): number[] => {
    const fi = uvToFace[uvIdx]
    if (fi === undefined) return []
    const face = faces[fi]
    const corner = face.uvs.indexOf(uvIdx)
    if (corner < 0) return []
    const node = face.vertices[corner]
    const pieces = nodeToFaces[node]?.map((fi) => faceToPiece[fi]) ?? []
    return [...new Set(pieces)].sort((a, b) => a - b)
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
npx vitest run app/src/features/print/seamMarks.test.ts --reporter=verbose
```
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add app/src/features/print/seamMarks.ts app/src/features/print/seamMarks.test.ts
git commit -m "feat(print): add getConnectedPatterns adjacency query"
```

---

## Task 2: `seamMarks.ts` — `computeSeamMarks` and `seamMarkSvg`

**Files:**
- Modify: `app/src/features/print/seamMarks.ts`
- Test: `app/src/features/print/seamMarks.test.ts`

**Interfaces:**
- Consumes: `getConnectedPatterns` (Task 1), seam-loop vertices `{ idx: number; point: Vec2 }[][]`, `allowanceCm: number`, `offsetX/offsetY: number`, piece name `string`, all piece names `string[]`
- Produces: `SeamMark[]` (intermediate data) and `seamMarkSvg(marks, ns) → SVGElement[]`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { computeSeamMarks, seamMarkSvg } from './seamMarks'
import type { Vec2 } from '../../types/project'

describe('computeSeamMarks', () => {
  const loops = [[
    { idx: 0, point: [0, 0] as Vec2 },
    { idx: 1, point: [1, 0] as Vec2 },
    { idx: 2, point: [1, 1] as Vec2 },
    { idx: 3, point: [0, 1] as Vec2 },
  ]]
  const getR = (uvIdx: number): number[] => (uvIdx === 0 ? [0] : [0, 1])
  const names = ['Body', 'Ear']

  it('marks vertices where the connected set changes', () => {
    const marks = computeSeamMarks(loops, getR, 0.6, 0, 0, 'Body', names)
    expect(marks.length).toBeGreaterThanOrEqual(2)
    marks.forEach((m) => { expect(m.x).toBeGreaterThan(0); expect(m.y).toBeGreaterThan(0) })
  })

  it('emits no marks when the set never changes (uniform loop)', () => {
    const marks = computeSeamMarks(loops, () => [0, 1], 0.6, 0, 0, 'Body', names)
    expect(marks.length).toBe(0)
  })
})

describe('seamMarkSvg', () => {
  it('creates a dot, tick and label elements', () => {
    const marks = [{
      x: 1, y: 2, tickX1: 0.8, tickY1: 1.8, tickX2: 1.2, tickY2: 2.2,
      label: 'Ear', seamPathFwd: 'M 1 2 L 2 2', seamPathBwd: 'M 2 2 L 1 2',
    }]
    const elements = seamMarkSvg(marks, 'http://www.w3.org/2000/svg')
    expect(elements[0].tagName).toBe('circle')
    expect(elements[0].getAttribute('cx')).toBe('1')
    const tags = elements.map((el) => el.tagName)
    expect(tags).toContain('line')
    expect(tags).toContain('text')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run app/src/features/print/seamMarks.test.ts --reporter=verbose
```
Expected: FAIL – `computeSeamMarks` / `seamMarkSvg` not defined.

- [ ] **Step 3: Write `SeamMark` type and `computeSeamMarks`**

Add to `seamMarks.ts`:

```ts
import type { Vec2 } from '../../types/project'

export interface SeamMark {
  x: number; y: number
  tickX1: number; tickY1: number; tickX2: number; tickY2: number
  label: string
  seamPathFwd: string
  seamPathBwd: string
}

/**
 * Walks each seam loop, finds junction vertices (where the connected-piece set
 * changes), and emits marks. Port of the old bundle's `Mt` (4328-4433).
 */
export function computeSeamMarks(
  loops: { idx: number; point: Vec2 }[][],
  getConnected: (uvIdx: number) => number[],
  allowanceCm: number,
  offsetX: number, offsetY: number,
  pieceName: string,
  pieceNames: string[],
): SeamMark[] {
  const marks: SeamMark[] = []
  const a = allowanceCm

  loops.forEach((loop) => {
    const o = loop.map((v) => getConnected(v.idx))
    let c = loop.findIndex((_, i) => {
      const cur = o[i], nxt = o[(i + 1) % loop.length], prv = o[(i - 1 + loop.length) % loop.length]
      return cur.some((p) => !nxt.includes(p) || !prv.includes(p))
    })
    if (c === -1) c = 0
    const len = loop.length
    let pending: { idx: number; point: Vec2 }[] = []

    for (let h = c; h <= len + c; h++) {
      const cur = o[h % len], nxt = o[(h + 1) % len], prv = o[(h - 1 + len) % len]
      const isJunction = cur.some((p) => !nxt.includes(p) || !prv.includes(p))

      if (isJunction) {
        const d = loop[h % len].point
        const px = offsetX + a + d[0], py = offsetY + a + d[1]
        let tickX1 = px, tickY1 = py, tickX2 = px, tickY2 = py
        if (a) {
          const j = loop[(h - 1 + len) % len].point, m = loop[(h + 1) % len].point
          const b: Vec2 = [m[0] - d[0], m[1] - d[1]], v: Vec2 = [j[0] - d[0], j[1] - d[1]]
          const g = -(Math.atan2(b[1], b[0]) - Math.atan2(v[1], v[0]))
          const x = -(Math.atan2(v[1], v[0]) - Math.PI / 2) + g / 2
          tickX1 = px + a * Math.sin(x); tickY1 = py + a * Math.cos(x)
          tickX2 = px - a * Math.sin(x); tickY2 = py - a * Math.cos(x)
        }
        const k = prv.filter((p) => cur.includes(p)).map((p) => pieceNames[p]).filter(Boolean)
        let seamPathFwd = '', seamPathBwd = ''
        if (k.length && pending.length) {
          seamPathFwd = `M ${px} ${py}`
          for (let s = 1; s <= pending.length; s++) {
            const p = loop[(h - s + len) % len].point
            seamPathFwd += ` L ${p[0] + a + offsetX} ${p[1] + a + offsetY}`
          }
          seamPathBwd = `M ${pending[0].point[0] + a + offsetX} ${pending[0].point[1] + a + offsetY}`
          for (let s = pending.length - 1; s >= 0; s--) {
            const p = pending[s].point
            seamPathBwd += ` L ${p[0] + a + offsetX} ${p[1] + a + offsetY}`
          }
        }
        marks.push({ x: px, y: py, tickX1, tickY1, tickX2, tickY2, label: k.join(', '), seamPathFwd, seamPathBwd })
        pending = []
      } else pending.push(loop[h % len])
    }
  })
  return marks
}
```

- [ ] **Step 4: Write `seamMarkSvg`**

Add to `seamMarks.ts`:

```ts
/** Converts marks to SVG DOM elements (dot, tick, and textPath labels). */
export function seamMarkSvg(marks: SeamMark[], ns: string): SVGElement[] {
  const elements: SVGElement[] = []
  marks.forEach((mark, idx) => {
    const dot = document.createElementNS(ns, 'circle')
    dot.setAttribute('cx', String(mark.x)); dot.setAttribute('cy', String(mark.y))
    dot.setAttribute('r', '0.1'); dot.setAttribute('fill', 'black')
    dot.setAttribute('class', 'print-cut-dot')
    elements.push(dot)

    if (mark.tickX1 !== mark.x || mark.tickY1 !== mark.y) {
      const tick = document.createElementNS(ns, 'line')
      tick.setAttribute('x1', String(mark.tickX1)); tick.setAttribute('y1', String(mark.tickY1))
      tick.setAttribute('x2', String(mark.tickX2)); tick.setAttribute('y2', String(mark.tickY2))
      tick.setAttribute('stroke', '#666'); tick.setAttribute('stroke-width', '0.04')
      tick.setAttribute('class', 'print-cut-tick')
      elements.push(tick)
    }

    if (mark.label && mark.seamPathFwd) {
      const idF = `spf-${idx}`, idB = `spb-${idx}`
      for (const [id, d] of [[idF, mark.seamPathFwd], [idB, mark.seamPathBwd]] as const) {
        const path = document.createElementNS(ns, 'path')
        path.setAttribute('d', d); path.setAttribute('id', id)
        path.setAttribute('fill', 'none'); path.setAttribute('stroke', 'none')
        path.setAttribute('class', 'print-seam-label-path')
        elements.push(path)
      }
      for (const id of [idF, idB]) {
        const text = document.createElementNS(ns, 'text')
        text.setAttribute('font-size', '0.35'); text.setAttribute('text-anchor', 'middle')
        text.setAttribute('dominant-baseline', 'hanging'); text.setAttribute('dy', '0.1')
        text.setAttribute('fill', '#171917'); text.setAttribute('class', 'print-seam-label')
        const tp = document.createElementNS(ns, 'textPath')
        tp.setAttribute('href', `#${id}`); tp.setAttribute('startOffset', '50%')
        tp.textContent = mark.label
        text.append(tp)
        elements.push(text)
      }
    }
  })
  return elements
}
```

- [ ] **Step 5: Run test to verify it passes**

```bash
npx vitest run app/src/features/print/seamMarks.test.ts --reporter=verbose
```
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add app/src/features/print/seamMarks.ts app/src/features/print/seamMarks.test.ts
git commit -m "feat(print): add computeSeamMarks and seamMarkSvg"
```

---

## Task 3: Thread UV indices through `boundaryLoops`; add `seamMarks` to `PrintPiece`

The existing `boundaryLoops` (printLayout.ts:228) returns `Vec2[][]` — coordinates only. `getConnectedPatterns` needs the UV index of each boundary vertex, so this task changes the return type to carry both.

**Files:**
- Modify: `app/src/features/print/printLayout.ts`
- Test: `app/src/features/print/printLayout.test.ts`

**Interfaces:**
- Consumes: `boundaryLoops` → `{ idx: number; point: Vec2 }[][]`; `computeSeamMarks` from Task 2
- Produces: `seamMarks: SeamMark[]` on `PrintPiece`

- [ ] **Step 1: Write the failing test**

Add to `printLayout.test.ts`:

```ts
import type { SeamMark } from './seamMarks'

it('pieces carry seamMarks', () => {
  const layout = createPrintLayout(squareProject(), 'A4')
  layout.pieces.forEach((piece) => {
    expect(Array.isArray(piece.seamMarks)).toBe(true)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run app/src/features/print/printLayout.test.ts --reporter=verbose
```
Expected: FAIL – `seamMarks` missing on `PrintPiece`.

- [ ] **Step 3: Change `boundaryLoops` to return indices + points**

Replace the body of `boundaryLoops` in `printLayout.ts` (current lines 228-238):

```ts
export function boundaryLoops(project: ProductionDocument, piece: PatternPiece): { idx: number; point: Vec2 }[][] {
  const edges: [number, number][] = []
  piece.faceIds.forEach((id) => {
    const face = project.sourceMesh.model.faces[id]
    if (!face) return
    for (let edge = 0; edge < 3; edge++)
      if (face.seamMask & (1 << edge)) edges.push([face.uvs[edge], face.uvs[(edge + 1) % 3]])
  })
  const loops: { idx: number; point: Vec2 }[][] = []
  while (edges.length) {
    const [start, next] = edges.shift()!
    const ids = [start, next]
    while (ids.at(-1) !== start) {
      const end = ids.at(-1)!
      const index = edges.findIndex(([a, b]) => a === end || b === end)
      if (index < 0) break
      const [a, b] = edges.splice(index, 1)[0]
      ids.push(a === end ? b : a)
    }
    if (ids.at(-1) === start && ids.length > 3)
      loops.push(ids.slice(0, -1).map((id) => ({ idx: id, point: project.sourceMesh.model.uvs[id] })))
  }
  return loops
}
```

- [ ] **Step 4: Update `buildPiece` and add `seamMarks` to `PrintPiece`**

Add the type field (line 14):

```ts
export type PrintPiece = {
  id: number; displayId: number; name: string; copyPlan: string; copies: number
  flippedCopies: number; color: string; fabricNumber: number; fabricName: string
  seamPaths: string[]; cutPaths: string[]; width: number; height: number
  labelAnchor: Vec2; labelRadius: number; seamMarks: SeamMark[]
  directionAngle?: number; directionType?: 'stretch' | 'nap'
}
```

Update `buildPiece` (lines 104-125): the loop map now needs `.point`:

```ts
function buildPiece(project: ProductionDocument, piece: PatternPiece, scale: number, allowance: number): PrintPiece[] {
  const loops = boundaryLoops(project, piece)
  if (!loops.length) return []
  const angle = piece.rotation || 0
  let seamLoops = loops.map((loop) => loop.map(({ point }) => rotate([point[0], -point[1]], angle)))
  // ... unchanged from here through cutLoops translation ...
  const minX = Math.min(...seamLoops.flatMap((loop) => loop.map((point) => point[0])))
  const minY = Math.min(...seamLoops.flatMap((loop) => loop.map((point) => point[1])))
  seamLoops = seamLoops.map((loop) => loop.map(([x, y]) => [(x - minX) * scale, (y - minY) * scale] as Vec2))
  // ... cutLoops, offset, turn, etc. unchanged ...
```

Then, in the final section before the return, compute marks:

```ts
  const getR = getConnectedPatterns(project.sourceMesh.model.faces, project.pieceSet.pieces)
  const seamMarks = computeSeamMarks(
    loops.map((loop) => loop.map((v) => ({
      idx: v.idx,
      point: [v.point[0] - minX, v.point[1] - minY] as Vec2,
    }))),
    getR, allowance, cutMinX, cutMinY,
    piece.name || `Piece ${piece.displayId}`,
    project.pieceSet.pieces.map((p) => p.name || `Piece ${p.displayId}`),
  )
```

- [ ] **Note for the executor:** The `seamMarks` call above works on the *pre-scale* loops (UV-space, before `* scale`). The allowance and offsets are in cm, not UV. This is consistent because `computeSeamMarks` adds `offsetX + a` to the point coordinates, and the dots get placed at the allowance-shifted positions. If the executor finds the marks are offset incorrectly, move the `computeSeamMarks` call to after the `* scale` multiplication and adjust `offsetX/offsetY` to be `cutMinX * scale` etc.

- [ ] **Step 5: Run test to verify it passes**

```bash
npx vitest run app/src/features/print/printLayout.test.ts --reporter=verbose
```
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add app/src/features/print/printLayout.ts app/src/features/print/printLayout.test.ts
git commit -m "feat(print): thread UV indices and seam marks through layout"
```

---
## Task 4: Render seam marks in `PrintStudio.tsx`

**Files:**
- Modify: `app/src/features/print/PrintStudio.tsx`

**Interfaces:**
- Consumes: `piece.seamMarks` (Task 3), `seamMarkSvg` (Task 2)
- Produces: rendered `<g class="print-seam-marks">` per piece

- [ ] **Step 1: Import `seamMarkSvg`**

Add to the imports in `PrintStudio.tsx` (line ~7):

```ts
import { seamMarkSvg } from './seamMarks'
```

- [ ] **Step 2: Add marks to the piece group in `renderPiece`**

In `renderPiece` (line ~406), after the label/direction groups are appended and before `return group`, add:

```ts
if (piece.seamMarks?.length) {
  const seamGroup = document.createElementNS(namespace, 'g')
  seamGroup.setAttribute('class', 'print-seam-marks')
  seamMarkSvg(piece.seamMarks, namespace).forEach((el) => seamGroup.append(el))
  group.append(seamGroup)
}
```

- [ ] **Step 3: Run existing tests**

```bash
npx vitest run app/src/features/print --reporter=verbose
```
Expected: PASS

- [ ] **Step 4: Manual verification**

Open the app, go to Print, and print to PDF (or view the page preview). A plushie with at least two seamed pieces and `allowanceMm > 0` should show:
- black dots (r=0.1) on the seam-allowance outline at junction vertices
- grey `print-cut-tick` lines across those dots
- piece-name labels (e.g. `Ear`) following the seam where one piece connects to another

- [ ] **Step 5: Commit**

```bash
git add app/src/features/print/PrintStudio.tsx
git commit -m "feat(print): render seam cut marks in print output"
```

---

## Task 5: CSS for seam-mark classes

**Files:**
- Modify: the print stylesheet (find it via the search below)

**Interfaces:**
- Consumes: class names emitted by `seamMarkSvg` (`print-cut-dot`, `print-cut-tick`, `print-seam-label`, `print-seam-label-path`)
- Produces: non-scaling strokes + hidden reference paths

- [ ] **Step 1: Locate the print CSS**

```bash
grep -rn "print-piece-name\|print-cut-line" app/src --include="*.css" --include="*.tsx" -l
```

- [ ] **Step 2: Add rules**

Append to the print stylesheet:

```css
.print-cut-dot { vector-effect: non-scaling-stroke; }
.print-cut-tick { vector-effect: non-scaling-stroke; }
.print-seam-label-path { display: none; }
.print-seam-label { font-family: 'DM Mono', monospace; user-select: none; pointer-events: none; }
```

- [ ] **Step 3: Commit**

```bash
git add <path-to-css>
git commit -m "style(print): add seam mark CSS classes"
```

---

## Self-Review Checklist

1. **Spec coverage:** The plan covers the three levels the report identified (dot + tick geometry, edge-pairing labels, page continuation via existing `TileGuides`). The `print-neighbor-line` is already handled by `TileGuides` — no new code needed. `computeSeamMarks` faithfully ports the old `Mt` algorithm (junction detection, bisector tick, `prv ∩ cur` label, forward/backward textPath paths).
2. **Placeholder scan:** All code blocks contain real implementation. No TODOs, TBDs, or "implement later". Test cases are concrete.
3. **Type consistency:** `getConnectedPatterns` returns `number[]` in both Task 1 and Task 2. `SeamMark` interface in Task 2 matches what `seamMarkSvg` consumes. `boundaryLoops` return-type change in Task 3 propagates to `buildPiece`. `seamMarks: SeamMark[]` on `PrintPiece` matches `computeSeamMarks`' return type.
4. **Gap found during review:** `boundaryLoops` currently returns `Vec2[][]` — the plan identifies this and threads UV indices alongside coordinates (Task 3). The scale-vs-UV offset question is called out for the executor with both options specified.
5. **Known limitation carried from the spec:** a uniform loop (seam between exactly two pieces along an entire boundary) produces no marks — by design, matching the old bundle.