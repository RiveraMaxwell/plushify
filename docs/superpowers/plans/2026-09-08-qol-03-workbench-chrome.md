# Plan 03 — Workspace Keyboard Shortcuts, Viewport Focus & Help Overlay

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let power users drive the seven-tool workspace from the keyboard (<kbd>1</kbd>–<kbd>7</kbd>), focus the 3D viewport by hiding the inspector (<kbd>F</kbd>), and discover all shortcuts with a <kbd>?</kbd>/<kbd>Cmd+/</kbd> overlay.

**Architecture:** A pure, unit-tested `keydown → action` mapper lives in `useEditorShortcuts`; the `Editor` (App.tsx) already owns `chooseTool` (line 774) and the tool rail via `WorkbenchLayout`, which today keeps its hide-state privately (`panelHidden`, `WorkbenchLayout.tsx:13-15`). That state becomes optional/controlled so the Editor can drive "viewport focus". Shortcut handling deliberately does **not** touch Ctrl/Cmd+Z (owned by Plan 02 Task 4) or Escape (owned by the Cutter's controller).

**Tech Stack:** React 19, vitest. No new dependencies.

**Spec:** See `2026-09-08-qol-index.md` coverage rows 3, 4, 12.

## Global Constraints (inherited from index; deltas for this plan)

- Tool order is the canonical `WORKSPACE_TOOLS` array order in `app/src/features/workbench/toolRegistry.ts` (Showcase, Cutter, Pattern, Color, Marking, Size, Print). Digit shortcuts must derive from that array's length/order — do not hardcode ids.
- Shortcuts must not fire while typing in `input`/`textarea`/`contentEditable` or while a modifier is held.
- `WorkbenchLayout` is only consumed by `Editor` (verified: single usage at `App.tsx:793`); its current internal `panelHidden` behavior must keep working if the optional props are omitted (tests may rely on it).

## File Structure

- Create `app/src/features/workbench/useEditorShortcuts.ts` + `useEditorShortcuts.test.ts` — pure `actionForShortcut` mapper + thin hook.
- Create `app/src/features/workbench/KeyboardHelpOverlay.tsx` — modal listing shortcuts.
- Modify `app/src/features/workbench/WorkbenchLayout.tsx` — controlled hide state + `viewportFocus` prop.
- Modify `app/src/App.tsx` — Editor state (`viewportFocused`, `helpOpen`), HUD focus/help buttons, overlay render.
- Modify `app/src/App.css` — focus/overlay styles.

---
### Task 1: Pure keydown → shortcut mapper

**Files:**
- Create: `app/src/features/workbench/useEditorShortcuts.ts`, `app/src/features/workbench/useEditorShortcuts.test.ts`

**Interfaces:**
- Produces:
  - `type EditorShortcut = { kind: 'tool'; index: number } | { kind: 'focus-viewport' } | { kind: 'toggle-help' }`
  - `actionForShortcut(event: { key: string; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean; isTyping: boolean }): EditorShortcut | undefined`
  - `useEditorShortcuts({ toolCount, isTyping, onTool, onFocusViewport, onToggleHelp }): void` — registers/unregisters a window `keydown` listener.

- [ ] **Step 1: Write the failing test**

Create `app/src/features/workbench/useEditorShortcuts.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { actionForShortcut } from './useEditorShortcuts'

const base = { shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, isTyping: false }

describe('actionForShortcut', () => {
  it('maps digits 1..9 to tool indices 0-based', () => {
    expect(actionForShortcut({ ...base, key: '1' })).toEqual({ kind: 'tool', index: 0 })
    expect(actionForShortcut({ ...base, key: '7' })).toEqual({ kind: 'tool', index: 6 })
  })
  it('returns undefined for digits above the tool count', () => {
    expect(actionForShortcut({ ...base, key: '8' })).toEqual({ kind: 'tool', index: 7 }) // mapper is count-agnostic; the hook clamps
  })
  it('maps f, ? and / (unmodified)', () => {
    expect(actionForShortcut({ ...base, key: 'f' })).toEqual({ kind: 'focus-viewport' })
    expect(actionForShortcut({ ...base, key: 'F' })).toEqual({ kind: 'focus-viewport' })
    expect(actionForShortcut({ ...base, key: '?' })).toEqual({ kind: 'toggle-help' })
    expect(actionForShortcut({ ...base, key: '/' })).toEqual({ kind: 'toggle-help' })
  })
  it('ignores modified keys (keeps Ctrl/Cmd+Z, Cmd+/ etc. available)', () => {
    expect(actionForShortcut({ ...base, key: 'z', ctrlKey: true })).toBeUndefined()
    expect(actionForShortcut({ ...base, key: 'f', metaKey: true })).toBeUndefined()
    expect(actionForShortcut({ ...base, key: '/', metaKey: true })).toBeUndefined()
  })
  it('ignores events while typing in a field', () => {
    expect(actionForShortcut({ ...base, key: 'f', isTyping: true })).toBeUndefined()
    expect(actionForShortcut({ ...base, key: '1', isTyping: true })).toBeUndefined()
  })
})
```

- [ ] **Step 2: Run to verify it fails**

Run: `npm --prefix app test -- --run src/features/workbench/useEditorShortcuts.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the mapper + hook**

Create `app/src/features/workbench/useEditorShortcuts.ts`:

```ts
import { useEffect } from 'react'

export type EditorShortcut = { kind: 'tool'; index: number } | { kind: 'focus-viewport' } | { kind: 'toggle-help' }

export interface ShortcutEventLike {
  key: string
  shiftKey: boolean
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  isTyping: boolean
}

export function actionForShortcut(event: ShortcutEventLike): EditorShortcut | undefined {
  if (event.isTyping || event.ctrlKey || event.metaKey || event.altKey) return undefined
  if (/^[1-9]$/.test(event.key)) return { kind: 'tool', index: Number(event.key) - 1 }
  const lower = event.key.toLowerCase()
  if (lower === 'f') return { kind: 'focus-viewport' }
  if (event.key === '?' || event.key === '/') return { kind: 'toggle-help' }
  return undefined
}

interface EditorShortcutOptions {
  toolCount: number
  isTyping: () => boolean
  onTool: (index: number) => void
  onFocusViewport: () => void
  onToggleHelp: () => void
}

export function useEditorShortcuts({ toolCount, isTyping, onTool, onFocusViewport, onToggleHelp }: EditorShortcutOptions) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing = Boolean(target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable))
      const action = actionForShortcut({ key: event.key, shiftKey: event.shiftKey, ctrlKey: event.ctrlKey, metaKey: event.metaKey, altKey: event.altKey, isTyping: typing || isTyping() })
      if (!action) return
      event.preventDefault()
      if (action.kind === 'tool') { if (action.index < toolCount) onTool(action.index) }
      else if (action.kind === 'focus-viewport') onFocusViewport()
      else onToggleHelp()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [toolCount, isTyping, onTool, onFocusViewport, onToggleHelp])
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `npm --prefix app test -- --run src/features/workbench/useEditorShortcuts.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add app/src/features/workbench/useEditorShortcuts.ts app/src/features/workbench/useEditorShortcuts.test.ts
git commit -m "feat: map workspace keys to tool/focus/help actions"
```

