# Colors: Symmetry Toggle + Fur Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement comparison-report item 3 (per-project "Symmetrical fabric assignment" toggle), item 5 (fur settings persisted on each fabric — re-scoped, see below), and optionally item 4 (fur preview MVP slice).

**Architecture:** A new optional `symmetricAssignment` flag on `MaterialPlan` and optional `fur` settings on `FabricColor`, carried through the schema-3 document (IndexedDB + `.riverify` archive). Painting branches between template-family paint (existing `paintPiece`) and single-piece paint in `useMaterialsToolController`. The fur preview (Part 3, gated) is a shell-material prototype in `features/preview/`, off by default, pixel-identical when off.

**Tech Stack:** React 19, @react-three/fiber 9, three 0.185, vitest + @testing-library, oxlint. No new dependencies.

**Spec:**
- `plushify-reference/colors-comparison.md` — the comparison report this plan implements (gaps 3, 4, 5)
- `plushify-reference/editor/fabrics.md` — live behavioral reference (§3 paint mode, §4 slider ranges)
- `plushify-reference/implementing_plan.md` §4 item 2c — prior art for the symmetry toggle
- `plushify-reference/guide/colors.html` — user-guide wording

## Decision box (read first)

| Report item | Decision | Part |
|---|---|---|
| 3 — Symmetry toggle | Implement fully now | Part 1 (Tasks 1–5) |
| 5 — Fur-field passthrough | **Re-scoped.** The original premise was `.plush` import fidelity. Verified 2026-09-04: `app/src/compat/` **does not exist in this tree** — there is no `.plush` importer at all (the `FORMAT.md`/README references are stale). So item 5 becomes: optional `fur` settings persisted on `FabricColor` through IndexedDB + `.riverify`, zero UI, zero rendering risk. It is the data prerequisite for Part 3 and keeps the door open for a future `.plush` adapter. | Part 2 (Task 6) |
| 4 — Fur simulation | Implement **only after** Parts 1–2 ship and only on explicit go-ahead. MVP slice = shell-fur prototype (pile length drives silhouette; density/structure have raw uniform effects; bend stored but not yet visual — needs per-piece fur direction, accepted limitation). Visual parity with Plushify is explicitly **not** the goal. | Part 3 (Tasks 7–9) |

## Global Constraints

- No new npm dependencies. Existing stack: React 19.2, three 0.185, @react-three/fiber 9.6, vitest 3, TypeScript ~6.0.2.
- Run from repo root `d:\source_code\plushify`: test `npm --prefix app test -- --run`, lint `npm --prefix app run lint`, build `npm --prefix app run build`. All three must pass before every commit (per `app/CONTRIBUTING.md`).
- Git repo is `app/` (one `initial` commit). The working tree has unrelated uncommitted changes — **never `git add .` / `git add -A`; always add explicit paths**.
- New schema-3 fields are **optional with defaults**; old documents must load unchanged and old exports must import unchanged.
- UI copy uses the guide wording "Symmetrical fabric assignment". No Pro-gate UI, no accounts, no `.plush` writing.
- Tests are colocated `*.test.ts(x)`. TDD: failing test first for every behavior change.

## Integration hazards (why persistence files change)

1. `executeDocumentCommand`'s `replace-materials` **rebuilds** `materialPlan: { fabrics: command.fabrics }` (`app/src/hooks/useDocumentSession.ts:25`). Without Task 3, every fabric edit would silently reset the symmetry flag.
2. `normalizeProject` **rebuilds** `materialPlan: { fabrics: materialPlan.fabrics }` (`app/src/persistence/normalizeProject.ts:12`). Without Tasks 2/6, every load would strip the new fields.
3. `executeDocumentCommand` ends with a fallback `return { ...current, productionProfile: command.profile }` — every new command type **must** be handled above that line or it will corrupt the production profile.
4. Archive export/import flows through `migrateDocument` → `normalizeProject` (`riverifyArchive.ts:51-55`), so normalization is the single place new fields need defaulting/clamping.

## Part 1 — Symmetrical fabric assignment toggle

### Task 1: Asymmetric paint option in `paintPiece`

**Files:**
- Modify: `app/src/features/colors/fabricActions.ts` (function `paintPiece`, lines 25–29)
- Test: `app/src/features/colors/fabricActions.test.ts`

**Interfaces:**
- Produces: `paintPiece(pattern: PatternPiece[], pieceId: number, colorId: string, symmetric?: boolean): PatternPiece[]` — Task 4's controller passes the document flag as the 4th argument.
- Consumes: existing `representativePieceId` from `../../types/project` (already imported in the file).

- [ ] **Step 1: Write the failing tests** — append inside `describe('fabric actions', ...)` in `fabricActions.test.ts` (fixture `pattern` is already at the top: pieces 0/1 share `templateId: 0`, piece 2 is a separate template):
```ts
  it('asymmetric paint changes only the clicked piece', () => {
    const result = paintPiece(pattern, 1, 'fabric-1', false)
    expect(result[0].colorId).toBe('fabric-2')
    expect(result[1].colorId).toBe('fabric-1')
    expect(result[2].colorId).toBe('fabric-1')
  })

  it('paintPiece stays symmetric by default', () => {
    const result = paintPiece(pattern, 1, 'fabric-1')
    expect(result.map((piece) => piece.colorId)).toEqual(['fabric-1', 'fabric-1', 'fabric-1'])
  })
```

- [ ] **Step 2: Run to verify failure**
Run: `npm --prefix app test -- --run fabricActions`
Expected: FAIL — the asymmetric case returns the symmetric result `['fabric-1','fabric-1','fabric-1']` (4th argument ignored; also a `tsc -b` error "Expected 3 arguments").

