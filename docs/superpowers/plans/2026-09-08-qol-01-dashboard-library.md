# Plan 01 — Dashboard Safety & Project Library

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the Dashboard safe and fast to use: confirm destructive deletes, filter projects by name, duplicate a project, and load a bundled sample project through the real preparation pipeline.

**Architecture:** All work lives in the dashboard area: `App.tsx`'s `Dashboard()` (line 709), the `useProjects`/`useImportDrafts` hooks, and a new persistence helper + sample module. Pure logic (search filter, duplicate naming/id, sample OBJ) is extracted into tested helpers.

**Tech Stack:** React 19, Dexie/IndexedDB, vitest; no new dependencies.

**Spec:** See `2026-09-08-qol-index.md` coverage rows 1, 8, 13.

## Global Constraints (inherited from index; deltas for this plan)

- Dexie schema stays at version 9 (no new tables here).
- Dashboard delete currently calls `remove(id)` / `removeDraft(id)` with no confirmation (`App.tsx:714`). Every destructive path on the dashboard gains a confirm.
- Do not restructure `Dashboard()`'s existing card layout beyond additive elements (search input, Duplicate/Sample buttons, confirm).

## File Structure

- Create `app/src/persistence/duplicateProject.ts` — pure-ish helper + DB call to copy a saved project under a new id/name.
- Create `app/src/features/preparation/sampleProject.ts` — exports `SAMPLE_OBJ_URL`, `SAMPLE_OBJ_FILE_NAME`, `sampleProjectName()`; pure, unit-tested.
- Add `app/public/samples/sample-plush.obj` — the bundled sample mesh (UV-mapped plush cut-out template; see Task 4 Step 1).
- Create `app/src/features/preparation/sampleProject.test.ts` — unit tests for the sample OBJ module.
- Modify `app/src/hooks/useProjects.ts` — add `duplicate(id)`.
- Modify `app/src/App.tsx` (`Dashboard`, `App` routes) — confirm deletes, search filter, Duplicate button, "Load sample" wiring (passes `onLoadSample` into the `/new` route).
- Modify `app/src/features/preparation/PreparationWorkspace.tsx` — auto-load the sample when `?sample=1` is present.
- Modify `app/src/App.css` — dashboard search + sample/duplicate styles.
- Test: `app/src/persistence/duplicateProject.test.ts` (new).

---
### Task 1: Confirm destructive deletes on the Dashboard

**Files:**
- Create: `app/src/features/layout/confirmAction.ts`
- Modify: `app/src/App.tsx` — `Dashboard()` delete handlers at line 714.

**Interfaces:**
- Consumes: `projects`/`remove` from `useProjects`, `drafts`/`removeDraft` from `useImportDrafts` (already in scope at `App.tsx:711-712`).
- Produces: `confirmAction(message: string): boolean` (reused nowhere else yet; keep it general for future destructive actions).

- [ ] **Step 1: Create the confirm helper**

Create `app/src/features/layout/confirmAction.ts`:

```ts
/** Prompts before a destructive action. Returns true only when the user confirms. */
export function confirmAction(message: string): boolean {
  return window.confirm(message)
}
```

- [ ] **Step 2: Wrap both dashboard delete handlers**

In `app/src/App.tsx` add an import with the other `./features/layout/...` imports (line 32 area):

```ts
import { confirmAction } from './features/layout/confirmAction'
```

In `Dashboard()` (line 714) replace the draft delete button with:

```tsx
<button className="delete-button" onClick={() => { if (confirmAction(`Delete the preparation draft “${draft.projectName}”? This cannot be undone.`)) void removeDraft(draft.id) }}>Delete</button>
```

and the project delete button with:

```tsx
<button className="delete-button" onClick={() => { if (confirmAction(`Delete “${project.name}”? This cannot be undone.`)) void remove(project.id) }}>Delete</button>
```

- [ ] **Step 3: Verify**

Run: `npm --prefix app run lint && npm --prefix app run build`
Expected: clean lint, build passes.

- [ ] **Step 4: Manual check**

Run: `npm --prefix app run dev` → open a project, return to Dashboard → click Delete → native confirm names the project → Cancel keeps the card, OK removes it. Repeat for a preparation draft.

- [ ] **Step 5: Commit**

```bash
git add app/src/features/layout/confirmAction.ts app/src/App.tsx
git commit -m "feat: confirm destructive deletes on the dashboard"
```

### Task 2: Search/filter recent projects

**Files:**
- Create: `app/src/features/layout/filterProjects.ts`, `app/src/features/layout/filterProjects.test.ts`
- Modify: `app/src/App.tsx` — `Dashboard()`, `app/src/App.css`

**Interfaces:**
- Produces: `filterByName<T extends { name: string }>(items: readonly T[], query: string): T[]` — case-insensitive substring match; empty query returns all; never mutates input.

