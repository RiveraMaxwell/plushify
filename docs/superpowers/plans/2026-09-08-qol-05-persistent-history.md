# Plan 05 — Persistent Document History Panel

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give users a recoverable history per project: automatic snapshots captured while editing (bounded), plus manual checkpoints and one-click restore from the Document tool — a safety net beyond in-memory undo.

**Architecture:** A new Dexie table `documentSnapshots` stores full `StudioDocument` copies keyed per project. Automatic snapshots are captured from `useDocumentSession` on a slow interval (min 60 s, max 12 kept per project); a "Checkpoint" button captures on demand. Restoring loads the stored document back into the session hook (which resets its undo stack and persists). Snapshots for a project are deleted with the project. Pure pruning logic is unit-tested; DB calls are thin wrappers over Dexie.

**Tech Stack:** Dexie/IndexedDB (schema currently version 9 → becomes version 10), React 19, vitest. No new dependencies.

**Spec:** See `2026-09-08-qol-index.md` coverage rows 10 (and row 13's debug angle is folded in via the Document tool's existing Export).

## Global Constraints (inherited from index; deltas for this plan)

- **DEPENDS ON Plan 02** being applied first: this plan adds a method to `useDocumentSession` and reuses its `commit`/`persist` internals. If executed standalone, port the Plan 02 hook body first.
- Dexie version bump 9 → 10 ONLY adds the new table; the upgrade body must not mutate existing projects/drafts rows.
- Snapshot volume is bounded: at most `MAX_AUTO_SNAPSHOTS_PER_PROJECT = 12` auto snapshots per project (oldest dropped); manual snapshots are kept until removed or the project is deleted.
- Project deletion and duplication (Plan 01) must clean up / not clone snapshots.

## File Structure

- Modify `app/src/persistence/database.ts` — add `documentSnapshots` table at version 10 + typed table property.
- Create `app/src/persistence/documentHistory.ts` + `documentHistory.test.ts` — snapshot type, prune helper, DB wrappers.
- Modify `app/src/hooks/useDocumentSession.ts` — auto-capture interval + `loadSnapshotDocument(doc)`.
- Create `app/src/hooks/useDocumentHistory.ts` — load/list/capture/restore/remove for the active project.
- Modify `app/src/features/workbench/tools/DocumentTool.tsx` — history list UI inside the Showcase inspector.
- Modify `app/src/App.tsx` — Editor: instantiate `useDocumentHistory`, pass props to `DocumentToolInspector`; delete cleanup hook.
- Modify `app/src/hooks/useProjects.ts` — remove snapshots when a project is deleted.
- Modify `app/src/App.css`.

---
### Task 1: Snapshot table, prune helper and DB wrappers

**Files:**
- Modify: `app/src/persistence/database.ts`
- Create: `app/src/persistence/documentHistory.ts`, `app/src/persistence/documentHistory.test.ts`

**Interfaces:**
- Produces:
  - `interface DocumentSnapshot { id: string; projectId: string; name: string; capturedAt: string; reason: 'auto' | 'manual'; document: StudioDocument }`
  - `const MAX_AUTO_SNAPSHOTS_PER_PROJECT = 12`
  - `snapshotId(projectId: string): string` → `` `${projectId}::${Date.now()}-${crypto.randomUUID().slice(0, 8)}` ``
  - `keepNewestAuto(snapshots: readonly DocumentSnapshot[]): DocumentSnapshot[]` — pure: keeps all manual rows + the newest `MAX_AUTO_SNAPSHOTS_PER_PROJECT` auto rows.
  - `captureSnapshot(project, reason)`, `listSnapshots(projectId)`, `getSnapshot(id)`, `deleteSnapshot(id)`, `deleteSnapshotsForProject(projectId)` (all async, Dexie-backed).

- [ ] **Step 1: Add the table to the Dexie schema**

In `app/src/persistence/database.ts`:
- add a row type above the class (kept local to avoid a circular import with `documentHistory.ts`):

```ts
interface StoredSnapshot {
  id: string
  projectId: string
  name: string
  capturedAt: string
  reason: 'auto' | 'manual'
  document: unknown // StudioDocument persisted via Dexie structured storage
}
```