- [ ] **Step 3: Implement** — replace the current `paintPiece` body (fabricActions.ts lines 25–29) with:
```ts
/** Paints a piece; with symmetric (default) also every copy sharing its template. */
export function paintPiece(pattern: PatternPiece[], pieceId: number, colorId: string, symmetric = true): PatternPiece[] {
  if (!symmetric) return pattern.map((piece) => (piece.id === pieceId ? { ...piece, colorId } : piece))
  const representativeId = representativePieceId(pattern, pieceId)
  return pattern.map((piece) => (representativePieceId(pattern, piece.id) === representativeId ? { ...piece, colorId } : piece))
}
```

- [ ] **Step 4: Run to verify pass**
Run: `npm --prefix app test -- --run fabricActions`
Expected: PASS — all tests in the file, including the two pre-existing `paintPiece` tests (default behavior unchanged).

- [ ] **Step 5: Commit**
```bash
git -C app add src/features/colors/fabricActions.ts src/features/colors/fabricActions.test.ts
git -C app commit -m "feat(colors): optional asymmetric paint in paintPiece"
```

### Task 2: `symmetricAssignment` on `MaterialPlan` (schema + normalization)

**Files:**
- Modify: `app/src/types/project.ts` (interface `MaterialPlan` line 89; `createProject` line 229)
- Modify: `app/src/persistence/normalizeProject.ts` (line 12)
- Test: `app/src/persistence/normalizeProject.test.ts`

**Interfaces:**
- Produces: `MaterialPlan.symmetricAssignment?: boolean` — missing/undefined means enabled. Task 3's command writes it; Task 4's controller and UI read it.
- Consumes: existing `normalizeProject.test.ts` fixture `project` built via `createProject(...)`.

- [ ] **Step 1: Write the failing tests** — append inside `describe('normalizeProject schema-3 documents', ...)` in `normalizeProject.test.ts`:
```ts
  it('defaults symmetric assignment to enabled', () => {
    expect(normalizeProject(project).materialPlan.symmetricAssignment).toBe(true)
  })

  it('preserves an explicit symmetric assignment off', () => {
    const stored = { ...project, materialPlan: { fabrics: project.materialPlan.fabrics, symmetricAssignment: false } }
    expect(normalizeProject(stored).materialPlan.symmetricAssignment).toBe(false)
  })
```

- [ ] **Step 2: Run to verify failure**
Run: `npm --prefix app test -- --run normalizeProject`
Expected: FAIL — first test gets `undefined`, expected `true`.

- [ ] **Step 3: Implement the type** — in `types/project.ts` replace:
```ts
export interface MaterialPlan { fabrics: FabricColor[] }
```
with:
```ts
export interface MaterialPlan {
  fabrics: FabricColor[]
  /** When false, painting targets a single piece instead of its whole template family. Missing = true. */
  symmetricAssignment?: boolean
}
```
and in `createProject` (line 229) change the materialPlan literal to:
```ts
    materialPlan: { fabrics: [{ id: 'fabric-1', name: 'Main fabric', value: '#d96b4f' }], symmetricAssignment: true },
```

- [ ] **Step 4: Implement normalization** — in `normalizeProject.ts` line 12 change
`pieceSet: { pieces: pattern }, materialPlan: { fabrics: materialPlan.fabrics },`
to:
`pieceSet: { pieces: pattern }, materialPlan: { fabrics: materialPlan.fabrics, symmetricAssignment: materialPlan.symmetricAssignment !== false },`

- [ ] **Step 5: Run to verify pass**
Run: `npm --prefix app test -- --run normalizeProject types`
Expected: PASS (also exercises `types/project.test.ts` after the `createProject` change).

- [ ] **Step 6: Commit**
```bash
git -C app add src/types/project.ts src/persistence/normalizeProject.ts src/persistence/normalizeProject.test.ts
git -C app commit -m "feat(colors): symmetricAssignment flag on the material plan"
```

### Task 3: `set-material-symmetry` command + preservation in `replace-materials`

**Files:**
- Modify: `app/src/hooks/useDocumentSession.ts` (command union lines 5–17; `replace-materials` handling line 25)
- Create: `app/src/hooks/useDocumentSession.test.ts`

**Interfaces:**
- Produces: `DocumentCommand` variant `{ type: 'set-material-symmetry'; enabled: boolean }` — Task 4's App wiring dispatches it.
- Produces: guaranteed preservation of `materialPlan.symmetricAssignment` through `replace-materials`.
- Hazard: the new branch must sit **above** the final `return { ...current, productionProfile: command.profile }` fallback (line 32), otherwise toggling would overwrite the production profile.

- [ ] **Step 1: Write the failing test** — create `app/src/hooks/useDocumentSession.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { executeDocumentCommand } from './useDocumentSession'
import { createProject, type PatternPiece, type ProjectModel } from '../types/project'

const model: ProjectModel = { vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 1]], uvs: [[0, 0], [1, 0], [0, 1]], faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 1, seamMask: 7 }], originalSize: [1, 1, 1] }
const pattern: PatternPiece[] = [{ id: 1, displayId: 2, name: 'Front', faceIds: [0], colorId: 'fabric-1', rotation: 0 }]
const project = createProject('Doc', model, pattern)

describe('executeDocumentCommand', () => {
  it('toggles symmetric assignment', () => {
    expect(executeDocumentCommand(project, { type: 'set-material-symmetry', enabled: false }).materialPlan.symmetricAssignment).toBe(false)
  })

  it('keeps symmetric assignment through fabric edits', () => {
    const off = executeDocumentCommand(project, { type: 'set-material-symmetry', enabled: false })
    const next = executeDocumentCommand(off, { type: 'replace-materials', fabrics: off.materialPlan.fabrics })
    expect(next.materialPlan.symmetricAssignment).toBe(false)
  })
})
```

- [ ] **Step 2: Run to verify failure**
Run: `npm --prefix app test -- --run useDocumentSession`
Expected: FAIL — first test: no such command exists so `executeDocumentCommand` falls through to the `productionProfile` branch; second test: `symmetricAssignment` resets to `undefined` because `replace-materials` rebuilds `materialPlan`.

