# Plan 04 — Inspector Ergonomics: Tool Help, Reorder & Batch Actions

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make each tool's inspector explain itself, let users reorder pieces and fabrics by dragging, and apply small bulk edits to pieces.

**Architecture:** (1) A data-driven `ToolHelp` collapsible is inserted above the `InspectorHost` in the Editor so every tool gets one line of "what this step does". (2) Reordering is native HTML5 drag-and-drop with pure, tested `moveItem`/`movePieceBlocks` helpers; fabric reorder commits a `replace-materials` command, piece reorder commits `replace-pieces`. (3) Bulk piece edits add multi-select checkboxes to the Pattern list and commit a single `replace-pieces` command per action. All edits flow through `useDocumentSession`, so Plan 02 undo covers them automatically.

**Tech Stack:** React 19, vitest. No new dependencies (no dnd library).

**Spec:** See `2026-09-08-qol-index.md` coverage rows 6, 9, 11.

## Global Constraints (inherited from index; deltas for this plan)

- `PatternPiece` blocks: a template is a piece with `(piece.templateId ?? piece.id) === piece.id` (`types/project.ts:278`); its copies carry `templateId === template.id`. Any reorder must keep each template's copies attached to it.
- Drag-and-drop must be keyboard-accessible as a fallback: each reorder handle is a button with up/down "Move" actions exposed in the row (aria-label) — pointer DnD is a shortcut over the same helper.
- Do not renumber `displayId`; reorder only affects list order.
- Keep `ColorsEditor` and `PiecesToolInspector` presentational: they receive new callbacks; the wiring (building commands) lives in the tool inspectors (`MaterialsTool.tsx`) and App `Editor` — matching the existing split.

## File Structure

- Create `app/src/features/layout/moveList.ts` + `moveList.test.ts` — pure `moveItem` + `movePieceBlocks`.
- Create `app/src/features/workbench/ToolHelp.tsx` — per-tool copy + collapsible.
- Modify `app/src/features/workbench/tools/MaterialsTool.tsx` — fabric reorder callback.
- Modify `app/src/features/colors/ColorsEditor.tsx` — draggable fabric rows + up/down fallback.
- Modify `app/src/features/workbench/tools/PiecesTool.tsx` — reorder + multi-select + bulk callbacks.
- Modify `app/src/features/workbench/tools/usePiecesToolController.ts` — selection set + bulk update helper.
- Modify `app/src/App.tsx` — Editor: insert `ToolHelp`, pass reorder/bulk callbacks.
- Modify `app/src/App.css`.

---
### Task 1: Pure move helpers

**Files:**
- Create: `app/src/features/layout/moveList.ts`, `app/src/features/layout/moveList.test.ts`

**Interfaces:**
- Produces:
  - `moveItem<T>(list: readonly T[], fromIndex: number, toIndex: number): T[]` — 1-based? NO — 0-based. Returns a new array with the item at `fromIndex` inserted at `toIndex` (clamped); no-op if indices are equal or out of range.
  - `movePieceBlocks<T extends { id: number; templateId?: number }>(pieces: readonly T[], fromTemplateId: number, toTemplateId: number): T[]` — moves template `fromTemplateId` and every piece whose `templateId === fromTemplateId` (its copies) to sit immediately before the current position of template `toTemplateId`, preserving each piece's relative order inside and outside the moved block. No-op when `fromTemplateId === toTemplateId`.

- [ ] **Step 1: Write the failing test**