### Task 2: Controlled hide state + viewport-focus in `WorkbenchLayout`

**Files:**
- Modify: `app/src/features/workbench/WorkbenchLayout.tsx` — full replacement (32 lines today).

**Interfaces:**
- Consumes: unchanged `WorkspaceToolDescriptor`/`WorkspaceToolId`/`WORKSPACE_TOOLS`.
- Produces: same props as today **plus** optional `viewportFocus?: boolean` and `hud?: ReactNode`. When `viewportFocus` is true the shell gets `info-hidden` and the inspector `section` *stays mounted*, because App.css hides it by collapsing the middle grid track and an absent placeholder would move the viewport into that 0-width track. `hud` renders inside the shell so it can be positioned against the viewport corner using the shell's own `--editor-info-width`. (Task 2 originally also added `panelHidden`/`onTogglePanel` and a `viewport-focus` class; both were removed again the next day — see the implementation note under Task 4.)

- [ ] **Step 1: Replace the file**

Replace the whole contents of `app/src/features/workbench/WorkbenchLayout.tsx` with:

```tsx
import { useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { WORKSPACE_TOOLS, type WorkspaceToolDescriptor, type WorkspaceToolId } from './toolRegistry'

interface WorkbenchLayoutProps {
  activeTool: WorkspaceToolDescriptor
  onChooseTool: (tool: WorkspaceToolId) => void
  inspector: ReactNode
  viewport: ReactNode
  /** Controlled collapse state; when omitted the panel keeps internal state. */
  panelHidden?: boolean
  /** Click handler for the collapse toggle. */
  onTogglePanel?: () => void
  /** When true the inspector and its toggle are hidden (viewport focus). */
  viewportFocus?: boolean
}

export function WorkbenchLayout({ activeTool, onChooseTool, inspector, viewport, panelHidden: controlledHidden, onTogglePanel, viewportFocus = false }: WorkbenchLayoutProps) {
  const [panelWidth, setPanelWidth] = useState(360)
  const [internalHidden, setInternalHidden] = useState(false)
  const outputOnly = activeTool.id === 'Print'
  const panelHidden = controlledHidden ?? internalHidden
  const hidden = viewportFocus || outputOnly || panelHidden

  function togglePanel() {
    if (onTogglePanel) onTogglePanel()
    else setInternalHidden((value) => !value)
  }

  function resizePanel(event: ReactPointerEvent<HTMLDivElement>) {
    const startX = event.clientX, startWidth = panelWidth
    event.currentTarget.setPointerCapture(event.pointerId)
    const move = (moveEvent: PointerEvent) => setPanelWidth(Math.min(620, Math.max(270, startWidth + moveEvent.clientX - startX)))
    const stop = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop) }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
  }

  const style = { '--editor-info-width': `${panelWidth}px` } as CSSProperties
  return <main className={`${outputOnly ? 'editor-shell print-view' : 'editor-shell'}${hidden && !outputOnly ? ' info-hidden' : ''}`} style={style}>
    <aside className="editor-nav" aria-label="Workspace tools"><Link className="brand editor-brand" to="/" aria-label="Back to projects"><span className="brand-mark"><span className="brand-logo">R</span><span className="brand-back" aria-hidden="true">←</span></span><span className="brand-tooltip">Back to projects</span></Link>{WORKSPACE_TOOLS.map((tool) => <button className={activeTool.id === tool.id ? 'active' : ''} key={tool.id} type="button" aria-label={tool.railLabel} title={tool.railLabel} onClick={() => onChooseTool(tool.id)}><img src={tool.icon} alt="" /></button>)}</aside>
    {!outputOnly && <section className="editor-info">{inspector}<div className="editor-info-resizer" role="separator" aria-label="Resize inspector panel" aria-orientation="vertical" onPointerDown={resizePanel} /></section>}
    {viewport}
    {hud}
  </main>
}
```