- [ ] **Step 3: Implement** — in `useDocumentSession.ts`:
  1. Add to the `DocumentCommand` union (directly after the `replace-materials` line):
```ts
  | { type: 'set-material-symmetry'; enabled: boolean }
```
  2. Replace line 25 with:
```ts
  if (command.type === 'replace-materials') return { ...current, materialPlan: { ...current.materialPlan, fabrics: command.fabrics }, ...(command.pieces ? { pieceSet: { pieces: command.pieces } } : {}) }
```
  3. Add **before** the final production-profile return (line 31/32):
```ts
  if (command.type === 'set-material-symmetry') return { ...current, materialPlan: { ...current.materialPlan, symmetricAssignment: command.enabled } }
```

- [ ] **Step 4: Run to verify pass**
Run: `npm --prefix app test -- --run useDocumentSession`
Expected: PASS.

- [ ] **Step 5: Commit**
```bash
git -C app add src/hooks/useDocumentSession.ts src/hooks/useDocumentSession.test.ts
git -C app commit -m "feat(colors): set-material-symmetry command, preserve flag on replace-materials"
```

### Task 4: Controller flag + toggle UI + App wiring

**Files:**
- Modify: `app/src/features/workbench/tools/useMaterialsToolController.ts` (whole file, 18 lines)
- Modify: `app/src/features/workbench/tools/MaterialsTool.tsx` (`MaterialsToolInspector`, lines 7–15)
- Modify: `app/src/App.tsx` (line 665 controller call; line 718 inspector props — line numbers as of 2026-09-04, re-locate by search strings if shifted)
- Modify: `app/src/App.css` (append after the fabric ruleset block, line ~96)
- Create: `app/src/features/workbench/tools/useMaterialsToolController.test.ts`
- Create: `app/src/features/workbench/tools/MaterialsTool.test.tsx`

**Interfaces:**
- Consumes: `paintPiece(pattern, pieceId, colorId, symmetric)` from Task 1; `set-material-symmetry` from Task 3; `MaterialPlan.symmetricAssignment` from Task 2.
- Produces: `useMaterialsToolController(colors, pieces, dispatchSoon, symmetricAssignment = true)`; `MaterialsToolInspector` gains props `symmetricAssignment?: boolean; onToggleSymmetry: (enabled: boolean) => void`.

- [ ] **Step 1: Write the failing controller test** — create `useMaterialsToolController.test.ts`:
```ts
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useMaterialsToolController } from './useMaterialsToolController'
import type { FabricColor, PatternPiece } from '../../../types/project'

const colors: FabricColor[] = [
  { id: 'fabric-1', name: 'Main', value: '#112233' },
  { id: 'fabric-2', name: 'Belly', value: '#abcdef' },
]
const pieces = [
  { id: 0, displayId: 1, name: 'Body', colorId: 'fabric-2' },
  { id: 1, displayId: 2, name: 'Body 2', colorId: 'fabric-2', templateId: 0 },
  { id: 2, displayId: 3, name: 'Ear', colorId: 'fabric-1' },
] as PatternPiece[]

describe('useMaterialsToolController', () => {
  it('paints only the clicked piece when symmetric assignment is off', () => {
    const dispatchSoon = vi.fn()
    const { result } = renderHook(() => useMaterialsToolController(colors, pieces, dispatchSoon, false))
    act(() => result.current.setActiveColorId('fabric-1'))
    act(() => result.current.paint(1))
    expect(dispatchSoon).toHaveBeenCalledWith({
      type: 'replace-materials',
      fabrics: colors,
      pieces: [pieces[0], { ...pieces[1], colorId: 'fabric-1' }, pieces[2]],
    })
  })
})
```

- [ ] **Step 2: Run to verify failure**
Run: `npm --prefix app test -- --run useMaterialsToolController`
Expected: FAIL — dispatched `pieces` paint the whole template family (4th argument not forwarded yet).

- [ ] **Step 3: Implement the controller change** — full new content of `useMaterialsToolController.ts`:
```ts
import { useCallback, useState } from 'react'
import type { DocumentCommand } from '../../../hooks/useDocumentSession'
import type { FabricColor, PatternPiece } from '../../../types/project'
import { paintPiece } from '../../colors/fabricActions'

/** Owns the active paint brush and applies it to pieces in the 3D preview. */
export function useMaterialsToolController(colors: FabricColor[] | undefined, pieces: PatternPiece[] | undefined, dispatchSoon: (command: DocumentCommand) => void, symmetricAssignment = true) {
  const [activeColorId, setActiveColorId] = useState<string>()

  const paint = useCallback((pieceId: number) => {
    if (!activeColorId || !pieces || !colors) return
    const next = paintPiece(pieces, pieceId, activeColorId, symmetricAssignment)
    if (next.every((piece, index) => piece.colorId === pieces[index].colorId)) return
    dispatchSoon({ type: 'replace-materials', fabrics: colors, pieces: next })
  }, [activeColorId, colors, dispatchSoon, pieces, symmetricAssignment])

  return { activeColorId, setActiveColorId, paint }
}
```

- [ ] **Step 4: Run to verify pass**
Run: `npm --prefix app test -- --run useMaterialsToolController`
Expected: PASS.

