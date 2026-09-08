# Plan 02 — Session History, Save Status & Navigation Guards

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every document edit undoable/redoable across all tools, show the user a live save state, and guard against losing unsaved work when switching tools or leaving the editor.

**Architecture:** The existing `useDocumentSession` hook (`app/src/hooks/useDocumentSession.ts`, 85 lines) already funnels every mutation through `DocumentCommand` into `executeDocumentCommand`, which is **pure and structurally immutable** (changed slices are new objects; untouched slices — including the big mesh — are shared by reference and never mutated). That makes reference-snapshot history free: an undo stack is just an array of previous document objects. Rapid successive commands (e.g. a slider drag issuing many `dispatchSoon`) are coalesced into one undo step with a 400 ms burst window that mirrors the existing 180 ms save debounce. Save state is derived from the same timer/queue the hook already owns.

**Tech Stack:** React 19 (hooks/state/refs), vitest. No new dependencies.

**Spec:** See `2026-09-08-qol-index.md` coverage rows 2, 5, 7.

## Global Constraints (inherited from index; deltas for this plan)

- Do NOT change `DocumentCommand` or `executeDocumentCommand` signatures — other modules (`MaterialsTool`, controllers) build commands against them.
- The Cutter's own draft history (`useCutToolController`) is untouched and layered on top; document-level undo covers cut **apply/reset** and everything in the other six tools.
- `useDocumentSession`'s return gains fields only — existing callers (`App.tsx:725`) destructure `document, dispatch, dispatchSoon` and keep working.
- Persistence writes must stay ordered and debounced exactly as today; the only additions are history bookkeeping and save-state bookkeeping.

## File Structure

- Create `app/src/hooks/historyStack.ts` + `historyStack.test.ts` — bounded-stack helper (pure, tested).
- Modify `app/src/hooks/useDocumentSession.ts` — add undo/redo/canUndo/canRedo/saveState/isDirty (full file replacement given in Task 2).
- Create `app/src/features/layout/SaveStatus.tsx` — small indicator component.
- Create `app/src/hooks/useUnsavedChangesGuard.ts` — beforeunload + in-app navigation interception.
- Modify `app/src/App.tsx` — Editor: pull new session fields, render `SaveStatus`, mount undo/redo buttons + `Ctrl/Cmd+Z`/`Shift+Cmd+Z`, wire `useUnsavedChangesGuard`, gate `chooseTool`.
- Modify `app/src/App.css` — save-status, undo/redo chip styles.

---
### Task 1: Bounded history stack helper

**Files:**
- Create: `app/src/hooks/historyStack.ts`, `app/src/hooks/historyStack.test.ts`

**Interfaces:**
- Produces: `MAX_HISTORY = 50` (number), `pushHistory<T>(stack: readonly T[], entry: T): T[]` — appends `entry`, dropping the oldest when at capacity; never mutates input.

- [ ] **Step 1: Write the failing test**

Create `app/src/hooks/historyStack.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { MAX_HISTORY, pushHistory } from './historyStack'

describe('pushHistory', () => {
  it('appends entries in order', () => {
    expect(pushHistory([], 'a')).toEqual(['a'])
    expect(pushHistory(['a'], 'b')).toEqual(['a', 'b'])
  })
  it('never mutates the input stack', () => {
    const stack = ['a', 'b']
    pushHistory(stack, 'c')
    expect(stack).toEqual(['a', 'b'])
  })
  it('drops the oldest entry when at capacity', () => {
    const full = Array.from({ length: MAX_HISTORY }, (_, index) => `s${index}`)
    const next = pushHistory(full, 'new')
    expect(next).toHaveLength(MAX_HISTORY)
    expect(next[0]).toBe('s1')
    expect(next[MAX_HISTORY - 1]).toBe('new')
  })
})
```

- [ ] **Step 2: Run to verify it fails**

Run: `npm --prefix app test -- --run src/hooks/historyStack.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

Create `app/src/hooks/historyStack.ts`:

```ts
/** Maximum document states kept on the undo stack. */
export const MAX_HISTORY = 50