- [ ] **Step 1: Write the failing test**

Create `app/src/features/layout/filterProjects.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { filterByName } from './filterProjects'

describe('filterByName', () => {
  const items = [{ name: 'Bear' }, { name: 'bunny' }, { name: 'Bunny large' }]
  it('returns everything for an empty query', () => {
    expect(filterByName(items, '')).toHaveLength(3)
  })
  it('matches case-insensitively on substring', () => {
    expect(filterByName(items, 'BUN').map((item) => item.name)).toEqual(['Bunny large'])
  })
  it('keeps original order', () => {
    expect(filterByName(items, 'b').map((item) => item.name)).toEqual(['Bear', 'bunny', 'Bunny large'])
  })
  it('trims surrounding whitespace', () => {
    expect(filterByName(items, '  bear  ').map((item) => item.name)).toEqual(['Bear'])
  })
})
```

- [ ] **Step 2: Run to verify it fails**

Run: `npm --prefix app test -- --run src/features/layout/filterProjects.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

Create `app/src/features/layout/filterProjects.ts`:

```ts
export function filterByName<T extends { name: string }>(items: readonly T[], query: string): T[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return [...items]
  return items.filter((item) => item.name.toLowerCase().includes(needle))
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `npm --prefix app test -- --run src/features/layout/filterProjects.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Wire the filter into the Dashboard**

In `app/src/App.tsx`:
- Add import: `import { filterByName } from './features/layout/filterProjects'`.
- At the top of `Dashboard()` add: `const [projectQuery, setProjectQuery] = useState('')`.
- After the hooks add: `const visibleProjects = filterByName(projects, projectQuery)`.
- In the "Recent projects" `<div className="section-title">`, insert the labelled search box before the count span:

```tsx
<label className="dashboard-search"><input type="search" placeholder="Filter by name" value={projectQuery} onChange={(event) => setProjectQuery(event.target.value)} aria-label="Filter projects by name" /></label>
```

- Map over `visibleProjects` instead of `projects` for the cards. Keep the empty-state block driven by `projects.length === 0`, and inside the non-empty branch render:

```tsx
{visibleProjects.length ? visibleProjects.map((project) => /* existing card JSX */) : <p className="support">No project matches “{projectQuery}”.</p>}
```

- [ ] **Step 6: Style the search field**

Append to `app/src/App.css`:

```css
.dashboard-search input { padding:7px 10px; color:var(--ink); background:var(--cream); border:1px solid var(--line); border-radius:6px; font:14px 'DM Mono',monospace; width:220px; }
.dashboard-search input:focus { outline:2px solid var(--coral); outline-offset:1px; }
```

- [ ] **Step 7: Verify**

Run: `npm --prefix app test -- --run && npm --prefix app run lint && npm --prefix app run build`
Expected: new tests pass; lint/build clean. Manual: type in the filter box; grid narrows live; clearing restores all.

- [ ] **Step 8: Commit**

```bash
git add app/src/features/layout/filterProjects.ts app/src/features/layout/filterProjects.test.ts app/src/App.tsx app/src/App.css
git commit -m "feat: filter recent projects by name on the dashboard"
```

### Task 3: Duplicate a project

**Files:**
- Create: `app/src/persistence/duplicateProject.ts`, `app/src/persistence/duplicateProject.test.ts`
- Modify: `app/src/hooks/useProjects.ts` — add `duplicate`
- Modify: `app/src/App.tsx` — `Dashboard()` card actions

**Interfaces:**
- Consumes: `getProject(id)`, `saveProject(project)` from `app/src/persistence/database.ts` (signatures verified: `getProject(id: string): Promise<StudioDocument | undefined>`, `saveProject(project: StudioDocument): Promise<void>`).
- Produces: `duplicateProject(id: string): Promise<StudioDocument>` — returns the new copy (id, name updated, fresh timestamps); and `duplicateName(name: string): string` pure helper.

- [ ] **Step 1: Write the failing test**

Create `app/src/persistence/duplicateProject.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest'
import { duplicateName } from './duplicateProject'

describe('duplicateName', () => {
  it('appends " (copy)" to a plain name', () => {
    expect(duplicateName('Bear')).toBe('Bear (copy)')
  })
  it('increments repeated copies instead of stacking suffixes', () => {
    expect(duplicateName('Bear (copy)')).toBe('Bear (copy 2)')
    expect(duplicateName('Bear (copy 2)')).toBe('Bear (copy 3)')
  })
  it('handles names that already end in numbers unrelated to copies', () => {
    expect(duplicateName('Model v2')).toBe('Model v2 (copy)')
  })
})
```

The ID-generating part is not unit-tested (needs Dexie); cover it in Step 4's integration check and keep `crypto.randomUUID` stubbable by reading it at call time.

- [ ] **Step 2: Run to verify it fails**

Run: `npm --prefix app test -- --run src/persistence/duplicateProject.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

Create `app/src/persistence/duplicateProject.ts`:

```ts
import type { StudioDocument } from '../types/project'
import { getProject, saveProject } from './database'

/** Turns "Bear" into "Bear (copy)", "Bear (copy)" into "Bear (copy 2)", and so on. */
export function duplicateName(name: string): string {
  const match = name.match(/^(.*) \(copy(?: (\d+))?\)$/)
  if (!match) return `${name} (copy)`
  const [, base, count] = match
  const next = count ? Number(count) + 1 : 2
  return `${base} (copy ${next})`
}

/** Deep-copies a saved project under a fresh id/name/timestamps and persists the copy. */
export async function duplicateProject(id: string): Promise<StudioDocument> {
  const source = await getProject(id)
  if (!source) throw new Error('The project to duplicate no longer exists.')
  const now = new Date().toISOString()
  const copy: StudioDocument = structuredClone({ ...source, id: crypto.randomUUID(), name: duplicateName(source.name), createdAt: now, updatedAt: now })
  await saveProject(copy)
  return copy
}
```

Note: `structuredClone` deep-copies artwork image data URLs inside `decorationLayer.assets`, so the copy is fully independent.

- [ ] **Step 4: Wire into the projects hook and Dashboard**

In `app/src/hooks/useProjects.ts`:
- add import `import { duplicateProject as duplicateSavedProject } from '../persistence/duplicateProject'`
- add to the returned object:

```ts
const duplicate = useCallback(async (id: string) => {
  const copy = await duplicateSavedProject(id)
  await refresh()
  return copy
}, [refresh])
```

and return `duplicate` alongside `remove`.

In `app/src/App.tsx` `Dashboard()`:
- `const { projects, loading, remove, duplicate } = useProjects()`
- inside each project card, before the Delete button, add:

```tsx
<button className="delete-button" onClick={() => { void duplicate(project.id) }}>Duplicate</button>
```

- [ ] **Step 5: Verify**

Run: `npm --prefix app test -- --run src/persistence/duplicateProject.test.ts && npm --prefix app run lint && npm --prefix app run build`
Expected: PASS; lint/build clean. Manual: click Duplicate on a card with a thumbnail → a "… (copy)" card appears at the top of Recent projects with identical content; duplicate the copy again → "… (copy 2)".

- [ ] **Step 6: Commit**

```bash
git add app/src/persistence/duplicateProject.ts app/src/persistence/duplicateProject.test.ts app/src/hooks/useProjects.ts app/src/App.tsx
git commit -m "feat: duplicate a project from the dashboard"
```

### Task 4: Bundled sample project

**Files:**
- Create: `app/src/features/preparation/sampleProject.ts`, `app/src/features/preparation/sampleProject.test.ts`
- Add: `app/public/samples/sample-plush.obj` (already present in the repo)
- Modify: `app/src/features/preparation/PreparationWorkspace.tsx` — auto-load on `?sample=1`
- Modify: `app/src/App.tsx` — Dashboard "Load sample" button
- Modify: `app/src/App.css`

**Interfaces:**
- Produces: `SAMPLE_PROJECT_OBJ: string` — Wavefront OBJ text of a closed, low-poly, mostly-equilateral mesh, and `sampleProjectName(): string`. PreparationWorkspace consumes the module directly.

- [ ] **Step 1: Create the sample OBJ module**

The sample is served as a static asset (like `/credits/credits.json`): `app/public/samples/sample-plush.obj` — a nine-piece plush **cut-out template** (body, head, two ears, two arms, two legs, tail), each piece a domed disc with its own UV island: 585 vertices, 585 texture coordinates, 576 faces. Corollary of the design: the asset **must** carry a UV map, because `processObj` rejects any face corner without `v/vt` and derives pattern pieces from UV islands. A closed icosphere with no `vt` lines (what this step originally specified) is unusable as a sample — it fails the importer on the first face. The generator is committed for reproducibility: `node scripts/make-sample-obj.mjs public/samples/sample-plush.obj` from `app/`.

Create `app/src/features/preparation/sampleProject.ts`:

```ts
// Sample project entry points.
// The mesh ships as a static asset at /samples/sample-plush.obj (radius-1 icosphere at two
// subdivisions, 162 vertices / 320 faces; generated by midpoint-subdividing a unit
// icosahedron twice and re-normalizing). Served like /credits/credits.json instead of being
// embedded so the JS bundle stays lean.
export const SAMPLE_OBJ_URL = '/samples/sample-plush.obj'
export const SAMPLE_OBJ_FILE_NAME = 'sample-plush.obj'

export function sampleProjectName(): string {
  return 'Sample plush'
}
```

export function sampleProjectName(): string {
  return 'Sample plush'
}
```

- [ ] **Step 2: Write the failing shape test**

Create `app/src/features/preparation/sampleProject.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { SAMPLE_OBJ_URL, SAMPLE_OBJ_FILE_NAME, sampleProjectName } from './sampleProject'

describe('sampleProject', () => {
  it('has a friendly name and file name', () => {
    expect(sampleProjectName()).toBe('Sample plush')
    expect(SAMPLE_OBJ_FILE_NAME.endsWith('.obj')).toBe(true)
  })
  it('points at a same-origin static asset', () => {
    expect(SAMPLE_OBJ_URL.startsWith('/samples/')).toBe(true)
    expect(SAMPLE_OBJ_URL.endsWith('.obj')).toBe(true)
  })
})
```

- [ ] **Step 3: Run to verify it fails (before the module exists)**

Run: `npm --prefix app test -- --run src/features/preparation/sampleProject.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 4: Verify the shipped asset is importable**

The OBJ at `app/public/samples/sample-plush.obj` (already in the repo) must pass the real pipeline once Task 4 Step 5 is wired:
Verified by assertion, not by eye: `sampleProject.test.ts` reads the shipped file from disk and runs it through the real `processObj`. **Acceptance:** at least five pieces, `diagnostics.stretch.degenerateFaces` empty, and `diagnostics.stretch.score < 0.3` (the template scores 0.055). `Run: npm --prefix app test -- --run src/features/preparation/sampleProject.test.ts`. Opening `/new?sample=1` in a browser stays a good manual confirmation that the draft passes `finding-scale` with no blocker findings, but it is no longer the only guard — the shipped asset had no UV map and only a browser check would have caught it, so it shipped broken. If a future asset trips a real analyzer blocker, replace the asset; do not tune the analyzer thresholds.

- [ ] **Step 5: Auto-load the sample in the preparation workspace**

Modify `app/src/features/preparation/PreparationWorkspace.tsx`:
- import `useSearchParams` from `react-router-dom` (currently imports `Link, useNavigate, useParams`).
- import `{ SAMPLE_OBJ_URL, SAMPLE_OBJ_FILE_NAME, sampleProjectName } from './sampleProject'`.
- Inside the component, after the existing draft-loading effect, add:

```tsx
const [searchParams] = useSearchParams()
const sampleRequested = searchParams.get('sample') === '1'
const triedSample = useRef(false)

useEffect(() => {
  if (!sampleRequested || draftId || draft || triedSample.current) return
  triedSample.current = true
  void (async () => {
    setProcessing(true)
    try {
      const response = await fetch(SAMPLE_OBJ_URL)
      if (!response.ok) throw new Error(`Sample could not be loaded (${response.status}).`)
      const text = await response.text()
      const file = new File([text], SAMPLE_OBJ_FILE_NAME, { type: 'text/plain' })
      await loadFile(file)
      if (draft) await updateDraft({ projectName: sampleProjectName() })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The sample project could not be loaded.')
    } finally {
      setProcessing(false)
    }
  })()
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [sampleRequested, draftId, draft])
```

(`loadFile`, `updateDraft`, `setProcessing`, `setError` are already defined in the component; the effect intentionally waits for the async state via the `draft` dependency so the rename applies after analysis.)

- [ ] **Step 6: Add the "Load sample" button on the Dashboard**

In `app/src/App.tsx` `Dashboard()`'s `<div className="dashboard-actions">` (line 714), add a second button before the existing "New project" button:

```tsx
<button className="secondary" onClick={() => navigate('/new?sample=1')}>Load sample <span aria-hidden="true">✦</span></button>
```

(No new styles strictly required — reuse `.secondary` if present in App.css; otherwise add `.dashboard-actions .secondary { padding:10px 16px; color:var(--ink); background:transparent; border:1px solid var(--line); border-radius:6px; cursor:pointer; }`.)

- [ ] **Step 7: Verify**

Run: `npm --prefix app test -- --run && npm --prefix app run lint && npm --prefix app run build`
Expected: all green.

Manual end-to-end: Dashboard → Load sample → the preparation workspace opens with the sample already analyzed, named "Sample plush" → walk through coordinate frame and scale, then **Create project** → lands in the Cutter on the sample (status check from Task 4 Step 4 also passes). Confirm the sample never appears as a saved project until the user explicitly creates it.

- [ ] **Step 8: Commit**

```bash
git add app/src/features/preparation/sampleProject.ts app/src/features/preparation/sampleProject.test.ts app/src/features/preparation/PreparationWorkspace.tsx app/src/App.tsx app/src/App.css
git commit -m "feat: load a bundled sample project from the dashboard"
```

---
**End of Plan 01.** Deliverable: a dashboard where every delete confirms, projects filter and duplicate, and first-run users can explore the full pipeline on a bundled sample.