- [ ] **Step 5: Write the failing UI test** — create `MaterialsTool.test.tsx`:
```tsx
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MaterialsToolInspector } from './MaterialsTool'
import type { FabricColor, PatternPiece } from '../../../types/project'

const colors: FabricColor[] = [{ id: 'fabric-1', name: 'Main', value: '#112233' }]
const pieces = [{ id: 1, displayId: 2, name: 'Front', faceIds: [0], colorId: 'fabric-1', rotation: 0 }] as PatternPiece[]

function renderInspector(overrides: Partial<Parameters<typeof MaterialsToolInspector>[0]> = {}) {
  return render(
    <MaterialsToolInspector
      colors={colors}
      pieces={pieces}
      activeColorId={undefined}
      onActivate={vi.fn()}
      dispatch={vi.fn()}
      dispatchSoon={vi.fn()}
      symmetricAssignment
      onToggleSymmetry={vi.fn()}
      {...overrides}
    />,
  )
}

describe('MaterialsToolInspector', () => {
  it('renders the symmetry switch reflecting document state', () => {
    renderInspector({ symmetricAssignment: false })
    expect(screen.getByRole('checkbox', { name: 'Symmetrical fabric assignment' })).not.toBeChecked()
  })

  it('reports toggle changes through onToggleSymmetry', () => {
    const onToggleSymmetry = vi.fn()
    renderInspector({ onToggleSymmetry })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Symmetrical fabric assignment' }))
    expect(onToggleSymmetry).toHaveBeenCalledWith(false)
  })
})
```

- [ ] **Step 6: Run to verify failure**
Run: `npm --prefix app test -- --run MaterialsTool`
Expected: FAIL — "Symmetrical fabric assignment" checkbox not found (props not implemented yet).

- [ ] **Step 7: Implement the UI** — in `MaterialsTool.tsx` replace `MaterialsToolInspector` with:
```tsx
export function MaterialsToolInspector({ colors, pieces, activeColorId, onActivate, dispatch, dispatchSoon, symmetricAssignment, onToggleSymmetry }: { colors: FabricColor[]; pieces: PatternPiece[]; activeColorId?: string; onActivate: (colorId?: string) => void; dispatch: (command: DocumentCommand) => void; dispatchSoon: (command: DocumentCommand) => void; symmetricAssignment?: boolean; onToggleSymmetry: (enabled: boolean) => void }) {
  const change = (colorId: string, changes: Partial<Pick<FabricColor, 'name' | 'value'>>) => dispatchSoon({ type: 'replace-materials', fabrics: colors.map((fabric) => fabric.id === colorId ? { ...fabric, ...changes } : fabric) })
  const remove = (colorId: string) => {
    const next = removeFabric(colors, pieces, colorId)
    if (activeColorId === colorId) onActivate(undefined)
    dispatch({ type: 'replace-materials', fabrics: next.colors, pieces: next.pattern })
  }
  return <>
    <ColorsEditor colors={colors} activeColorId={activeColorId} onActivate={onActivate} onAdd={() => dispatch({ type: 'replace-materials', fabrics: addFabric(colors) })} onChange={change} onRemove={remove} />
    <label className="fabric-symmetry">
      <input type="checkbox" aria-label="Symmetrical fabric assignment" checked={symmetricAssignment !== false} onChange={(event) => onToggleSymmetry(event.currentTarget.checked)} />
      Symmetrical fabric assignment
    </label>
  </>
}
```
(The `change`/`remove` closures and all imports stay exactly as they are today; only the signature and JSX return change. `MaterialsToolViewport` is untouched.)

- [ ] **Step 8: Wire it in `App.tsx`** — two one-line changes:
  - Line 665 (controller): `const materials = useMaterialsToolController(project?.materialPlan?.fabrics, project?.pieceSet?.pieces, dispatchSoon, project?.materialPlan?.symmetricAssignment !== false)`
  - Line 718 (inspector props): inside `<MaterialsToolInspector ... />` add `symmetricAssignment={activeProject.materialPlan!.symmetricAssignment}` and `onToggleSymmetry={(enabled) => dispatch({ type: 'set-material-symmetry', enabled })}`.

- [ ] **Step 9: Style + verify + commit**
Add to `App.css` after the fabric ruleset block (line ~96):
```css
.fabric-symmetry { margin-top:14px; display:flex; align-items:center; gap:8px; color:var(--muted); font:13px 'Manrope',sans-serif; }.fabric-symmetry input { accent-color:var(--coral); }
```
Run: `npm --prefix app test -- --run && npm --prefix app run lint && npm --prefix app run build`
Expected: full suite PASS, lint clean, build clean.
Commit:
```bash
git -C app add src/features/workbench/tools/useMaterialsToolController.ts src/features/workbench/tools/useMaterialsToolController.test.ts src/features/workbench/tools/MaterialsTool.tsx src/features/workbench/tools/MaterialsTool.test.tsx src/App.tsx src/App.css
git -C app commit -m "feat(colors): symmetrical fabric assignment toggle"
```

### Task 5: Round-trip verification + documentation notes

**Files:**
- Test: `app/src/persistence/normalizeProject.test.ts`
- Modify: `app/docs/FORMAT.md`
- Modify: `plushify-reference/colors-comparison.md` (Gap 3 status) — reference-repo doc, outside `app/`

**Interfaces:**
- Consumes: everything from Tasks 1–4. Produces proof that the flag survives the full export/import path (`createProjectArchive` serializes the whole document via `migrateDocument`, and import re-runs `normalizeProject`).

- [ ] **Step 1: Write the round-trip test** — append to `normalizeProject.test.ts`:
```ts
  it('round-trips symmetric assignment through a stored document', () => {
    const stored = { ...project, materialPlan: { fabrics: project.materialPlan.fabrics, symmetricAssignment: false } }
    const restored = normalizeProject(JSON.parse(JSON.stringify(toStoredDocument(stored))))
    expect(restored.materialPlan.symmetricAssignment).toBe(false)
  })
```
Add `import { toStoredDocument } from './migrateDocument'` at the top of the file (and extend the existing `import { normalizeMarkingData, normalizeProject } from './normalizeProject'` if needed).

- [ ] **Step 2: Run to verify pass**
Run: `npm --prefix app test -- --run normalizeProject`
Expected: PASS (Tasks 2–3 already made this work; the test locks it in).

- [ ] **Step 3: Document the schema addition** — in `app/docs/FORMAT.md`, in the schema-3 field table/section, add one line:
`materialPlan.symmetricAssignment — optional boolean, default true; when false paint-assign targets a single piece instead of the whole template family.`