/** Appends `entry`, dropping the oldest entry when the stack is at capacity. Immutable. */
export function pushHistory<T>(stack: readonly T[], entry: T): T[] {
  return [...stack.slice(-(MAX_HISTORY - 1)), entry]
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `npm --prefix app test -- --run src/hooks/historyStack.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add app/src/hooks/historyStack.ts app/src/hooks/historyStack.test.ts
git commit -m "feat: bounded immutable history stack helper"
```

### Task 2: Undo/redo + save state inside `useDocumentSession`

**Files:**
- Create: `app/src/hooks/useDocumentSession.test.ts`
- Modify: `app/src/hooks/useDocumentSession.ts` — full replacement of the hook internals (the file is 85 lines today; the new version is ~185 lines). `DocumentCommand` and `executeDocumentCommand` stay byte-identical.

**Interfaces:**
- Produces (new return fields): `undo(): void`, `redo(): void`, `canUndo: boolean`, `canRedo: boolean`, `saveState: 'saving' | 'saved' | 'dirty'`, `isDirty: boolean`.
- Consumes: `pushHistory`, `MAX_HISTORY` from `./historyStack` (Task 1).

- [ ] **Step 1: Write the failing hook test**

Create `app/src/hooks/useDocumentSession.test.ts`:

```ts
import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StudioDocument } from '../types/project'

const saved = vi.fn()
vi.mock('../persistence/database', () => ({
  getProject: vi.fn(async () => ({} as StudioDocument)),
  saveProject: (...args: unknown[]) => saved(...args),
}))

import { useDocumentSession } from './useDocumentSession'

function baseDocument(): StudioDocument {
  return {
    id: 'p1', name: 'Doc', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    thumbnail: undefined, importNotice: undefined,
  } as unknown as StudioDocument
}

async function setup() {
  const { getProject } = await import('../persistence/database')
  vi.mocked(getProject).mockResolvedValue(baseDocument())
  const rendered = renderHook(() => useDocumentSession('p1'))
  await waitFor(() => expect(rendered.result.current.document?.name).toBe('Doc'))
  return rendered
}

describe('useDocumentSession', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('reports saved once the loaded document is the last persisted one', async () => {
    const { result } = await setup()
    expect(result.current.saveState).toBe('saved')
    expect(result.current.isDirty).toBe(false)
  })

  it('can undo and redo a rename command', async () => {
    const { result } = await setup()
    act(() => result.current.dispatch({ type: 'rename-document', name: 'Renamed' }))
    expect(result.current.document?.name).toBe('Renamed')
    expect(result.current.canUndo).toBe(true)
    act(() => result.current.undo())
    expect(result.current.document?.name).toBe('Doc')
    expect(result.current.canRedo).toBe(true)
    act(() => result.current.redo())
    expect(result.current.document?.name).toBe('Renamed')
  })

  it('persists on every committed change and returns to saved', async () => {
    const { result } = await setup()
    act(() => result.current.dispatch({ type: 'rename-document', name: 'Renamed' }))
    await waitFor(() => expect(saved).toHaveBeenCalled())
    await waitFor(() => expect(result.current.saveState).toBe('saved'))
    expect(result.current.isDirty).toBe(false)
  })

  it('coalesces rapid deferred edits into one undo step', async () => {
    const { result } = await setup()
    act(() => { result.current.dispatchSoon({ type: 'rename-document', name: 'A' }) })
    act(() => { result.current.dispatchSoon({ type: 'rename-document', name: 'B' }) })
    act(() => { result.current.dispatchSoon({ type: 'rename-document', name: 'C' }) })
    expect(result.current.document?.name).toBe('C')
    act(() => result.current.undo())
    // The whole burst (A, B, C) reverts in one step back to the loaded document.
    expect(result.current.document?.name).toBe('Doc')
    expect(result.current.canRedo).toBe(true)
  })
})
```

- [ ] **Step 2: Run to verify it fails**

Run: `npm --prefix app test -- --run src/hooks/useDocumentSession.test.ts`
Expected: FAIL — the new return fields do not exist yet (`saveState`/`canUndo` are `undefined`).

- [ ] **Step 3: Replace the hook implementation**

Replace the ENTIRE contents of `app/src/hooks/useDocumentSession.ts` with the two parts below (Part A then Part B, concatenated). Do NOT change `DocumentCommand` or `executeDocumentCommand`; keep them exactly as they are today (only the hook body below replaces the current hook body).

**Part A — imports, helpers, load effect, persist:**

```ts
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { getProject, saveProject } from '../persistence/database'
import type { CoordinateFrame, DecorationAsset, DecorationElement, FabricColor, PatternPiece, ProductionProfile, ProjectModel, StudioDocument } from '../types/project'
import { pushHistory } from './historyStack'

// …existing DocumentCommand type, unchanged…
// …existing executeDocumentCommand function, unchanged…

export type SaveState = 'saving' | 'saved' | 'dirty'

const SAVE_DEBOUNCE_MS = 180
const HISTORY_BURST_MS = 400

export function useDocumentSession(documentId?: string) {
  const [document, setDocument] = useState<StudioDocument | null | undefined>()
  const documentRef = useRef<StudioDocument | null | undefined>(undefined)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const pendingSave = useRef<StudioDocument | undefined>(undefined)
  const saveQueue = useRef(Promise.resolve())
  const writesInFlight = useRef(0)
  const lastPersisted = useRef<StudioDocument | undefined>(undefined)
  const burstTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const burstOpen = useRef(false)
  const past = useRef<StudioDocument[]>([])
  const future = useRef<StudioDocument[]>([])
  const [, bump] = useReducer((count: number) => count + 1, 0)
  const [saveState, setSaveState] = useState<SaveState>('saved')

  function commit(next: StudioDocument) {
    documentRef.current = next
    setDocument(next)
  }

  function reflectSaveState() {
    setSaveState(writesInFlight.current > 0 || saveTimer.current !== undefined || pendingSave.current !== undefined
      ? 'saving'
      : lastPersisted.current === documentRef.current ? 'saved' : 'dirty')
  }

  useEffect(() => {
    setDocument(undefined)
    documentRef.current = undefined
    lastPersisted.current = undefined
    writesInFlight.current = 0
    pendingSave.current = undefined
    past.current = []
    future.current = []
    burstOpen.current = false
    if (saveTimer.current) clearTimeout(saveTimer.current)
    if (burstTimer.current) clearTimeout(burstTimer.current)
    setSaveState('saved')
    if (documentId) void getProject(documentId).then((value) => {
      documentRef.current = value ?? null
      lastPersisted.current = value
      setDocument(value ?? null)
      bump()
    })
  }, [documentId])

  const persist = useCallback((next: StudioDocument) => {
    writesInFlight.current += 1
    setSaveState('saving')
    saveQueue.current = saveQueue.current.then(async () => {
      try { await saveProject(next); lastPersisted.current = next }
      catch { /* a failed write surfaces as the dirty state below */ }
      finally { writesInFlight.current -= 1 }
    })
    void saveQueue.current.then(() => reflectSaveState())
  }, [])
```

**Part B — apply, undo, redo, cleanup, return:**

```ts
  const apply = useCallback((command: DocumentCommand, deferred = false) => {
    const current = documentRef.current
    if (!current) return
    if (!burstOpen.current) {
      burstOpen.current = true
      past.current = pushHistory(past.current, current)
      future.current = []
      bump()
    }
    if (burstTimer.current) clearTimeout(burstTimer.current)
    burstTimer.current = setTimeout(() => { burstOpen.current = false }, HISTORY_BURST_MS)
    const next = executeDocumentCommand(current, command)
    commit(next)
    if (deferred) {
      pendingSave.current = next
      if (saveTimer.current) clearTimeout(saveTimer.current)
      saveTimer.current = setTimeout(() => {
        saveTimer.current = undefined
        const latest = pendingSave.current
        pendingSave.current = undefined
        if (latest) persist(latest)
      }, SAVE_DEBOUNCE_MS)
      setSaveState('saving')
    } else {
      pendingSave.current = undefined
      if (saveTimer.current) { clearTimeout(saveTimer.current); saveTimer.current = undefined }
      persist(next)
    }
  }, [persist])

  function cancelPendingWrites() {
    if (burstTimer.current) { clearTimeout(burstTimer.current); burstTimer.current = undefined }
    if (saveTimer.current) { clearTimeout(saveTimer.current); saveTimer.current = undefined }
    pendingSave.current = undefined
    burstOpen.current = false
  }

  const undo = useCallback(() => {
    const current = documentRef.current
    const prev = past.current[past.current.length - 1]
    if (!current || !prev) return
    cancelPendingWrites()
    past.current = past.current.slice(0, -1)
    future.current = pushHistory(future.current, current)
    commit(prev)
    persist(prev)
    bump()
  }, [persist])

  const redo = useCallback(() => {
    const current = documentRef.current
    const next = future.current[future.current.length - 1]
    if (!current || !next) return
    cancelPendingWrites()
    future.current = future.current.slice(0, -1)
    past.current = pushHistory(past.current, current)
    commit(next)
    persist(next)
    bump()
  }, [persist])

  useEffect(() => () => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    if (burstTimer.current) clearTimeout(burstTimer.current)
    const latest = pendingSave.current
    if (latest) saveQueue.current = saveQueue.current.then(() => saveProject(latest))
  }, [])

  return {
    document,
    dispatch: useCallback((command: DocumentCommand) => apply(command), [apply]),
    dispatchSoon: useCallback((command: DocumentCommand) => apply(command, true), [apply]),
    undo,
    redo,
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
    saveState,
    isDirty: saveState !== 'saved',
  }
}
```

Remove the now-superseded original `enqueue`/`enqueueSoon`/`apply` bodies — everything is replaced by the code above. TypeScript will flag any leftover reference to a removed local.

- [ ] **Step 4: Run the hook tests**

Run: `npm --prefix app test -- --run src/hooks/useDocumentSession.test.ts src/hooks/historyStack.test.ts`
Expected: PASS. If the coalescing test is flaky (real 400 ms timers), wrap the three `dispatchSoon` calls plus the `undo` in a single `act` and assert on the resulting names as written — the burst window guarantees they collapse into one step.

- [ ] **Step 5: Verify existing callers still build**

Run: `npm --prefix app test -- --run && npm --prefix app run lint && npm --prefix app run build`
Expected: all existing suites pass (the new fields are additive); lint/build clean. `useCutToolController` and the tool inspectors keep compiling untouched.

- [ ] **Step 6: Commit**

```bash
git add app/src/hooks/historyStack.ts app/src/hooks/historyStack.test.ts app/src/hooks/useDocumentSession.ts app/src/hooks/useDocumentSession.test.ts
git commit -m "feat: document-level undo/redo and save state in the session hook"
```

### Task 3: Save-status indicator

**Files:**
- Create: `app/src/features/layout/SaveStatus.tsx`
- Modify: `app/src/App.tsx` — Editor render
- Modify: `app/src/App.css`

**Interfaces:**
- Consumes: `SaveState` type from `../../hooks/useDocumentSession`.
- Produces: `SaveStatus({ state }: { state: SaveState })` — renders an `aria-live` chip; later tasks reuse it.

- [ ] **Step 1: Implement the component**

Create `app/src/features/layout/SaveStatus.tsx`:

```tsx
import type { SaveState } from '../../hooks/useDocumentSession'

const LABELS: Record<SaveState, string> = {
  saving: 'Saving…',
  saved: 'Saved',
  dirty: 'Unsaved changes',
}

export function SaveStatus({ state }: { state: SaveState }) {
  return <span className={`save-status save-status-${state}`} role="status" aria-live="polite">{LABELS[state]}</span>
}
```

- [ ] **Step 2: Wire it into the Editor**

In `app/src/App.tsx`:
- add import: `import { SaveStatus } from './features/layout/SaveStatus'`
- extend the session destructure at line 725: `const { document: project, dispatch, dispatchSoon, undo, redo, canUndo, canRedo, saveState } = useDocumentSession(documentId)`
- In the Editor's returned JSX (line 793), render the chip as an overlay sibling of `<WorkbenchLayout>` (only for the non-print view so it never covers the printed sheet):

```tsx
{!printView && <div className="editor-hud" aria-hidden={false}>
  <SaveStatus state={saveState} />
</div>}
```

Place it directly inside the fragment next to `<WorkbenchLayout … />`.

- [ ] **Step 3: Style the chip**

Append to `app/src/App.css`:

```css
.editor-hud { position:fixed; top:14px; right:18px; z-index:40; display:flex; gap:8px; align-items:center; }
.save-status { font:700 10px 'DM Mono',monospace; text-transform:uppercase; letter-spacing:.08em; padding:4px 9px; border-radius:999px; background:#1c2824; border:1px solid #3b5049; color:#aebcb7; }
.save-status-saved { color:#72b8aa; }
.save-status-saving { color:#e6c36a; }
.save-status-dirty { color:#ff9a7a; }
```

- [ ] **Step 4: Verify**

Run: `npm --prefix app test -- --run && npm --prefix app run lint && npm --prefix app run build`
Expected: green. Manual: open a project, watch the chip read "Saved"; drag a fur slider (Color tool) and watch it flip to "Saving…" then back to "Saved" ~200 ms after the drag stops.

- [ ] **Step 5: Commit**

```bash
git add app/src/features/layout/SaveStatus.tsx app/src/App.tsx app/src/App.css
git commit -m "feat: show live save state in the editor"
```

### Task 4: Undo/redo buttons + keyboard in the editor

**Files:**
- Modify: `app/src/App.tsx` — Editor: HUD buttons and key handler
- Modify: `app/src/App.css`

**Interfaces:**
- Consumes: `undo`, `redo`, `canUndo`, `canRedo` from Task 2.
- Produces: nothing new (this is the discoverable UI for Task 2's API; keyboard is centralised here so Plan 03 does not re-handle `z`).

- [ ] **Step 1: Add the keyboard handler**

In `app/src/App.tsx` inside `Editor()`, after `chooseTool` is defined, add an effect that owns `Ctrl/Cmd+Z` and `Ctrl/Cmd+Shift+Z` / `Ctrl+Y`:

```tsx
useEffect(() => {
  const onKey = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null
    const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    if (!(event.metaKey || event.ctrlKey) || typing) return
    const key = event.key.toLowerCase()
    if (key === 'z') {
      event.preventDefault()
      if (event.shiftKey) redo()
      else undo()
    } else if (key === 'y') {
      event.preventDefault()
      redo()
    }
  }
  window.addEventListener('keydown', onKey)
  return () => window.removeEventListener('keydown', onKey)
}, [undo, redo])
```

Notes: `typing` guard keeps native text-field undo working inside name/rename inputs. Because `undo`/`redo` are `useCallback`-stable (deps `[persist]`, and `persist` is `[]`-stable), the listener is stable. Text inputs in the inspector (e.g. piece names, fabric names) are excluded on purpose.

- [ ] **Step 2: Add HUD undo/redo buttons**

Extend the `editor-hud` overlay added in Task 3 Step 2:

```tsx
{!printView && <div className="editor-hud">
  <button className="hud-button" type="button" aria-label="Undo (Ctrl/Cmd+Z)" title="Undo (Ctrl/Cmd+Z)" disabled={!canUndo} onClick={undo}>↶</button>
  <button className="hud-button" type="button" aria-label="Redo (Ctrl/Cmd+Shift+Z)" title="Redo (Ctrl/Cmd+Shift+Z)" disabled={!canRedo} onClick={redo}>↷</button>
  <SaveStatus state={saveState} />
</div>}
```

- [ ] **Step 3: Style the HUD buttons**

Append to `app/src/App.css`:

```css
.hud-button { width:28px; height:28px; font:700 15px 'DM Mono',monospace; color:#e8efe9; background:#1c2824; border:1px solid #3b5049; border-radius:6px; cursor:pointer; display:grid; place-items:center; }
.hud-button:hover:not(:disabled) { background:#293a35; border-color:#66827a; }
.hud-button:disabled { opacity:.35; cursor:default; }
```

- [ ] **Step 4: Verify**

Run: `npm --prefix app test -- --run && npm --prefix app run lint && npm --prefix app run build`
Expected: green.

Manual matrix (each across at least two different tools):
1. Rename the project in Showcase → Ctrl/Cmd+Z restores the old name → Ctrl/Cmd+Shift+Z re-applies.
2. Pattern: rename a piece → undo → name reverts (and inspector reselects the piece cleanly).
3. Color: change a fabric color, then fur sliders → a single undo returns both to pre-drag state.
4. Size: change unit/scale → undo reverts the measurement scale.
5. Cutter: use the **Apply** button on a draft → document-level undo reverts the applied cut (the Cutter's own undo/redo buttons still only walk the draft).
6. While typing in any text input, Ctrl/Cmd+Z must undo text locally (not the document).

- [ ] **Step 5: Commit**

```bash
git add app/src/App.tsx app/src/App.css
git commit -m "feat: editor undo/redo buttons and Ctrl/Cmd+Z across tools"
```

### Task 5: Unsaved-changes guard

**Files:**
- Create: `app/src/hooks/useUnsavedChangesGuard.ts`
- Modify: `app/src/App.tsx` — Editor wiring

**Interfaces:**
- Consumes: `isDirty` (Task 2), `confirmAction` (Plan 01 Task 1).
- Produces: `useUnsavedChangesGuard(isDirty: boolean)` — registers `beforeunload` while dirty, and intercepts internal anchor navigation. Mounted once in `Editor`.

Design notes (read before implementing):
- Tool **switches via the rail do not unmount the Editor**, and `useDocumentSession`'s cleanup flushes any debounced write on unmount — so switching tools cannot lose data and is intentionally **not** gated (a confirm there would only nag during the ~200 ms save window).
- Real data-loss windows are: (1) closing/refreshing the tab, (2) navigating to the Dashboard while a write is in flight. Those are exactly what this hook covers.
- The app uses `<BrowserRouter>` (not a data router), so `useBlocker` is unavailable; we use a capture-phase click interceptor for `<a>` navigation. Browser **back/forward within the SPA** is not intercepted (accepted limitation — the doc is autosaved within 180 ms; a future popstate guard can be added separately).

- [ ] **Step 1: Write the hook**

Create `app/src/hooks/useUnsavedChangesGuard.ts`:

```ts
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { confirmAction } from '../features/layout/confirmAction'

/** While `isDirty`, prompts before leaving the page or clicking an internal link. */
export function useUnsavedChangesGuard(isDirty: boolean) {
  const navigate = useNavigate()

  useEffect(() => {
    if (!isDirty) return
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null
      const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return
      const href = anchor.getAttribute('href')
      if (!href || href.startsWith('http') || href.startsWith('mailto:') || href.startsWith('blob:')) return
      event.preventDefault()
      event.stopPropagation()
      if (confirmAction('You have unsaved changes. Leave this project anyway?')) navigate(href)
    }
    window.addEventListener('beforeunload', beforeUnload)
    document.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('beforeunload', beforeUnload)
      document.removeEventListener('click', onClick, true)
    }
  }, [isDirty, navigate])
}
```

- [ ] **Step 2: Wire it into the Editor**

In `app/src/App.tsx`:
- add import: `import { useUnsavedChangesGuard } from './hooks/useUnsavedChangesGuard'`
- extend the session destructure (line 725) to include `isDirty`
- call the hook near the other hooks (after `chooseTool`):

```tsx
useUnsavedChangesGuard(isDirty)
```

- [ ] **Step 3: Verify**

Run: `npm --prefix app test -- --run && npm --prefix app run lint && npm --prefix app run build`
Expected: green.

Manual:
1. Open a project, immediately reload the tab (within the save window) → native "Leave site?" prompt appears.
2. Make an edit, wait for "Saved", then reload → no prompt.
3. Make an edit and immediately click the brand "← Back to projects" → confirm appears; Cancel stays, OK returns to the Dashboard and the project is persisted (verify it shows the edit on reopening).
4. In the Print view the profile change → clicking back within 200 ms → confirm appears once; no false prompts once "Saved".

- [ ] **Step 4: Commit**

```bash
git add app/src/hooks/useUnsavedChangesGuard.ts app/src/App.tsx
git commit -m "feat: warn before leaving with unsaved changes"
```

---
**End of Plan 02.** Deliverable: whole-document undo/redo (keyboard + HUD), a live save-state chip, and navigation guards — with no changes to the existing `DocumentCommand` surface or per-tool controllers.