- add the typed table property inside the class, right after `importDrafts`:

```ts
documentSnapshots!: EntityTable<StoredSnapshot, 'id'>
```

- append a version-10 declaration after `this.version(9)…`:

```ts
this.version(10).stores({ projects: 'id, updatedAt, name', importDrafts: 'id, updatedAt, status', documentSnapshots: 'id, projectId, capturedAt' })
```

No `.upgrade(...)` — the new table starts empty and existing tables are untouched (matches the repo's additive-version pattern).

- [ ] **Step 2: Write the failing prune test**

Create `app/src/persistence/documentHistory.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { keepNewestAuto, MAX_AUTO_SNAPSHOTS_PER_PROJECT, type DocumentSnapshot } from './documentHistory'

function snapshot(projectId: string, capturedAt: string, reason: 'auto' | 'manual'): DocumentSnapshot {
  return { id: `${projectId}::${capturedAt}`, projectId, name: 'x', capturedAt, reason, document: {} as DocumentSnapshot['document'] }
}

describe('keepNewestAuto', () => {
  it('keeps all manual snapshots regardless of age', () => {
    const rows = [snapshot('p', '2026-01-01', 'manual'), snapshot('p', '2026-01-02', 'auto')]
    expect(keepNewestAuto(rows)).toHaveLength(2)
  })
  it('caps auto snapshots per project to the newest MAX', () => {
    const rows = Array.from({ length: MAX_AUTO_SNAPSHOTS_PER_PROJECT + 3 }, (_, index) =>
      snapshot('p', `2026-01-${String(index + 1).padStart(2, '0')}T00:00:00.000Z`, 'auto'))
    const kept = keepNewestAuto(rows)
    expect(kept).toHaveLength(MAX_AUTO_SNAPSHOTS_PER_PROJECT)
    expect(kept.some((row) => row.capturedAt === '2026-01-01T00:00:00.000Z')).toBe(false)
    expect(kept.some((row) => row.capturedAt === '2026-01-13T00:00:00.000Z')).toBe(true)
  })
  it('does not count manual rows against the auto cap', () => {
    const rows = [
      snapshot('p', '2026-01-01', 'manual'),
      ...Array.from({ length: MAX_AUTO_SNAPSHOTS_PER_PROJECT }, (_, index) =>
        snapshot('p', `2026-02-${String(index + 1).padStart(2, '0')}T00:00:00.000Z`, 'auto')),
    ]
    expect(keepNewestAuto(rows)).toHaveLength(MAX_AUTO_SNAPSHOTS_PER_PROJECT + 1)
  })
})
```

- [ ] **Step 3: Run to verify it fails**

Run: `npm --prefix app test -- --run src/persistence/documentHistory.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 4: Implement the history module**

Create `app/src/persistence/documentHistory.ts`:

```ts
import type { StudioDocument } from '../types/project'
import { database } from './database'

export interface DocumentSnapshot {
  id: string
  projectId: string
  name: string
  capturedAt: string
  reason: 'auto' | 'manual'
  document: StudioDocument
}

export const MAX_AUTO_SNAPSHOTS_PER_PROJECT = 12

export function snapshotId(projectId: string): string {
  return `${projectId}::${Date.now()}-${crypto.randomUUID().slice(0, 8)}`
}

/** Keeps manual snapshots and only the newest `MAX_AUTO_SNAPSHOTS_PER_PROJECT` auto rows. Pure. */
export function keepNewestAuto(snapshots: readonly DocumentSnapshot[]): DocumentSnapshot[] {
  const sorted = [...snapshots].sort((a, b) => (a.capturedAt < b.capturedAt ? 1 : -1))
  const manual = sorted.filter((snapshot) => snapshot.reason !== 'auto')
  const auto = sorted.filter((snapshot) => snapshot.reason === 'auto').slice(0, MAX_AUTO_SNAPSHOTS_PER_PROJECT)
  return [...manual, ...auto]
}

export async function captureSnapshot(project: StudioDocument, reason: 'auto' | 'manual'): Promise<void> {
  const snapshot: DocumentSnapshot = {
    id: snapshotId(project.id), projectId: project.id, name: project.name,
    capturedAt: new Date().toISOString(), reason, document: project,
  }
  await database.transaction('rw', database.documentSnapshots, async () => {
    await database.documentSnapshots.put(snapshot)
    const existing = (await database.documentSnapshots.where('projectId').equals(project.id).toArray()) as DocumentSnapshot[]
    const keep = keepNewestAuto(existing)
    await Promise.all(existing.filter((row) => !keep.some((kept) => kept.id === row.id)).map((row) => database.documentSnapshots.delete(row.id)))
  })
}

export async function listSnapshots(projectId: string): Promise<DocumentSnapshot[]> {
  return (await database.documentSnapshots.where('projectId').equals(projectId).sortBy('capturedAt')).reverse() as DocumentSnapshot[]
}

export async function getSnapshot(id: string): Promise<DocumentSnapshot | undefined> {
  return database.documentSnapshots.get(id) as Promise<DocumentSnapshot | undefined>
}

export async function deleteSnapshot(id: string): Promise<void> {
  await database.documentSnapshots.delete(id)
}

export async function deleteSnapshotsForProject(projectId: string): Promise<void> {
  await database.documentSnapshots.where('projectId').equals(projectId).delete()
}
```

- [ ] **Step 5: Run to verify it passes**

Run: `npm --prefix app test -- --run src/persistence/documentHistory.test.ts`
Expected: PASS (3 tests). The Dexie wrappers are exercised by the manual verification in later tasks.

- [ ] **Step 6: Commit**

```bash
git add app/src/persistence/database.ts app/src/persistence/documentHistory.ts app/src/persistence/documentHistory.test.ts
git commit -m "feat: version-10 document snapshot table and history persistence"
```

### Task 2: Session integration — auto-capture and snapshot restore

**Files:**
- Modify: `app/src/hooks/useDocumentSession.ts` (Plan 02 version)

**Interfaces:**
- Consumes: `captureSnapshot` from `../persistence/documentHistory`; Plan 02 internals `commit`, `persist`, `documentRef`.
- Produces: `useDocumentSession` gains one return field `loadSnapshotDocument(doc: StudioDocument): void`. Auto-capture is internal (no new UI API).

- [ ] **Step 1: Add the imports and interval constant**

In `app/src/hooks/useDocumentSession.ts` add:

```ts
import { captureSnapshot } from '../persistence/documentHistory'

const AUTO_SNAPSHOT_INTERVAL_MS = 60_000
const lastAutoSnapshotAt = new Map<string, number>()
```

(The module-level `Map` lets auto-snapshot cadence survive remounts of the hook within one tab.)

- [ ] **Step 2: Auto-capture on settled saves**

Inside `persist`, after a successful write of `next`, capture at most once per interval per project. Replace the success branch of the queued write with:

```ts
saveQueue.current = saveQueue.current.then(async () => {
  try {
    await saveProject(next)
    lastPersisted.current = next
    const now = Date.now()
    const last = lastAutoSnapshotAt.get(next.id) ?? 0
    if (now - last >= AUTO_SNAPSHOT_INTERVAL_MS) {
      lastAutoSnapshotAt.set(next.id, now)
      void captureSnapshot(next, 'auto').catch(() => { /* non-fatal: snapshots must never break autosave */ })
    }
  } catch { /* a failed write surfaces as the dirty state below */ }
  finally { writesInFlight.current -= 1 }
})
```

- [ ] **Step 3: Add `loadSnapshotDocument`**

Add a `useCallback` before the return statement and include it in the returned object:

```ts
const loadSnapshotDocument = useCallback((snapshotDoc: StudioDocument) => {
  lastAutoSnapshotAt.set(snapshotDoc.id, Date.now()) // don't immediately re-capture what we just restored
  cancelPendingWrites()
  past.current = []
  future.current = []
  commit(snapshotDoc)
  persist(snapshotDoc)
  bump()
}, [persist])
```

- [ ] **Step 4: Verify**

Run: `npm --prefix app test -- --run src/hooks/useDocumentSession.test.ts src/persistence/documentHistory.test.ts && npm --prefix app run lint && npm --prefix app run build`
Expected: PASS. (The existing hook tests keep passing because `captureSnapshot` is only invoked after a real `saveProject` resolves — in tests that mock resolves, it fires into the mocked module without breaking assertions. If the test's `saveProject` mock makes `captureSnapshot` reject unhandled, wrap the call in `.catch(() => {})`.)

- [ ] **Step 5: Commit**

```bash
git add app/src/hooks/useDocumentSession.ts
git commit -m "feat: auto-capture document snapshots and restore from snapshot"
```

### Task 3: History hook, Showcase panel and cleanup on delete

**Files:**
- Create: `app/src/hooks/useDocumentHistory.ts`
- Modify: `app/src/features/workbench/tools/DocumentTool.tsx`
- Modify: `app/src/App.tsx` — Editor: mount the hook, pass props to `DocumentToolInspector`
- Modify: `app/src/hooks/useProjects.ts` — delete snapshots with the project
- Modify: `app/src/App.css`

**Interfaces:**
- Consumes: `DocumentToolInspector` props (verified at `DocumentTool.tsx:5-26`), `documentHistory` wrappers, `loadSnapshotDocument` (Task 2).
- Produces:
  - `useDocumentHistory(projectId?: string, loadSnapshotDocument: (doc: StudioDocument) => void): { snapshots: DocumentSnapshot[]; busy: boolean; capture: (reason) => Promise<void>; restore: (id) => Promise<void>; remove: (id) => Promise<void>; refresh: () => Promise<void> }`
  - `DocumentToolInspector` gains optional `history?` prop rendered as a collapsible "History" section.

- [ ] **Step 1: Implement the history hook**

Create `app/src/hooks/useDocumentHistory.ts`:

```ts
import { useCallback, useEffect, useState } from 'react'
import { deleteSnapshot, getSnapshot, listSnapshots, type DocumentSnapshot } from '../persistence/documentHistory'
import type { StudioDocument } from '../types/project'

export function useDocumentHistory(projectId: string | undefined, loadSnapshotDocument: (doc: StudioDocument) => void) {
  const [snapshots, setSnapshots] = useState<DocumentSnapshot[]>([])
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    if (!projectId) { setSnapshots([]); return }
    setSnapshots(await listSnapshots(projectId))
  }, [projectId])

  useEffect(() => { void refresh() }, [refresh])

  const capture = useCallback(async (_reason: 'auto' | 'manual') => {
    // The live document lives in the session hook; manual captures go through the
    // Editor (Step 3) which calls captureSnapshot(activeProject, 'manual') directly.
    // This method is kept for API symmetry with the persistence module.
  }, [])

  const restore = useCallback(async (id: string) => {
    setBusy(true)
    try {
      const entry = await getSnapshot(id)
      if (entry) loadSnapshotDocument(entry.document)
      await refresh()
    } finally { setBusy(false) }
  }, [loadSnapshotDocument, refresh])

  const remove = useCallback(async (id: string) => {
    await deleteSnapshot(id)
    await refresh()
  }, [refresh])

  return { snapshots, busy, capture, restore, remove, refresh }
}
```

- [ ] **Step 2: Render the History section in the Document tool**

In `app/src/features/workbench/tools/DocumentTool.tsx` extend `DocumentInspectorProps` with:

```ts
history?: { snapshots: Array<{ id: string; capturedAt: string; reason: 'auto' | 'manual' }>; busy: boolean; onCapture: () => void; onRestore: (id: string) => void; onRemove: (id: string) => void }
```

Destructure it in the component, and render after the existing `overview`/export button:

```tsx
{history && <section className="document-history">
  <h3>History</h3>
  <button type="button" className="history-checkpoint" disabled={history.busy} onClick={history.onCapture}>Save checkpoint</button>
  {history.snapshots.length === 0
    ? <p className="support">Auto checkpoints appear here as you work; you can also save one now.</p>
    : <ul className="history-list">{history.snapshots.map((entry) => (
      <li key={entry.id}>
        <span>{new Date(entry.capturedAt).toLocaleString()}</span>
        <small>{entry.reason === 'auto' ? 'auto' : 'checkpoint'}</small>
        <button type="button" className="history-restore" disabled={history.busy} onClick={() => history.onRestore(entry.id)}>Restore</button>
        <button type="button" className="history-delete" disabled={history.busy} onClick={() => history.onRemove(entry.id)}>×</button>
      </li>
    ))}</ul>}
</section>}
```

- [ ] **Step 3: Wire the Editor**

In `app/src/App.tsx`:
- import `{ useDocumentHistory } from './hooks/useDocumentHistory'` and `{ captureSnapshot } from './persistence/documentHistory'`
- extend the session destructure (line 725) with `loadSnapshotDocument`
- after the existing guards that define `activeProject` (~line 748, so the id is available), add:

```tsx
const history = useDocumentHistory(activeProject?.id, loadSnapshotDocument)
```

- at the Showcase inspector node (line 776), extend `DocumentToolInspector` with:

```tsx
history={{
  snapshots: history.snapshots,
  busy: history.busy,
  onCapture: async () => { await captureSnapshot(activeProject, 'manual'); await history.refresh() },
  onRestore: (id) => void history.restore(id),
  onRemove: (id) => void history.remove(id),
}}
```

- [ ] **Step 4: Delete snapshots with the project**

In `app/src/hooks/useProjects.ts`:
- import `deleteSnapshotsForProject` from `../persistence/documentHistory`
- inside `remove`, before `deleteProject`, add `await deleteSnapshotsForProject(id)`.

(Plan 01's `duplicateProject` deliberately does not copy snapshots — a duplicated project starts fresh.)

- [ ] **Step 5: Style the section**

Append to `app/src/App.css`:

```css
.document-history { margin-top:22px; padding-top:14px; border-top:1px solid var(--line); }
.document-history h3 { font:700 10px 'DM Mono',monospace; text-transform:uppercase; letter-spacing:.08em; color:#c99381; margin:0 0 10px; }
.history-checkpoint { margin-bottom:12px; padding:6px 12px; font:700 10px 'DM Mono',monospace; text-transform:uppercase; letter-spacing:.06em; color:#eef3ef; background:#1c2824; border:1px solid #3b5049; border-radius:6px; cursor:pointer; }
.history-checkpoint:disabled { opacity:.5; cursor:default; }
.history-list { list-style:none; margin:0; padding:0; }
.history-list li { display:grid; grid-template-columns:1fr auto auto auto; gap:8px; align-items:center; padding:6px 0; border-bottom:1px solid rgba(255,255,255,.06); font-size:12px; color:#cbd6d0; }
.history-list small { font:700 9px 'DM Mono',monospace; text-transform:uppercase; color:#e6c36a; }
.history-restore, .history-delete { padding:3px 8px; font:700 10px 'DM Mono',monospace; color:#eef3ef; background:#293a35; border:1px solid #4a5e57; border-radius:5px; cursor:pointer; }
.history-delete { color:#ff9a7a; }
.history-restore:disabled, .history-delete:disabled { opacity:.4; cursor:default; }
```

- [ ] **Step 6: Verify**

Run: `npm --prefix app test -- --run && npm --prefix app run lint && npm --prefix app run build`
Expected: green.

Manual:
1. Open a project → Document tool shows "History" with the empty-state text. Click "Save checkpoint" → an entry labelled "checkpoint" appears.
2. Rename a piece in Pattern; return to Document → Restore the checkpoint → the piece name reverts and the save chip shows "Saved"; the URL/project id is unchanged.
3. Deleting the project from the Dashboard also removes its history (verify by re-importing the same archive → fresh history, no stale snapshots).
4. Auto snapshots: keep a project open and edit continuously for >1 min — an "auto" row appears; making ≥13 auto snapshots (e.g., by temporarily lowering `AUTO_SNAPSHOT_INTERVAL_MS` to 1000 for the check, then restoring it) caps the list at 12 newest.

- [ ] **Step 7: Commit**

```bash
git add app/src/hooks/useDocumentHistory.ts app/src/features/workbench/tools/DocumentTool.tsx app/src/App.tsx app/src/hooks/useProjects.ts app/src/App.css
git commit -m "feat: document history panel with checkpoints and restore"
```

---
**End of Plan 05.** Deliverable: per-project auto and manual snapshots with one-click restore from the Document tool, auto-pruned and cleaned up on delete.