- [ ] **Step 4: Update the reference report status** — in `plushify-reference/colors-comparison.md`, change the Gap 3 heading line to:
`### Gap 3 — No "Symmetrical fabric assignment" toggle — small (plan item 2c) — ✅ CLOSED by docs/color_implementing_plan.md Part 1`

- [ ] **Step 5: Verify + commit**
Run: `npm --prefix app test -- --run`
Expected: PASS.
```bash
git -C app add src/persistence/normalizeProject.test.ts docs/FORMAT.md
git -C app commit -m "test(colors): symmetric assignment round-trip, format docs"
```
(The `plushify-reference/colors-comparison.md` edit lives outside the `app/` repo; commit it from the outer repository if one is initialized there, otherwise leave as a working-tree edit.)

---

## Part 2 — Fur fields on the fabric record (data only, no UI, no rendering)


Fur fields are **optional** on `FabricColor` and follow the same "missing = defaults" rule as the symmetry flag. No UI in this part — Part 3 renders from them; a future `.plush` adapter would write them. Defaults mirror the reference free-tier values: pile length 0 cm, density 75 %, structure 0, bend 45°.

### Task 6: Optional `fur` settings on `FabricColor`

**Files:**
- Modify: `app/src/types/project.ts` (`FabricColor` interface, lines 32–36)
- Modify: `app/src/persistence/normalizeProject.ts` (line 12 materialPlan construction + new helpers)
- Test: `app/src/persistence/normalizeProject.test.ts`

**Interfaces:**
- Produces: `FabricColor.fur?: FabricFurSettings` with `interface FabricFurSettings { pileLengthCm: number; density: number; structure: number; bendDeg: number }` — Task 8's shader and Task 9's UI read this; a future `.plush` adapter writes it.
- Consumes: existing `normalizeProject` helpers (`finiteNumber`, `clamp`).

- [ ] **Step 1: Write the failing tests** — append inside `describe('normalizeProject schema-3 documents', ...)` in `normalizeProject.test.ts`:
```ts
  it('fills fur defaults on fabrics that lack them', () => {
    expect(normalizeProject(project).materialPlan.fabrics[0].fur).toEqual({ pileLengthCm: 0, density: 75, structure: 0, bendDeg: 45 })
  })

  it('preserves valid fur settings and clamps bad values', () => {
    const stored = { ...project, materialPlan: { fabrics: [{ ...project.materialPlan.fabrics[0], fur: { pileLengthCm: 1.2, density: 80, structure: 3, bendDeg: -10 } }], symmetricAssignment: true } }
    expect(normalizeProject(stored).materialPlan.fabrics[0].fur).toEqual({ pileLengthCm: 1.2, density: 80, structure: 2, bendDeg: 0 })
  })
```

- [ ] **Step 2: Run to verify failure**
Run: `npm --prefix app test -- --run normalizeProject`
Expected: FAIL — `fur` is `undefined` on the normalized fabric.

- [ ] **Step 3: Implement the types** — in `types/project.ts`:
```ts
/** Per-fabric fur simulation inputs. All fields have reference defaults when absent. */
export interface FabricFurSettings {
  /** Length of the longer fur strands in centimeters (0–1.6; reference free limit ~1.3). */
  pileLengthCm: number
  /** Percentage of longest strands rendered, 0–100. Default 75. */
  density: number
  /** Strand clumping, -2..2 (higher = clumped "wet" look). Default 0. */
  structure: number
  /** Bend angle of strands towards fur direction, 0–90 degrees. Default 45. */
  bendDeg: number
}
```
and extend the fabric record:
```ts
export interface FabricColor {
  id: string
  name: string
  value: string
  /** Optional fur simulation settings; missing = FabricFurSettings defaults. */
  fur?: FabricFurSettings
}
```

- [ ] **Step 4: Implement normalization** — in `normalizeProject.ts` change the materialPlan construction (line 12) to:
```ts
materialPlan: { fabrics: materialPlan.fabrics.map(normalizeFur), symmetricAssignment: materialPlan.symmetricAssignment !== false },
```
and add below the other small helpers (bottom of the file):
```ts
export function normalizeFur(fabric: FabricColor): FabricColor {
  if (!fabric.fur) return fabric
  const fur = fabric.fur
  return { ...fabric, fur: {
    pileLengthCm: clamp(nonNegativeNumber(fur.pileLengthCm) ?? 0, 0, 1.6),
    density: clamp(finiteNumber(fur.density) ?? 75, 0, 100),
    structure: clamp(finiteNumber(fur.structure) ?? 0, -2, 2),
    bendDeg: clamp(finiteNumber(fur.bendDeg) ?? 45, 0, 90),
  } }
}
```
(If `FabricColor` is not yet imported in the type-import line at the top of `normalizeProject.ts`, add it.)

- [ ] **Step 5: Run to verify pass**
Run: `npm --prefix app test -- --run normalizeProject types`
Expected: PASS.

- [ ] **Step 6: Commit**
```bash
git -C app add src/types/project.ts src/persistence/normalizeProject.ts src/persistence/normalizeProject.test.ts
git -C app commit -m "feat(colors): optional fur settings on fabric records"
```

## Part 3 — Fur preview MVP (gated, only after Parts 1–2)

**Gate:** implement only on explicit go-ahead. Everything in this part is behind the `VITE_FUR_PREVIEW` env flag (`import.meta.env.VITE_FUR_PREVIEW === '1'`): no flag → zero UI, zero rendering change, pixel-identical app.

**MVP semantics** (deliberate ceiling, `ponytail:` documented in code): a duplicated "shell" mesh displaced along flat per-face normals. Pile length drives silhouette height. Density/structure/bend are **stored and editable but only bend is not yet visual**; density/structure have no MVP effect (would need strand alpha/noise shaders). Shell color = first fabric with pile > 0 (one flat color; per-piece shells are a later slice). Interprets the reference's "Cut Into Fur" absence as fine.