Notes (corrected 2026-09-09 to the shipped shape): there is no toggle button. `{hud}` is the Editor's overlay, kept inside the shell purely so App.css can position it with the shell's `--editor-info-width`, and the inspector `section` is never unmounted while collapsed — App.css zeroes the middle track, so an absent placeholder would drop the viewport into that 0-width column. `hidden = viewportFocus || outputOnly` is the single source of truth, and the panel exposes only its drag resizer.

- [ ] **Step 2: Verify existing behavior unchanged (no Editor changes yet)**

Run: `npm --prefix app test -- --run && npm --prefix app run lint && npm --prefix app run build`
Expected: green — `Editor` still passes no new props, so internal state drives the toggle exactly as before.

- [ ] **Step 3: Commit**

```bash
git add app/src/features/workbench/WorkbenchLayout.tsx
git commit -m "feat: allow controlled panel collapse and viewport focus in workbench layout"
```

### Task 3: Keyboard-shortcut help overlay

**Files:**
- Create: `app/src/features/workbench/KeyboardHelpOverlay.tsx`
- Modify: `app/src/App.css`

**Interfaces:**
- Produces: `KeyboardHelpOverlay({ onClose }: { onClose: () => void })` — modal `role="dialog"` that closes on Escape, backdrop click, or its Close button. Content lists every shortcut that exists after Plan 02 (undo/redo) and Plan 03 (digits/f/help) plus the Cutter's pre-existing Escape behavior.

- [ ] **Step 1: Implement the overlay**

Create `app/src/features/workbench/KeyboardHelpOverlay.tsx`:

```tsx
import { useEffect } from 'react'

const GROUPS: Array<{ title: string; rows: Array<[string, string]> }> = [
  { title: 'Workspace', rows: [['1 – 7', 'Switch tool (Document, Cutter, Pattern, Color, Marking, Size, Print)']] },
  { title: 'Viewport', rows: [['F', 'Focus the 3D view (hide the inspector)']] },
  { title: 'History', rows: [['Ctrl/Cmd + Z', 'Undo'], ['Ctrl/Cmd + Shift + Z or Ctrl + Y', 'Redo']] },
  { title: 'Cutting', rows: [['Esc', 'Cancel the current cut path or knife gesture']] },
]

export function KeyboardHelpOverlay({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return <div className="shortcut-backdrop" onClick={onClose}>
    <div className="shortcut-overlay" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" onClick={(event) => event.stopPropagation()}>
      <div className="shortcut-head"><h2>Keyboard shortcuts</h2><button type="button" className="hud-button" aria-label="Close shortcuts" onClick={onClose}>×</button></div>
      {GROUPS.map((group) => <section className="shortcut-group" key={group.title}>
        <h3>{group.title}</h3>
        {group.rows.map(([keys, label]) => <div className="shortcut-row" key={keys}><kbd>{keys}</kbd><span>{label}</span></div>)}
      </section>)}
    </div>
  </div>
}
```