Create `app/src/features/layout/moveList.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { moveItem, movePieceBlocks } from './moveList'

describe('moveItem', () => {
  it('moves an item forward and backward', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a'])
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b'])
  })
  it('is a no-op for equal or out-of-range indices and never mutates', () => {
    const list = ['a', 'b', 'c']
    expect(moveItem(list, 1, 1)).toEqual(list)
    expect(moveItem(list, -1, 0)).toEqual(list)
    expect(moveItem(list, 0, 99)).toEqual(list)
    expect(list).toEqual(['a', 'b', 'c'])
  })
})

describe('movePieceBlocks', () => {
  const pieces = [
    { id: 1, name: 'head' },               // template 1
    { id: 2, name: 'ear', templateId: 1 },  // copy of 1
    { id: 3, name: 'arm' },                 // template 3
    { id: 4, name: 'leg' },                 // template 4
  ]
  it('moves a template with its copies as one block', () => {
    const moved = movePieceBlocks(pieces, 1, 4)
    expect(moved.map((piece) => piece.id)).toEqual([3, 4, 1, 2])
  })
  it('moves downward past later templates', () => {
    const moved = movePieceBlocks(pieces, 4, 1)
    expect(moved.map((piece) => piece.id)).toEqual([4, 1, 2, 3])
  })
  it('is a no-op moving onto itself', () => {
    expect(movePieceBlocks(pieces, 1, 1).map((piece) => piece.id)).toEqual([1, 2, 3, 4])
  })
  it('keeps copies attached even when they are not adjacent to the template', () => {
    const scattered = [
      { id: 1, name: 'head' },
      { id: 3, name: 'arm' },
      { id: 2, name: 'ear', templateId: 1 },
    ]
    expect(movePieceBlocks(scattered, 3, 1).map((piece) => piece.id)).toEqual([3, 1, 2])
  })
})
```

- [ ] **Step 2: Run to verify it fails**

Run: `npm --prefix app test -- --run src/features/layout/moveList.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

Create `app/src/features/layout/moveList.ts`:

```ts
export function moveItem<T>(list: readonly T[], fromIndex: number, toIndex: number): T[] {
  if (fromIndex === toIndex || fromIndex < 0 || fromIndex >= list.length || toIndex < 0 || toIndex >= list.length) return [...list]
  const next = [...list]
  const [item] = next.splice(fromIndex, 1)
  next.splice(toIndex, 0, item)
  return next
}