### Task 7: Fur settings sliders in `ColorsEditor` (behind flag)

**Files:**
- Modify: `app/src/features/colors/ColorsEditor.tsx` (props interface lines 4–11, row JSX lines 32–40)
- Modify: `app/src/features/workbench/tools/MaterialsTool.tsx` (inspector signature + pass-through)
- Modify: `app/src/App.tsx` (line 718: pass `furEditing` — same caveat as Task 4 Step 8)
- Modify: `app/src/App.css` (append fur styles next to the Task 4 styles)
- Test: `app/src/features/colors/ColorsEditor.test.tsx`

**Interfaces:**
- Consumes: `FabricColor.fur?: FabricFurSettings` from Task 6.
- Produces: `ColorsEditor` prop `furEditing?: boolean`; widened `onChange: (colorId: string, changes: Partial<Omit<FabricColor, 'id'>>) => void`. `MaterialsToolInspector` gains `furEditing?: boolean`. Task 9's flag turns all of it on.

- [ ] **Step 1: Write the failing tests** — append inside `describe('ColorsEditor', ...)` in `ColorsEditor.test.tsx`:
```tsx
  it('hides fur sliders unless fur editing is enabled', () => {
    render(<ColorsEditor colors={colors} onActivate={vi.fn()} onChange={vi.fn()} onAdd={vi.fn()} onRemove={vi.fn()} />)
    expect(screen.queryByRole('slider', { name: 'Pile length' })).toBeNull()
  })

  it('shows reference-default fur values and edits pile length', async () => {
    const onChange = vi.fn()
    render(<ColorsEditor colors={colors} onActivate={vi.fn()} onChange={onChange} onAdd={vi.fn()} onRemove={vi.fn()} furEditing />)
    const slider = screen.getByRole('slider', { name: 'Pile length' })
    expect(slider).toHaveValue('0') // reference default: pile 0cm, density 75, structure 0, bend 45
    fireEvent.input(slider, { target: { value: '0.5' } })
    expect(onChange).toHaveBeenCalledWith('fabric-1', { fur: { pileLengthCm: 0.5, density: 75, structure: 0, bendDeg: 45 } })
  })
```
Add `fireEvent` to the existing `@testing-library/react` import.

- [ ] **Step 2: Run to verify failure**
Run: `npm --prefix app test -- --run ColorsEditor`
Expected: FAIL — first test passes vacuously only if the slider never renders; second test fails (slider not found).

- [ ] **Step 3: Implement** — in `ColorsEditor.tsx`:
  1. Imports and module constants (top of file, after imports):
```ts
import type { FabricColor, FabricFurSettings } from '../../types/project'

/** Reference free-tier defaults (fabrics.md §4). Also the display fallback when a fabric has no fur yet. */
export const DEFAULT_FUR_SETTINGS: FabricFurSettings = { pileLengthCm: 0, density: 75, structure: 0, bendDeg: 45 }

const FUR_SLIDERS: Array<[label: string, key: keyof FabricFurSettings, min: number, max: number, step: number, format: (value: number) => string]> = [
  ['Pile length', 'pileLengthCm', 0, 1.6, 0.1, (value) => `${value}cm`],
  ['Density', 'density', 0, 100, 1, (value) => `${value}%`],
  ['Structure', 'structure', -2, 2, 0.1, (value) => `${value}`],
  ['Bend', 'bendDeg', 0, 90, 1, (value) => `${value}°`],
]
```
  2. Widen the props: `onChange: (colorId: string, changes: Partial<Omit<FabricColor, 'id'>>) => void` and add `furEditing?: boolean`.
  3. Inside the row `<article ...>` JSX, after the `<button className="fabric-remove" ...>` line, append:
```tsx
        {furEditing && (() => { const fur = fabric.fur ?? DEFAULT_FUR_SETTINGS; return <div className="fabric-fur">
          {FUR_SLIDERS.map(([label, key, min, max, step, format]) => (
            <label key={key} className="fabric-fur-row">
              <span>{label}</span>
              <input type="range" min={min} max={max} step={step} value={fur[key]} aria-label={label}
                onInput={(event) => onChange(fabric.id, { fur: { ...fur, [key]: Number(event.currentTarget.value) } })} />
              <output>{format(fur[key])}</output>
            </label>
          ))}
        </div> })()}
```
(If `tsc -b` rejects the computed-key spread, add `as FabricFurSettings` after the object literal.)

- [ ] **Step 4: Run to verify pass**
Run: `npm --prefix app test -- --run ColorsEditor fabricActions`
Expected: PASS.