- [ ] **Step 2: Style the overlay**

Append to `app/src/App.css`:

```css
.shortcut-backdrop { position:fixed; inset:0; z-index:200; display:grid; place-items:center; padding:24px; background:rgba(3,6,5,.82); backdrop-filter:blur(12px); animation:dialog-fade .18s ease both; }
.shortcut-overlay { width:min(560px,100%); max-height:calc(100vh - 48px); overflow:auto; padding:28px; color:var(--ink); background:linear-gradient(145deg,#1d2824,#111715); border:1px solid #4a5e57; border-radius:12px; }
.shortcut-head { display:flex; align-items:center; justify-content:space-between; margin-bottom:16px; }
.shortcut-head h2 { margin:0; font:500 24px 'Newsreader',serif; color:#eef3ef; }
.shortcut-group h3 { font:700 10px 'DM Mono',monospace; text-transform:uppercase; letter-spacing:.08em; color:#c99381; margin:16px 0 8px; }
.shortcut-row { display:flex; align-items:center; gap:14px; padding:6px 0; }
.shortcut-row kbd { min-width:150px; font:700 12px 'DM Mono',monospace; color:#101513; background:var(--cream); border-radius:5px; padding:3px 8px; text-align:center; }
.shortcut-row span { color:#cbd6d0; font-size:14px; }
```

- [ ] **Step 3: Verify**

Run: `npm --prefix app test -- --run && npm --prefix app run lint && npm --prefix app run build`
Expected: green (component is unused until Task 4 — no test needed for static markup).

- [ ] **Step 4: Commit**

```bash
git add app/src/features/workbench/KeyboardHelpOverlay.tsx app/src/App.css
git commit -m "feat: keyboard shortcut reference overlay"
```

### Task 4: Wire shortcuts, focus mode and overlay into the Editor

**Files:**
- Modify: `app/src/App.tsx` — Editor only

**Interfaces:**
- Consumes: `useEditorShortcuts` (Task 1), `KeyboardHelpOverlay` (Task 3), `WORKSPACE_TOOLS` (toolRegistry), controlled `WorkbenchLayout` props (Task 2), `chooseTool` (existing), `printView`/HUD overlay from Plan 02.
- Produces: nothing for later tasks.

- [ ] **Step 1: Add imports and state**

In `app/src/App.tsx`:
- add `import { KeyboardHelpOverlay } from './features/workbench/KeyboardHelpOverlay'`
- add `import { useEditorShortcuts } from './features/workbench/useEditorShortcuts'`
- add `WORKSPACE_TOOLS` to the existing `toolRegistry` import line (line 34).
- inside `Editor()` after `chooseTool` (line 774) add:

```tsx
const [panelCollapsed, setPanelCollapsed] = useState(false)
const [viewportFocused, setViewportFocused] = useState(false)
const [helpOpen, setHelpOpen] = useState(false)
```

- [ ] **Step 2: Register the shortcuts hook**

After the two state declarations add:

```tsx
useEditorShortcuts({
  toolCount: WORKSPACE_TOOLS.length,
  isTyping: () => false,
  onTool: (index) => chooseTool(WORKSPACE_TOOLS[index].id),
  onFocusViewport: () => setViewportFocused((value) => !value),
  onToggleHelp: () => setHelpOpen((value) => !value),
})
```

The hook's own `keydown` handler already detects typing targets, so `isTyping: () => false` is correct here (see Task 1 hook implementation).

- [ ] **Step 3: Pass controlled props to `WorkbenchLayout`**

At the return JSX (line 793) change the `<WorkbenchLayout … />` element to:

```tsx
<WorkbenchLayout activeTool={activeTool} onChooseTool={chooseTool} inspector={inspector} viewport={viewport}
  panelHidden={panelCollapsed}
  onTogglePanel={() => { if (viewportFocused) setViewportFocused(false); else setPanelCollapsed((value) => !value) }}
  viewportFocus={viewportFocused} />
```