export function movePieceBlocks<T extends { id: number; templateId?: number }>(pieces: readonly T[], fromTemplateId: number, toTemplateId: number): T[] {
  if (fromTemplateId === toTemplateId) return [...pieces]
  const membersOf = (templateId: number) => pieces.filter((piece) => (piece.templateId ?? piece.id) === templateId)
  const block = membersOf(fromTemplateId)
  const fromId = new Set(block.map((piece) => piece.id))
  if (!fromId.has(fromTemplateId) || !pieces.some((piece) => piece.id === toTemplateId)) return [...pieces]
  const rest = pieces.filter((piece) => !fromId.has(piece.id))
  const anchorIndex = rest.findIndex((piece) => piece.id === toTemplateId)
  return [...rest.slice(0, anchorIndex), ...block, ...rest.slice(anchorIndex)]
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `npm --prefix app test -- --run src/features/layout/moveList.test.ts`
Expected: PASS (3 groups, 9 assertions).

- [ ] **Step 5: Commit**

```bash
git add app/src/features/layout/moveList.ts app/src/features/layout/moveList.test.ts
git commit -m "feat: pure list and piece-family move helpers"
```

### Task 2: Per-tool contextual help ("How this step works")

**Files:**
- Create: `app/src/features/workbench/ToolHelp.tsx`
- Modify: `app/src/App.tsx` — Editor `inspector` wiring
- Modify: `app/src/App.css`

**Interfaces:**
- Produces: `ToolHelp({ tool }: { tool: WorkspaceToolId })` — a `<details>` block whose one-sentence summary is "How this step works" and whose body is the per-tool copy below. Rendered once above `InspectorHost` in the Editor.

- [ ] **Step 1: Implement the component**

Create `app/src/features/workbench/ToolHelp.tsx`:

```tsx
import type { WorkspaceToolId } from './toolRegistry'

const COPY: Record<WorkspaceToolId, string> = {
  Showcase: 'Review the document brief and statistics, rename the project, or export a .riverify archive. Nothing here changes the pattern.',
  Cutter: 'Choose which edges of the 3D model become seams. Click a vertex to start a cut path, click again to close it, then Apply — pieces form around your seams.',
  Pattern: 'See the printable pieces that come out of your cuts. Rename them, set copy counts, and drag an arrow to choose the nap (fur) or stretch direction.',
  Color: 'Assign fabrics to pieces. Pick a brush to paint pieces in the 3D view, edit each fabric’s color and fur, and use the mirror button to paint both sides at once.',
  Marking: 'Compose embroidery or printed details on the 2D piece map. Upload an image, place it on a piece, then scale and rotate it before printing.',
  Size: 'Calibrate the real-world size of the finished plush. Measure a known distance on the model (or use the human reference) so printed pages come out to scale.',
  Print: 'Lay pieces out on paper with seam allowance. Adjust paper size, margins, and copies, then print or export the pages.',
}

export function ToolHelp({ tool }: { tool: WorkspaceToolId }) {
  return <details className="tool-help">
    <summary>How this step works</summary>
    <p>{COPY[tool]}</p>
  </details>
}
```

- [ ] **Step 2: Wire it above the inspector host**

In `app/src/App.tsx`:
- add import: `import { ToolHelp } from './features/workbench/ToolHelp'`
- change the `inspector` definition (line 775) from a bare host to a fragment:

```tsx
const inspector = <><ToolHelp tool={tool} /><InspectorHost tool={tool} nodes={{ …existing nodes unchanged… }} /></>
```

This places the collapsible at the top of the inspector panel for every non-print tool. (Print renders no inspector, so it never shows.)

- [ ] **Step 3: Style the collapsible**

Append to `app/src/App.css`:

```css
.tool-help { margin:14px 18px 4px; padding:10px 12px; background:#101614; border:1px solid #33483f; border-radius:8px; color:#aebcb7; }
.tool-help summary { font:700 10px 'DM Mono',monospace; text-transform:uppercase; letter-spacing:.08em; color:#9fd0c0; cursor:pointer; user-select:none; }
.tool-help p { margin:8px 0 0; font-size:13px; line-height:1.55; color:#cbd6d0; }
```

- [ ] **Step 4: Verify**

Run: `npm --prefix app test -- --run && npm --prefix app run lint && npm --prefix app run build`
Expected: green. Manual: in each tool the panel shows the collapsible; expanding shows exactly that tool's copy; it remembers open state only for the current tool (native `<details>`), which is acceptable.

- [ ] **Step 5: Commit**

```bash
git add app/src/features/workbench/ToolHelp.tsx app/src/App.tsx app/src/App.css
git commit -m "feat: contextual how-this-works help per workspace tool"
```

### Task 3: Drag-to-reorder fabrics (Color tool)

**Files:**
- Modify: `app/src/features/colors/ColorsEditor.tsx` — rows become draggable; new `onReorder` prop
- Modify: `app/src/features/workbench/tools/MaterialsTool.tsx` — compute and dispatch the reordered fabrics
- Modify: `app/src/App.css`

**Interfaces:**
- Produces: `ColorsEditor` gains optional `onReorder?: (fromIndex: number, toIndex: number) => void`. When provided, each fabric row gains a drag handle and rows accept drops; when omitted everything renders as today.
- Consumes: `moveItem` (Task 1) in `MaterialsTool.tsx`.

- [ ] **Step 1: Extend the ColorsEditor props and add drag handlers**

In `app/src/features/colors/ColorsEditor.tsx`:
- add `onReorder` to `ColorsEditorProps` (interface at lines 4-12): `onReorder?: (fromIndex: number, toIndex: number) => void`
- destructure it in the component signature (line 21)
- add a drag-index ref next to `openFabricId` state: `const dragIndex = useRef<number | undefined>(undefined)`
- inside the `.map((fabric, index) => …)`, make the `<article>` accept drops and give the fabric-number span drag behavior:

```tsx
<article
  className={rowClass}
  key={fabric.id}
  onClick={() => toggleOpen(fabric.id)}
  onDragOver={(event) => { if (dragIndex.current !== undefined) { event.preventDefault(); event.currentTarget.classList.add('drag-over') } }}
  onDragLeave={(event) => event.currentTarget.classList.remove('drag-over')}
  onDrop={(event) => {
    event.preventDefault()
    event.currentTarget.classList.remove('drag-over')
    const from = dragIndex.current
    dragIndex.current = undefined
    if (from !== undefined && from !== index) onReorder?.(from, index)
  }}
>
  <span
    className="fabric-drag"
    draggable={Boolean(onReorder)}
    aria-hidden="true"
    title="Drag to reorder fabrics"
    onClick={(event) => event.stopPropagation()}
    onDragStart={(event) => { dragIndex.current = index; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(index)) }}
    onDragEnd={() => { dragIndex.current = undefined }}
  >⠿</span>
  <span className="fabric-number">{String(index + 1).padStart(2, '0')}</span>
  …
```

(`article` rows already stop propagation on their inner interactive controls, so drops only fire on row background.)

- [ ] **Step 2: Wire the reorder callback in the Materials tool inspector**

In `app/src/features/workbench/tools/MaterialsTool.tsx`:
- import `moveItem`: `import { moveItem } from '../../layout/moveList'`
- inside `MaterialsToolInspector`, next to the existing `change`/`remove` helpers add:

```tsx
const reorder = (fromIndex: number, toIndex: number) => {
  const next = moveItem(colors, fromIndex, toIndex)
  dispatch({ type: 'replace-materials', fabrics: next })
}
```

- pass `onReorder={reorder}` to `<ColorsEditor … />`.

- [ ] **Step 3: Style the handle and drop highlight**

Append to `app/src/App.css`:

```css
.fabric-drag { cursor:grab; color:#5b6f68; padding:0 2px; user-select:none; }
.fabric-row.drag-over { outline:1px dashed #72b8aa; outline-offset:-2px; }
```

- [ ] **Step 4: Verify**

Run: `npm --prefix app test -- --run && npm --prefix app run lint && npm --prefix app run build`
Expected: green.

Manual: Color tool → drag fabric 1's handle below fabric 3 → numbering and row order update, palettes/3D colors unchanged. Drag back. The change is undoable with Plan 02's Ctrl/Cmd+Z. With no `onReorder` (not the case in the app) rows would render without handles.

- [ ] **Step 5: Commit**

```bash
git add app/src/features/colors/ColorsEditor.tsx app/src/features/workbench/tools/MaterialsTool.tsx app/src/App.css
git commit -m "feat: drag to reorder fabrics in the material plan"
```

### Task 4: Reorder + multi-select + bulk actions for pieces (Pattern tool)

**Files:**
- Modify: `app/src/features/workbench/tools/PiecesTool.tsx` — new props, per-row reorder controls, multi-select checkboxes, bulk toolbar
- Modify: `app/src/App.tsx` — Editor Pattern inspector: pass `onMovePiece`/`onBulkUpdate`
- Modify: `app/src/App.css`

**Interfaces:**
- Consumes: `movePieceBlocks` (Task 1) in `App.tsx`; existing `isPatternTemplate`, `PatternPiece`, `onToggle`, `onChangeIncludeInPrint`.
- Produces: `PiecesToolInspector` gains two optional props:
  - `onMovePiece?: (fromTemplateId: number, toTemplateId: number) => void`
  - `onBulkUpdate?: (templateIds: number[], changes: Partial<Pick<PatternPiece, 'includeInPrint' | 'directionType'>>) => void`

- [ ] **Step 1: Extend the props and add state**

In `app/src/features/workbench/tools/PiecesTool.tsx`:
- extend the signature (lines 9-10) with the two optional callbacks above.
- add state next to the existing `editing`/`draft` state:

```tsx
const [bulkSelected, setBulkSelected] = useState<ReadonlySet<number>>(new Set())
const dragTemplate = useRef<number | undefined>(undefined)
const reps = pieces.filter(isPatternTemplate)
```

- drop stale selections when pieces change:

```tsx
useEffect(() => {
  const alive = new Set(reps.map((piece) => piece.id))
  setBulkSelected((current) => {
    const next = new Set([...current].filter((id) => alive.has(id)))
    return next.size === current.size ? current : next
  })
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [pieces])
```

- [ ] **Step 2: Add per-row move controls + drop targets**

The row map currently starts `{pieces.filter(isPatternTemplate).map((piece) => {`. Change it to `reps.map((piece, rowIndex) => {` and inside the returned `<section>` (line 37) add, before `<div className="piece-menu-head">`, a move cluster:

```tsx
<div className="piece-row-actions">
  <span className="piece-drag" draggable title="Drag to reorder pieces" aria-hidden="true"
    onClick={(event) => event.stopPropagation()}
    onDragStart={(event) => { dragTemplate.current = piece.id; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(piece.id)) }}
    onDragEnd={() => { dragTemplate.current = undefined }}>⠿</span>
  <button type="button" className="piece-move" aria-label={`Move ${piece.name} up`} title="Move up"
    disabled={rowIndex === 0} onClick={(event) => { event.stopPropagation(); const previous = reps[rowIndex - 1]; if (previous) onMovePiece?.(piece.id, previous.id) }}>↑</button>
  <button type="button" className="piece-move" aria-label={`Move ${piece.name} down`} title="Move down"
    disabled={rowIndex === reps.length - 1} onClick={(event) => { event.stopPropagation(); const next = reps[rowIndex + 1]; if (next) onMovePiece?.(piece.id, next.id) }}>↓</button>
  <input type="checkbox" className="piece-bulk-check" aria-label={`Select ${piece.name} for bulk edit`}
    checked={bulkSelected.has(piece.id)} onChange={() => setBulkSelected((current) => { const next = new Set(current); if (next.has(piece.id)) next.delete(piece.id); else next.add(piece.id); return next })} />
</div>
```

and give the `<section>` drop handlers that move the dragged template before the hovered one:

```tsx
onDragOver={(event) => { if (dragTemplate.current !== undefined) { event.preventDefault(); event.currentTarget.classList.add('drag-over') } }}
onDragLeave={(event) => event.currentTarget.classList.remove('drag-over')}
onDrop={(event) => {
  event.preventDefault()
  event.currentTarget.classList.remove('drag-over')
  const from = dragTemplate.current
  dragTemplate.current = undefined
  if (from !== undefined && from !== piece.id) onMovePiece?.(from, piece.id)
}}
```

- [ ] **Step 3: Add the bulk toolbar above the list**

Inside the outer `.piece-form` div (before `<div className="piece-list">`), render when any row is selected:

```tsx
{bulkSelected.size > 0 && <div className="piece-bulk-bar" role="toolbar" aria-label="Bulk piece actions">
  <span>{bulkSelected.size} selected</span>
  <button type="button" onClick={() => onBulkUpdate?.([...bulkSelected], { includeInPrint: true })}>Include in print</button>
  <button type="button" onClick={() => onBulkUpdate?.([...bulkSelected], { includeInPrint: false })}>Exclude from print</button>
  <button type="button" onClick={() => { onBulkUpdate?.([...bulkSelected], { directionType: 'nap' }); setBulkSelected(new Set()) }}>Set nap</button>
  <button type="button" onClick={() => { onBulkUpdate?.([...bulkSelected], { directionType: 'stretch' }); setBulkSelected(new Set()) }}>Set stretch</button>
  <button type="button" className="piece-bulk-clear" onClick={() => setBulkSelected(new Set())}>Clear</button>
</div>}
```

Bulk actions intentionally only touch **template** pieces (`includeInPrint`, `directionType` live on the template; copies inherit through `representativePieceId`/`pieceCopyPlan`). Direction-type changes are guarded by the existing UI elsewhere to only apply when a direction field exists — for bulk, applying `nap`/`stretch` to a piece without a `direction` is harmless (see `FUR_DIRECTION_BRAINSTORM.md`: the halving only engages when a real nap vector drives the shell).

- [ ] **Step 4: Wire the callbacks in the Editor's Pattern inspector**

In `app/src/App.tsx`:
- add `import { movePieceBlocks } from './features/layout/moveList'`
- at the Pattern inspector node (line 778), add the two props to `<PiecesToolInspector … />`:

```tsx
onMovePiece={(fromTemplateId, toTemplateId) => dispatch({ type: 'replace-pieces', pieces: movePieceBlocks(activeProject.pieceSet!.pieces, fromTemplateId, toTemplateId) })}
onBulkUpdate={(templateIds, changes) => dispatch({
  type: 'replace-pieces',
  pieces: activeProject.pieceSet!.pieces.map((piece) =>
    (piece.templateId ?? piece.id) === piece.id && templateIds.includes(piece.id) ? { ...piece, ...changes } : piece),
})}
```

(These dispatch once per gesture/action, so Plan 02 history records one undo step per move or per bulk action.)

- [ ] **Step 5: Style the new controls**

Append to `app/src/App.css`:

```css
.piece-row-actions { display:flex; align-items:center; gap:4px; padding:2px 6px 0; }
.piece-drag { cursor:grab; color:#5b6f68; user-select:none; }
.piece-move { width:20px; height:20px; font:700 11px 'DM Mono',monospace; color:#9fd0c0; background:#1c2824; border:1px solid #3b5049; border-radius:4px; cursor:pointer; }
.piece-move:disabled { opacity:.3; cursor:default; }
.piece-menu.drag-over { outline:1px dashed #72b8aa; outline-offset:-2px; }
.piece-bulk-bar { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin:8px 12px 12px; padding:8px; background:#101614; border:1px solid #33483f; border-radius:8px; }
.piece-bulk-bar span { font:700 10px 'DM Mono',monospace; text-transform:uppercase; letter-spacing:.06em; color:#e6c36a; margin-right:4px; }
.piece-bulk-bar button { padding:5px 9px; font:700 10px 'DM Mono',monospace; text-transform:uppercase; color:#eef3ef; background:#1c2824; border:1px solid #3b5049; border-radius:5px; cursor:pointer; }
.piece-bulk-bar button:hover { background:#293a35; }
.piece-bulk-clear { color:#aebcb7; }
```

- [ ] **Step 6: Verify**

Run: `npm --prefix app test -- --run && npm --prefix app run lint && npm --prefix app run build`
Expected: green (no existing PiecesTool test asserts the row count of children, so adding controls is safe; if `PiecesTool.test.tsx` queries by text that a new label duplicates, adjust the test selector to the piece name only).

Manual:
1. Pattern with ≥3 unique pieces: press ↑/↓ on a piece → row order changes; the 3D overlay and pattern map order follow; print order unchanged semantics preserved (displayId untouched).
2. Drag piece A's ⠿ handle over piece C → A and its copies land before C. Reopen the same piece later to confirm copies travel with it.
3. Check two pieces → bulk bar shows "2 selected"; "Exclude from print" disables their print toggle (verify in Print Studio page count decreases); "Set stretch" flips arrow type in the preview; Clear empties the bar.
4. Ctrl/Cmd+Z undoes one bulk action or one move.

- [ ] **Step 7: Commit**

```bash
git add app/src/features/workbench/tools/PiecesTool.tsx app/src/App.tsx app/src/App.css
git commit -m "feat: reorder pieces and bulk edit include/direction in pattern tool"
```

---
**End of Plan 04.** Deliverable: every inspector explains itself, fabrics and pieces reorder by drag (or arrow keys), and pieces support bulk include/exclude and nap/stretch — all on the Plan 02 undo stack.