- [ ] **Step 5: Pass the flag through + style + commit**
  - In `MaterialsTool.tsx`, add `furEditing?: boolean` to `MaterialsToolInspector`'s props (same inline type style as Task 4) and pass `furEditing={furEditing}` to `<ColorsEditor ... />`.
  - In `App.tsx` line 718, add to `<MaterialsToolInspector ... />`: `furEditing={FUR_PREVIEW_ENABLED}` with the import `import { FUR_PREVIEW_ENABLED } from './features/preview/furShell'` (module created in Task 8 — if executing in order, Task 7's commit comes after Task 8; otherwise create a temporary local `const FUR_PREVIEW_ENABLED = import.meta.env.VITE_FUR_PREVIEW === '1'` in App.tsx and let Task 9 Step 2 replace it).
  - Add to `App.css` next to the Task 4 styles:
```css
.fabric-fur { grid-column:1/-1; display:grid; gap:6px; padding:8px 6px 2px; border-top:1px solid var(--line); }.fabric-fur-row { display:grid; grid-template-columns:70px 1fr 44px; align-items:center; gap:8px; color:var(--muted); font:10px 'DM Mono',monospace; text-transform:uppercase; }.fabric-fur-row input[type=range] { width:100%; accent-color:var(--coral); }.fabric-fur-row output { text-align:right; }
```
  - Run: `npm --prefix app test -- --run && npm --prefix app run lint && npm --prefix app run build`
  Expected: all green.
  - Commit:
```bash
git -C app add src/features/colors/ColorsEditor.tsx src/features/colors/ColorsEditor.test.tsx src/features/workbench/tools/MaterialsTool.tsx src/App.tsx src/App.css
git -C app commit -m "feat(colors): fur settings sliders behind fur preview flag"
```

### Task 8: Fur shell prototype (`features/preview/furShell.ts` + Preview integration)

**Files:**
- Create: `app/src/features/preview/furShell.ts`
- Create: `app/src/features/preview/furShell.test.ts`
- Modify: `app/src/App.tsx` (`Model` component — compute optional `furShell` geometry next to `fabricValues`, ~line 133; render + `Model`/`Preview` prop threading)

**Interfaces:**
- Consumes: `FabricColor.fur` from Task 6; `ProjectModel` (`vertices`, `faces`).
- Produces: `createFurShell(model: ProjectModel, pileLengthCm: number, modelToPhysicalScale: number): BufferGeometry` and `shouldRenderFurShell(fabrics: FabricColor[] | undefined): boolean` — Task 9 uses none of these directly but the Preview integration does.
- Also produces: `export const FUR_PREVIEW_ENABLED = import.meta.env.VITE_FUR_PREVIEW === '1'` (single flag read point).

- [ ] **Step 1: Write the failing test** — create `furShell.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { createFurShell, shouldRenderFurShell } from './furShell'
import type { FabricColor, ProjectModel } from '../../types/project'

const model: ProjectModel = {
  vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
  uvs: [[0, 0], [1, 0], [0, 1]],
  faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 }],
  originalSize: [1, 1, 1],
}
const fabrics: FabricColor[] = [
  { id: 'a', name: 'A', value: '#112233', fur: { pileLengthCm: 0, density: 75, structure: 0, bendDeg: 45 } },
  { id: 'b', name: 'B', value: '#abcdef', fur: { pileLengthCm: 1.2, density: 75, structure: 0, bendDeg: 45 } },
]

describe('shouldRenderFurShell', () => {
  it('is false without fabrics, without fur, and at pile length 0', () => {
    expect(shouldRenderFurShell(undefined)).toBe(false)
    expect(shouldRenderFurShell([{ id: 'a', name: 'A', value: '#112233' }])).toBe(false)
    expect(shouldRenderFurShell(fabrics)).toBe(false) // first fabric has pile 0
  })

  it('is true when any fabric has pile length above zero', () => {
    expect(shouldRenderFurShell([fabrics[1]])).toBe(true)
  })
})

describe('createFurShell', () => {
  it('duplicates the triangle once and offsets shell vertices along the face normal', () => {
    const shell = createFurShell(model, 1, 1) // 1 cm pile, 1 model unit = 1 cm
    shell.computeBoundingSphere()
    const positions = shell.getAttribute('position')
    expect(positions.count).toBe(6) // original 3 + shell 3 (single face)
    const centerZ = (positions.getZ(3) + positions.getZ(4) + positions.getZ(5)) / 3
    expect(centerZ).toBeCloseTo(1, 5) // (b-a)×(c-a) = +Z; offset = 1cm / scale
  })

  it('scales the offset by modelToPhysicalScale', () => {
    const shell = createFurShell(model, 1, 0.5)
    shell.computeBoundingSphere()
    const positions = shell.getAttribute('position')
    expect((positions.getZ(3) + positions.getZ(4) + positions.getZ(5)) / 3).toBeCloseTo(0.5, 5)
  })
})
```

- [ ] **Step 2: Run to verify failure**
Run: `npm --prefix app test -- --run furShell`
Expected: FAIL — module does not exist.

- [ ] **Step 3: Implement `furShell.ts`**:
```ts
import { BufferAttribute, BufferGeometry, Vector3 } from 'three'
import type { FabricColor, ProjectModel } from '../../types/project'

/** Fur preview is experimental and only mounted when VITE_FUR_PREVIEW=1. */
export const FUR_PREVIEW_ENABLED = import.meta.env.VITE_FUR_PREVIEW === '1'

// ponytail: flat per-face normals + single shell layer. Upgrade path: N shells with vertex normal
// interpolation + noise/alpha (density, structure), per-piece shells colored by piece.colorId.
export function createFurShell(model: ProjectModel, pileLengthCm: number, modelToPhysicalScale: number): BufferGeometry {
  const positions: number[] = []
  for (const face of model.faces) {
    const [a, b, c] = face.vertices
    const va = new Vector3(...model.vertices[a]), vb = new Vector3(...model.vertices[b]), vc = new Vector3(...model.vertices[c])
    const normal = vb.clone().sub(va).cross(vc.clone().sub(va)).normalize()
    positions.push(va.x, va.y, va.z, vb.x, vb.y, vb.z, vc.x, vc.y, vc.z)
    for (const v of [va, vb, vc]) {
      const displaced = v.clone().addScaledVector(normal, pileLengthCm / Math.max(modelToPhysicalScale, 1e-6))
      positions.push(displaced.x, displaced.y, displaced.z)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  return geometry
}

/** Fur silhouette shows whenever any fabric specifies a pile length above zero. */
export function shouldRenderFurShell(fabrics: FabricColor[] | undefined): boolean {
  return Boolean(fabrics?.some((fabric) => (fabric.fur?.pileLengthCm ?? 0) > 0))
}
```

- [ ] **Step 4: Run to verify pass**
Run: `npm --prefix app test -- --run furShell`
Expected: PASS.

- [ ] **Step 5: Commit**
```bash
git -C app add src/features/preview/furShell.ts src/features/preview/furShell.test.ts
git -C app commit -m "feat(preview): fur shell geometry prototype behind fur preview flag"
```

### Task 9: Preview integration (flag-gated) + docs + manual verification

**Files:**
- Modify: `app/src/App.tsx` — `Model` component (fur shell render, ~line 133 area), `Preview` prop threading, Color-tool viewport (line 152)
- Modify: `app/docs/FORMAT.md`
- Modify: `plushify-reference/colors-comparison.md` (Gap 4/5 status)

**Interfaces:**
- Consumes: `FUR_PREVIEW_ENABLED`, `createFurShell`, `shouldRenderFurShell` from Task 8; `fur` fields from Task 6; `furEditing` UI from Task 7.
- Produces: `Model`/`Preview` optional prop `modelToPhysicalScale?: number`. Fur renders **only** where that prop is supplied (the Color tool — same scoping as Plushify, whose fur lives in the Fabrics tab).

- [ ] **Step 1: Thread the scale prop** — in `App.tsx`:
  - Add `modelToPhysicalScale` to `Preview`'s props (type `modelToPhysicalScale?: number`) and forward it into the `<Model ... />` call inside `Preview`.
  - Add `modelToPhysicalScale` to `Model`'s props (same type).

- [ ] **Step 2: Render the shell in `Model`** — inside the `Model` component, after the `fabricValues` memo (~line 133), add:
```tsx
  const furActive = FUR_PREVIEW_ENABLED && !neutralColor && !seamEdges && shouldRenderFurShell(fabrics)
  const furShell = useMemo(() => {
    if (!furActive || !modelToPhysicalScale) return undefined
    const source = fabrics!.find((fabric) => (fabric.fur?.pileLengthCm ?? 0) > 0)!
    return createFurShell(model, source.fur!.pileLengthCm, modelToPhysicalScale)
  }, [fabrics, furActive, model, modelToPhysicalScale])
  const furColor = fabrics?.find((fabric) => (fabric.fur?.pileLengthCm ?? 0) > 0)?.value ?? '#de543b'
```
Add the import: `import { createFurShell, FUR_PREVIEW_ENABLED, shouldRenderFurShell } from './features/preview/furShell'`.
Extend the existing geometry-dispose effect pattern (next to the `seamGeometry` dispose effect, ~line 149):
```tsx
  useEffect(() => () => { furShell?.dispose() }, [furShell])
```
And inside the `<group>`, directly after the base `</mesh>` (line 165):
```tsx
    {furShell && <mesh geometry={furShell} raycast={() => null}><meshBasicMaterial color={furColor} transparent opacity={0.35} depthWrite={false} toneMapped={false} fog={false} side={DoubleSide} /></mesh>}
```
(`DoubleSide` is already imported in App.tsx for the base material.)

- [ ] **Step 3: Supply the scale in the Color tool only** — in `App.tsx` line 152 (the `Color:` viewport entry) add to `<MaterialsToolViewport ... />`:
```tsx
modelToPhysicalScale={activeProject.sourceMesh.modelToPhysicalScale}
```
and add the same prop to `MaterialsToolViewport` in `MaterialsTool.tsx` (`MaterialsPreviewProps` gets `modelToPhysicalScale?: number`, forwarded into `<Preview ... />`).

- [ ] **Step 4: Automated verification**
Run: `npm --prefix app test -- --run && npm --prefix app run lint && npm --prefix app run build`
Expected: all green. (jsdom cannot run WebGL — rendering is covered by the manual checklist; the math is covered by `furShell.test.ts`.)

- [ ] **Step 5: Manual verification (flag on)** — start with the flag:
```cmd
cmd /c "set VITE_FUR_PREVIEW=1&& npm --prefix app run dev"
```
1. Open a project → **Color** tool → set **Pile length** to `0.5cm` on a fabric → a translucent shell puffs out of the silhouette; `1.6cm` is clearly bigger; `0cm` removes it.
2. Toggle **Symmetrical fabric assignment** off → painting one piece recolors only that piece (shell stays one flat color — known MVP ceiling, documented in `furShell.ts`).
3. Visit **Pattern**, **Seams**, **Size** tools → no shell anywhere (scale prop only supplied in Color).
4. Restart dev server **without** the flag → no sliders, no shell; app identical to before.

- [ ] **Step 6: Docs + status updates**
  - `app/docs/FORMAT.md`, schema-3 section, add: `materialPlan.fabrics[].fur — optional { pileLengthCm, density, structure, bendDeg }; fur preview renders only with VITE_FUR_PREVIEW=1 and only in the Color tool.`
  - `plushify-reference/colors-comparison.md`: mark Gap 5 heading `— ✅ data layer closed (docs/color_implementing_plan.md Part 2)` and Gap 4 heading `— 🟡 MVP behind VITE_FUR_PREVIEW flag (Part 3); full fur shader remains a documented ceiling`.

- [ ] **Step 7: Commit**
```bash
git -C app add src/App.tsx src/features/workbench/tools/MaterialsTool.tsx docs/FORMAT.md
git -C app commit -m "feat(preview): flag-gated fur preview in the Color tool"
```

---

## Full verification checklist (after the last task)

- [ ] `npm --prefix app test -- --run` — entire suite green
- [ ] `npm --prefix app run lint` — clean
- [ ] `npm --prefix app run build` — clean
- [ ] Manual: symmetry toggle paints one piece vs. whole family (Color tool)
- [ ] Manual: toggle state survives save → close → reopen (IndexedDB) and `.riverify` export → import
- [ ] Manual: fur preview on/off parity without the flag (Task 9 Step 5.4)

## Rollback notes

- Every new field is optional and defaulted — reverting any task's commit leaves old documents valid; `normalizeProject` recomputes defaults on load.
- Part 3 touches only additive render paths guarded by `FUR_PREVIEW_ENABLED`; removing the flag guard is not required for rollback, deleting the `furShell` usage in `Model` is enough.

*Plan written 2026-09-04 against `app/` working tree (single `initial` commit + uncommitted edits). Line numbers cite the tree as of that date.*








---