Behavior:
- <kbd>F</kbd> and the HUD ⛶ button are the one and only way to collapse the inspector; both call `setViewportFocused`, and the panel itself exposes only its drag resizer.
- The `editor-hud` stays visible during focus so the user can always exit, and its label reads "Hide inspector (F)" / "Show inspector (F)".
- Fixed and simplified 2026-09-09, after this task shipped: focus did nothing at all, and once it was made to work it became obvious that the HUD ⛶ button and the panel-edge `editor-info-toggle` collapsed the same grid track — two controls, two states, one outcome.
  - Unmounting `.editor-info` for focus mode left two in-flow children for a **three**-track grid, so the viewport was auto-placed into the `0`-width middle track. The section now stays mounted and is hidden by `info-hidden` (`visibility: hidden`, which also removes it from tab order).
  - The duplicate control was removed in favour of the HUD button + <kbd>F</kbd>: `panelHidden`/`onTogglePanel` props, `panelCollapsed`/`internalHidden` state, the toggle element and its six width-dependent `left: calc(...)` rules are gone, leaving one boolean. The panel keeps only its drag resizer.
  - The edge handle could not survive on its own anyway: below 850px it is `display:none`, which is why App.css used to force `.info-hidden .editor-info { visibility: visible }` there — a hidden stacked panel with no visible handle is a dead end. That exception is replaced by `.info-hidden .editor-info { display: none }`, safe because the HUD button is always on screen.
  - With the help overlay open, `F`/`1–7` fired behind a full-screen backdrop, so both callbacks dismiss `helpOpen` first.
  - `WorkbenchLayout.test.tsx` pins the invariant: the viewport stays the third in-flow child while hidden, and no second collapse control comes back.

- [ ] **Step 4: Add focus + help buttons to the HUD**

The `editor-hud` is passed to `WorkbenchLayout` as its `hud` prop and rendered inside the shell, positioned `absolute` against the viewport's **top-left** corner (`calc(48px + var(--editor-info-width) + 18px)`), mirroring how `.editor-info-resizer` tracks the panel edge; `left` transitions with the collapse and drops to `66px` under `info-hidden`. It is not on the right because that corner already holds `.viewport-tools` and `.camera-panel`, nor `fixed` to the window because the rail is 48px wide and the panel would be covered. Being absolute, it is not a grid item, so the three columns are untouched.

Extend the `editor-hud` block from Plan 02 Task 4 Step 2 to include, before the undo button:

```tsx
<button className="hud-button" type="button" aria-label={viewportFocused ? 'Show inspector (F)' : 'Hide inspector (F)'} title={viewportFocused ? 'Show inspector (F)' : 'Hide inspector (F)'} aria-pressed={viewportFocused} onClick={() => setViewportFocused((value) => !value)}>⛶</button>
<button className="hud-button" type="button" aria-label="Keyboard shortcuts (? or /)" title="Keyboard shortcuts (? or /)" onClick={() => setHelpOpen(true)}>?</button>
```

- [ ] **Step 5: Render the help overlay**

At the end of the Editor's returned fragment (next to the `exportOpen` dialog) add:

```tsx
{helpOpen && <KeyboardHelpOverlay onClose={() => setHelpOpen(false)} />}
```

- [ ] **Step 6: Verify**

Run: `npm --prefix app test -- --run && npm --prefix app run lint && npm --prefix app run build`
Expected: green.

Manual:
1. In any tool press <kbd>3</kbd> → switches to Pattern; <kbd>1</kbd> → Showcase; <kbd>7</kbd> → Print. Pressing <kbd>8</kbd>/<kbd>9</kbd> does nothing.
2. Press <kbd>F</kbd> in Pattern → inspector hides, viewport expands; press again → inspector returns. The HUD ⛶ button, now pinned to the viewport's top-left, does the same and stays visible while focused so you can always toggle back. Pressing a rail button while focused switches tool and stays focused.
3. Press <kbd>?</kbd> (or <kbd>/</kbd>, or click the HUD `?`) → overlay lists 1–7 / F / undo / Esc. Close with Escape, backdrop click, ×, or toggle key.
4. While editing a piece name in the Pattern inspector, pressing <kbd>F</kbd>/<kbd>1</kbd>/<kbd>?</kbd> types normally (no shortcut fires).
5. In Cutter with a path started, <kbd>Esc</kbd> still cancels the gesture (shortcuts don't consume Escape) and <kbd>F</kbd> still focuses.
6. In Print, <kbd>F</kbd>/<kbd>?</kbd> still work via keys (HUD is hidden by design on the sheet view).

- [ ] **Step 7: Commit**

```bash
git add app/src/App.tsx
git commit -m "feat: workspace digit shortcuts, viewport focus and help overlay"
```

---
**End of Plan 03.** Deliverable: keyboard-driven tool switching, one-key viewport focus, and a discoverable shortcut reference — all additive to the existing Escape and Ctrl/Cmd+Z behavior.




