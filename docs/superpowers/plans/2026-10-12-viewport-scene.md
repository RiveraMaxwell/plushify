# Custom Viewport Scene Implementation Plan
> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the user import a Blender-authored backdrop scene into the viewport, positioned and framed by markers placed in Blender, with resizable props, plus a set of preset scenes.

**Architecture:** A Blender add-on draws a sidebar with buttons that drop named marker objects into the scene, then exports a **ZIP** containing the geometry (`scene.glb`) and a human-editable `scene.json` describing the markers. The app unzips it with `fflate` (already a dependency), validates the JSON, stores the ZIP blob in a new Dexie `scenes` table, and renders the geometry behind the plush. Marker transforms come from the JSON, not from poking at the GLB — so the JSON is the single source of truth and stays editable by hand.

**Tech Stack:** Blender 4.x add-on (Python stdlib only — `bpy`, `json`, `zipfile`), React 19, TypeScript, three.js 0.185 + `@react-three/fiber` 9, `fflate` (unzip), Dexie 4, Vitest 3 + jsdom + @testing-library/react.

**Spec:** the agreed design (Blender sidebar with Export / Add plush position / Mark as custom object; ZIP package with `scene.json`; singleton plush position; markers carry position+rotation only; custom objects resizable; Default / Preset / Imported in the scene flyout) is recorded in the chat that produced this plan; this document is the executable form of it.

## Global Constraints

- Working directory for all commands: `d:\source_code\plushify` unless a step says otherwise (Blender tasks have no command-line test; app tasks run from `d:\source_code\plushify\app`).
- **No new app dependencies.** `fflate`, `three`, `@react-three/fiber`, `dexie` are already in `package.json`.
- Typecheck must stay clean: `npx tsc --noEmit -p tsconfig.app.json` (the config sets `noUnusedLocals` / `noUnusedParameters`).
- Tests: `npx vitest run --config vitest.config.ts`. Build: `npm run build`.
- Scene selection, preset choice and custom-object scales are **session-only** — never written to `StudioDocument`, `documentSnapshots`, or the export archive.
- `src/features/preview/viewportTools.test.tsx` reads `App.tsx` as **source text** and asserts on substrings. Any edit to the viewport strip must keep those assertions passing or update them in the same task.
- Commit after every task. Message style: `feat: <lowercase summary>`.
- `App.tsx` is one giant single-line-per-component file (~85 KB); edits are made with `editor` replace operations on exact substrings, never by line number.
- **The package is a ZIP, never a RAR.** RAR is proprietary: Python has no stdlib writer and the browser has no reader without a WASM unrar port. ZIP is one line in Blender (`zipfile`) and one line in the app (`fflate.unzipSync`), and the user can open it without WinRAR.
- **The geometry is GLB (or glTF), never OBJ.** The scene is a hierarchy with materials and embedded textures; OBJ is a flat mesh list with a weak sidecar material format. GLB is one binary file carrying all of it.

## The `scene.json` format

The contract between the add-on and the app. Versioned, hand-editable, one plush position.

```jsonc
{
  "format": "plushify-scene",
  "formatVersion": 1,
  "exportedAt": "2026-10-12T14:03:11.000Z",
  "blender": "4.2.0",
  "name": "Studio shelf",
  "plush": {
    "position": [0.0, 0.0, 0.4],
    "rotation": [0.0, 0.0, 0.0, 1.0]   // quaternion
  },
  "customObjects": [
    { "name": "Mushroom", "position": [1.2, 0.0, 0.0], "rotation": [0.0, 0.0, 0.0, 1.0], "baseScale": 1.0 }
  ]
}
```

- `plush` — **exactly one allowed.** The add-on refuses to add a second marker, and `validateScenePackage` rejects a package with more than one so a hand-edit cannot bypass the rule.
- `position` + `rotation` only, for `plush` and for every custom object — **scale is never carried across.** The app owns prop sizing (that is the point of the resize slider); the add-on only says where things face and stand.
- `baseScale` is the Blender-authored reference size of a custom object (its bounding-sphere radius in metres). The app's slider is a percentage applied on top of it, so a 1.0 m mushroom and a 3.0 m shelf both read sensibly as "100%".

## Blender marker conventions

| Marker | Object the add-on creates | Meaning in the app |
|---|---|---|
| `plush` | Empty named `plushify.plush`, visible in the viewport (a plain axis gizmo) | The plush model's world position and facing. Singleton. |
| custom | Any mesh the user selects, assigned the `plushify.custom` boolean custom property | A resizable prop, listed by object name. Any number allowed. |

## File Structure

| File | Responsibility |
|---|---|
| `blender/plushify_scene.py` | **Create.** The add-on: sidebar panel, marker operators, GLB + JSON export into a ZIP. Python stdlib only. |
| `app/src/features/preview/scenePackage.ts` | **Create.** `parseScenePackage(zipBytes)` → unzip, read `scene.json`, read the geometry bytes. `validateScenePackage(pkg)` → the error list. Pure, no React, no WebGL. |
| `app/src/features/preview/scenePackage.test.ts` | **Create.** Unit tests for the parser and validator, using a hand-built ZIP. |
| `app/src/persistence/database.ts` | **Modify.** Add `scenes` table (Dexie v11) + `saveScene` / `listScenes` / `deleteScene`. |
| `app/src/features/preview/SceneModel.tsx` | **Create.** `useLoader(GLTFLoader, url)` → `<primitive>`. |
| `app/src/features/workbench/sceneMode.tsx` | **Create.** `SceneProvider` + `useSceneMode()` context (mirrors `rotateMode.tsx`). |
| `app/src/App.tsx` | **Modify.** Mount the provider; render the scene; apply the plush anchor; add the custom-object groups. Extend the Scene flyout. |
| `app/src/App.css` | **Modify.** Scene list / import button / resize sliders styling in the flyout. |
| `app/src/features/preview/viewportTools.test.tsx` | **Modify.** Update strip assertions for the new flyout contents. |
| `app/public/scenes/*.zip` | **Create (later, outside this plan's tasks).** Preset scene packages. The flyout reads whatever is there; presets are additive and need no code change. |

---

### Task 1: Blender add-on — sidebar, markers, ZIP export

**Files:**
- Create: `blender/plushify_scene.py`

**Interfaces:**
- Consumes: nothing (standalone Python, Blender 4.x, stdlib only)
- Produces: a `.zip` containing `scene.glb` + `scene.json` on disk

No automated test exists for this — it needs a live Blender. Verification is the manual run in Step 4.

- [ ] **Step 1: Write the add-on (part 1 — header, helpers, plush operator)**

Create `blender/plushify_scene.py`:

```python
# Plushify scene exporter — a Blender add-on that marks where a plush goes in a backdrop
# scene and exports the whole thing as a ZIP the Plushify workbench can import.
#
# The package is scene.glb (geometry, materials, embedded textures) plus scene.json
# (human-editable marker transforms). Markers carry position and rotation only — the
# Plushify side owns prop sizing, so scale is deliberately never exported.

bl_info = {
    "name": "Plushify Scene Exporter",
    "author": "Plushify",
    "version": (1, 0, 0),
    "blender": (4, 2, 0),
    "location": "View3D > Sidebar > Plushify",
    "description": "Mark a plush position and resizable props, then export a Plushify scene package",
    "category": "Export",
}

import bpy
import json
import zipfile
from datetime import datetime
from bpy.props import StringProperty
from bpy_extras.io_utils import ExportHelper

PLUSH_MARKER_NAME = "plushify.plush"
CUSTOM_PROPERTY = "plushify.custom"
SCENE_FORMAT = "plushify-scene"
SCENE_FORMAT_VERSION = 1


def plush_marker(context):
    """The scene's single plush marker, or None. There can only ever be one."""
    return context.scene.objects.get(PLUSH_MARKER_NAME)


def custom_objects(context):
    """Every object the user has marked as a resizable prop."""
    return [obj for obj in context.scene.objects if obj.get(CUSTOM_PROPERTY)]


def marker_entry(obj):
    """position + rotation only — scale is owned by the Plushify side."""
    rotation = obj.matrix_world.to_quaternion()
    position = obj.matrix_world.translation
    return {
        "name": obj.name,
        "position": [round(position.x, 6), round(position.y, 6), round(position.z, 6)],
        "rotation": [round(rotation.x, 6), round(rotation.y, 6), round(rotation.z, 6), round(rotation.w, 6)],
        "baseScale": round(max(obj.dimensions), 6) if obj.dimensions.length else 1.0,
    }
```

- [ ] **Step 2: Write the add-on (part 2 — operators)**

Append to `blender/plushify_scene.py`:

```python
class PLUSHIFY_OT_add_plush_position(bpy.types.Operator):
    """Drop a marker showing where the plush model will stand. Only one per scene."""
    bl_idname = "plushify.add_plush_position"
    bl_label = "Add plush position"
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        if plush_marker(context) is not None:
            # The singleton rule is enforced here first; the importer checks it again, so a
            # hand-edited package that sneaks a second marker past Blender is still rejected.
            self.report({"ERROR"}, "This scene already has a plush position. Delete it to move the plush.")
            return {"CANCELLED"}
        marker = bpy.data.objects.new(PLUSH_MARKER_NAME, None)
        marker.empty_display_type = "PLAIN_AXES"
        marker.empty_display_size = 0.5
        marker.matrix_world = context.scene.cursor.matrix.copy()
        context.collection.objects.link(marker)
        self.report({"INFO"}, "Plush position placed at the 3D cursor.")
        return {"FINISHED"}


class PLUSHIFY_OT_mark_custom(bpy.types.Operator):
    """Mark the selected object as a resizable prop in the Plushify viewport."""
    bl_idname = "plushify.mark_custom"
    bl_label = "Mark as custom object"
    bl_options = {"REGISTER", "UNDO"}

    @classmethod
    def poll(cls, context):
        return context.active_object is not None and context.active_object.type == "MESH"

    def execute(self, context):
        context.active_object[CUSTOM_PROPERTY] = True
        self.report({"INFO"}, f"{context.active_object.name} is now a resizable custom object.")
        return {"FINISHED"}


class PLUSHIFY_OT_unmark_custom(bpy.types.Operator):
    """Stop the selected object being a resizable prop."""
    bl_idname = "plushify.unmark_custom"
    bl_label = "Unmark custom object"
    bl_options = {"REGISTER", "UNDO"}

    @classmethod
    def poll(cls, context):
        return context.active_object is not None and bool(context.active_object.get(CUSTOM_PROPERTY))

    def execute(self, context):
        del context.active_object[CUSTOM_PROPERTY]
        return {"FINISHED"}
```

- [ ] **Step 3: Write the add-on (part 3 — export operator + panel + registration)**

Append to `blender/plushify_scene.py`:

```python
class PLUSHIFY_OT_export_scene(bpy.types.Operator, ExportHelper):
    """Export this scene as a Plushify package (ZIP with scene.glb + scene.json)"""
    bl_idname = "plushify.export_scene"
    bl_label = "Export Plushify scene"
    bl_options = {"REGISTER"}

    filename_ext = ".zip"
    filter_glob: StringProperty(default="*.zip", options={"HIDDEN"})

    def execute(self, context):
        marker = plush_marker(context)
        if marker is None:
            self.report({"WARNING"}, "No plush position marker — the plush will stay at the origin.")

        scene_json = {
            "format": SCENE_FORMAT,
            "formatVersion": SCENE_FORMAT_VERSION,
            "exportedAt": datetime.now().isoformat(timespec="seconds"),
            "blender": bpy.app.version_string,
            "name": context.scene.name,
            "plush": marker_entry(marker) if marker is not None else None,
            "customObjects": [marker_entry(obj) for obj in custom_objects(context)],
        }

        # Export the geometry with the marker hidden, so the marker never renders.
        was_hidden = marker.hide_viewport if marker is not None else False
        if marker is not None:
            marker.hide_viewport = True
        try:
            glb_path = bpy.path.ensure_ext(self.filepath, ".tmp.glb")
            bpy.ops.export_scene.gltf(filepath=glb_path, export_format="GLB", export_apply=True, use_selection=False)
        finally:
            if marker is not None:
                marker.hide_viewport = was_hidden

        with zipfile.ZipFile(bpy.path.ensure_ext(self.filepath, ".zip"), "w", zipfile.ZIP_DEFLATED) as archive:
            archive.write(glb_path, "scene.glb")
            archive.writestr("scene.json", json.dumps(scene_json, indent=2))

        self.report({"INFO"}, "Exported Plushify scene package.")
        return {"FINISHED"}


class PLUSHIFY_PT_scene_panel(bpy.types.Panel):
    bl_label = "Plushify scene"
    bl_idname = "PLUSHIFY_PT_scene_panel"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Plushify"

    def draw(self, context):
        layout = self.layout
        marker = plush_marker(context)
        layout.label(text="Plush position: set" if marker is not None else "Plush position: none")
        layout.operator(PLUSHIFY_OT_add_plush_position.bl_idname, text="Add plush position" if marker is None else "Plush position already set")
        layout.separator()
        layout.operator(PLUSHIFY_OT_mark_custom.bl_idname)
        layout.operator(PLUSHIFY_OT_unmark_custom.bl_idname)
        marked = custom_objects(context)
        if marked:
            box = layout.box()
            box.label(text="Resizable props")
            for obj in marked:
                box.label(text=obj.name)
        layout.separator()
        layout.operator(PLUSHIFY_OT_export_scene.bl_idname)


classes = (
    PLUSHIFY_OT_add_plush_position,
    PLUSHIFY_OT_mark_custom,
    PLUSHIFY_OT_unmark_custom,
    PLUSHIFY_OT_export_scene,
    PLUSHIFY_PT_scene_panel,
)


def register():
    for cls in classes:
        bpy.utils.register_class(cls)


def unregister():
    for cls in reversed(classes):
        bpy.utils.unregister_class(cls)


if __name__ == "__main__":
    register()
```

- [ ] **Step 4: Byte-compile the Python (catches syntax errors without Blender)**

Run from `d:\source_code\plushify`:
```bash
python -m py_compile blender\plushify_scene.py
```
Expected: no output, exit code 0. (`bpy` is unresolved here — that is fine; `py_compile` only parses, it does not import.)

- [ ] **Step 5: Commit**

```bash
git add blender/plushify_scene.py
git commit -m "feat: blender add-on that marks plush positions and exports scene packages"
```

- [ ] **Step 6: Manual verification in Blender (no automation possible)**

1. Edit > Preferences > Add-ons > Install, pick `blender/plushify_scene.py`, enable it.
2. Press `N` in the 3D viewport → the **Plushify** tab appears in the sidebar.
3. Click **Add plush position** → an empty appears at the 3D cursor. Click it again → the error "This scene already has a plush position" appears and no second empty is created.
4. Select a mesh → **Mark as custom object** → it appears in the panel's list. **Unmark** removes it.
5. **Export Plushify scene** → a `.zip` is written.
6. Unzip it by hand: `scene.glb` opens in any glTF viewer, and `scene.json` is readable, has `format: "plushify-scene"`, `formatVersion: 1`, exactly one `plush` entry, position+rotation only, and no scale field anywhere.

---

### Task 2: Scene package parser and validator

**Files:**
- Create: `app/src/features/preview/scenePackage.ts`
- Test: `app/src/features/preview/scenePackage.test.ts`

**Interfaces:**
- Consumes: `unzipSync`, `strFromU8` from `fflate`; `Vec3` from `../../types/project`
- Produces: `SceneMarker`, `SceneConfig`, `ScenePackage`, `parseScenePackage(bytes): ScenePackage`, `validateScenePackage(pkg): string[]`

- [ ] **Step 1: Write the failing test**

Create `app/src/features/preview/scenePackage.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { strToU8, zipSync } from 'fflate'
import { parseScenePackage, validateScenePackage, type SceneConfig } from './scenePackage'

function packageZip(config: unknown, glb = new Uint8Array([1, 2, 3])) {
  return zipSync({
    'scene.json': strToU8(JSON.stringify(config)),
    'scene.glb': glb,
  })
}

const validConfig: SceneConfig = {
  format: 'plushify-scene',
  formatVersion: 1,
  name: 'Studio shelf',
  plush: { position: [0, 0, 0.4], rotation: [0, 0, 0, 1] },
  customObjects: [{ name: 'Mushroom', position: [1, 0, 0], rotation: [0, 0, 0, 1], baseScale: 1 }],
}

describe('parseScenePackage', () => {
  it('reads the config and the geometry bytes out of the zip', () => {
    const pkg = parseScenePackage(packageZip(validConfig))
    expect(pkg.config.name).toBe('Studio shelf')
    expect(pkg.geometry).toEqual(new Uint8Array([1, 2, 3]))
  })

  it('throws when the package has no scene.json', () => {
    expect(() => parseScenePackage(zipSync({ 'scene.glb': new Uint8Array([1]) }))).toThrow(/scene\.json/)
  })
})

describe('validateScenePackage', () => {
  it('accepts a well-formed package with one plush position', () => {
    expect(validateScenePackage(parseScenePackage(packageZip(validConfig)))).toEqual([])
  })

  it('accepts a package with no plush marker at all', () => {
    const { plush, ...withoutPlush } = validConfig
    void plush
    expect(validateScenePackage(parseScenePackage(packageZip(withoutPlush)))).toEqual([])
  })

  it('rejects a package with more than one plush position', () => {
    // A hand edit cannot be allowed to smuggle a second plush position past Blender's rule.
    const pkg = parseScenePackage(packageZip({ ...validConfig, plush: [{ ...validConfig.plush }, { ...validConfig.plush }] }))
    expect(validateScenePackage(pkg)).toContainEqual(expect.stringMatching(/more than one plush position/i))
  })

  it('rejects an unknown format or version', () => {
    expect(validateScenePackage(parseScenePackage(packageZip({ ...validConfig, format: 'something-else' }))))
      .toContainEqual(expect.stringMatching(/format/i))
    expect(validateScenePackage(parseScenePackage(packageZip({ ...validConfig, formatVersion: 99 }))))
      .toContainEqual(expect.stringMatching(/version/i))
  })

  it('rejects a marker whose position or rotation is not a 3- or 4-tuple', () => {
    const pkg = parseScenePackage(packageZip({ ...validConfig, plush: { position: [0, 0], rotation: [0, 0, 0, 1] } }))
    expect(validateScenePackage(pkg)).toContainEqual(expect.stringMatching(/position/i))
  })

  it('rejects a custom object with no name', () => {
    const { name, ...unnamed } = validConfig.customObjects[0]
    void name
    const pkg = parseScenePackage(packageZip({ ...validConfig, customObjects: [unnamed] }))
    expect(validateScenePackage(pkg)).toContainEqual(expect.stringMatching(/name/i))
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run (from `d:\source_code\plushify\app`): `npx vitest run --config vitest.config.ts src/features/preview/scenePackage.test.ts`
Expected: FAIL — cannot resolve `./scenePackage`.

- [ ] **Step 3: Write the implementation**

Create `app/src/features/preview/scenePackage.ts`:

```ts
import { strFromU8, unzipSync } from 'fflate'
import type { Vec3 } from '../../types/project'

export const SCENE_FORMAT = 'plushify-scene'
export const SCENE_FORMAT_VERSION = 1

export interface SceneMarker {
  name?: string
  position: Vec3
  /** [x, y, z, w] quaternion. */
  rotation: [number, number, number, number]
  baseScale?: number
}

export interface SceneConfig {
  format: string
  formatVersion: number
  name: string
  /** Exactly one, or none. Never an array — see validateScenePackage. */
  plush?: SceneMarker | SceneMarker[]
  customObjects?: SceneMarker[]
}

export interface ScenePackage {
  config: SceneConfig
  /** Raw GLB bytes; the caller turns them into a blob URL for the loader. */
  geometry: Uint8Array
}

/**
 * Unzips a Plushify scene package. The Blender add-on writes scene.glb + scene.json; this reads
 * them back. Throws on a package that is not even shaped like one — validation of the *contents*
 * is a separate pass so the UI can list errors instead of catching an exception.
 */
export function parseScenePackage(bytes: Uint8Array): ScenePackage {
  const files = unzipSync(bytes)
  const json = files['scene.json']
  if (!json) throw new Error('This scene package has no scene.json.')
  let config: unknown
  try {
    config = JSON.parse(strFromU8(json))
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error('The scene.json in this package is not valid JSON.')
    throw error
  }
  const geometry = files['scene.glb'] ?? files['scene.gltf']
  if (!geometry) throw new Error('This scene package has no scene.glb.')
  return { config: config as SceneConfig, geometry }
}
```

Append the validator to the same file:

```ts
/**
 * Every reason this package cannot be used, or an empty array. The plush position is a singleton:
 * Blender refuses a second marker, and this check refuses a hand-edited package that smuggles one
 * in, so the rule cannot be bypassed on the way to the viewport.
 */
export function validateScenePackage(pkg: ScenePackage): string[] {
  const errors: string[] = []
  const { config } = pkg
  if (config.format !== SCENE_FORMAT) errors.push(`Unexpected scene format "${config.format ?? 'none'}" — expected "${SCENE_FORMAT}".`)
  if (config.formatVersion !== SCENE_FORMAT_VERSION) errors.push(`Unsupported scene version ${String(config.formatVersion ?? 'none')} — expected ${SCENE_FORMAT_VERSION}.`)
  if (Array.isArray(config.plush)) errors.push('This scene has more than one plush position; only one is allowed.')
  if (config.plush) errors.push(...validateMarker('plush position', Array.isArray(config.plush) ? config.plush[0] : config.plush))
  for (const object of config.customObjects ?? []) errors.push(...validateMarker(`custom object "${object.name ?? 'unnamed'}"`, object))
  return errors
}

function validateMarker(label: string, marker: SceneMarker): string[] {
  const errors: string[] = []
  if (!isTriple(marker.position)) errors.push(`The ${label} position must be three numbers.`)
  if (!isQuadruple(marker.rotation)) errors.push(`The ${label} rotation must be four numbers (a quaternion).`)
  return errors
}

function isTriple(value: unknown): value is Vec3 {
  return Array.isArray(value) && value.length === 3 && value.every((entry) => typeof entry === 'number')
}

function isQuadruple(value: unknown): value is [number, number, number, number] {
  return Array.isArray(value) && value.length === 4 && value.every((entry) => typeof entry === 'number')
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run --config vitest.config.ts src/features/preview/scenePackage.test.ts`
Expected: PASS (7 tests).

- [ ] **Step 5: Typecheck and commit**

Run: `npx tsc --noEmit -p tsconfig.app.json`

```bash
git add src/features/preview/scenePackage.ts src/features/preview/scenePackage.test.ts
git commit -m "feat: parse and validate plushify scene packages"
```

---

### Task 3: `scenes` table in Dexie

**Files:**
- Modify: `app/src/persistence/database.ts`

**Interfaces:**
- Consumes: `SceneConfig` from `../features/preview/scenePackage`
- Produces: `StoredScene`, `saveScene(scene: StoredScene): Promise<void>`, `listScenes(): Promise<StoredScene[]>`, `deleteScene(id: string): Promise<void>`

- [ ] **Step 1: Add the row type and table field**

In `app/src/persistence/database.ts`, add beneath the existing `../types/project` import:

```ts
import type { SceneConfig } from '../features/preview/scenePackage'
```

Add the interface immediately after the `StoredSnapshot` interface:

```ts
export interface StoredScene {
  id: string
  name: string
  /** The whole package blob, kept out of project documents so snapshots never clone megabytes. */
  zip: Blob
  config: SceneConfig
  createdAt: string
}
```

Add the table declaration next to `documentSnapshots`:

```ts
  scenes!: EntityTable<StoredScene, 'id'>
```

- [ ] **Step 2: Bump the schema to version 11**

Append after the `version(10)` line (the one with the `// Version 10 only introduces documentSnapshots` comment):

```ts
    // Version 11 only introduces scenes; existing rows are untouched, so no upgrade body.
    this.version(11).stores({ projects: 'id, updatedAt, name', importDrafts: 'id, updatedAt, status', documentSnapshots: 'id, projectId, capturedAt', scenes: 'id, createdAt' })
```

- [ ] **Step 3: Add the CRUD functions**

Append after `deleteImportDraft`:

```ts
export async function saveScene(scene: StoredScene): Promise<void> {
  await database.scenes.put(scene)
}

export async function listScenes(): Promise<StoredScene[]> {
  return database.scenes.orderBy('createdAt').reverse().toArray()
}

export async function deleteScene(id: string): Promise<void> {
  await database.scenes.delete(id)
}
```

- [ ] **Step 4: Typecheck and commit**

Run: `npx tsc --noEmit -p tsconfig.app.json`

No unit test: `fake-indexeddb` is not in `devDependencies` and these are one-line Dexie wrappers. Verified manually in Task 9 Step 5.

```bash
git add src/persistence/database.ts
git commit -m "feat: store imported scene packages in a scenes table"
```

---

### Task 4: `SceneModel` renderer component

**Files:**
- Create: `app/src/features/preview/SceneModel.tsx`

**Interfaces:**
- Consumes: a blob object URL string
- Produces: `SceneModel({ url }: { url: string })` — a `<primitive>` rendering the parsed glTF scene

- [ ] **Step 1: Write the component**

Create `app/src/features/preview/SceneModel.tsx`:

```tsx
import { useLoader } from '@react-three/fiber'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

/**
 * Renders an imported backdrop scene. The caller owns the blob URL's lifetime (create it next to
 * the active scene, revoke it when the scene changes) — `useLoader` caches the parsed result by
 * URL, so revoking after the first parse costs nothing.
 */
export function SceneModel({ url }: { url: string }) {
  const { scene } = useLoader(GLTFLoader, url)
  return <primitive object={scene} />
}
```

- [ ] **Step 2: Typecheck and commit**

Run: `npx tsc --noEmit -p tsconfig.app.json`

No unit test: the component only mounts inside a WebGL `<Canvas>`, which jsdom cannot provide (the same reason `viewportTools.test.tsx` scans `App.tsx` as text instead of rendering `Preview`). Exercised manually in Task 9 Step 5.

```bash
git add src/features/preview/SceneModel.tsx
git commit -m "feat: render imported glb backdrops in the viewport"
```

---

### Task 5: `SceneProvider` context

**Files:**
- Create: `app/src/features/workbench/sceneMode.tsx`

**Interfaces:**
- Consumes: `StoredScene`, `listScenes`, `saveScene`, `deleteScene` (Task 3); `parseScenePackage`, `validateScenePackage` (Task 2)
- Produces: `SceneLibrary`, `SceneProvider`, `useSceneMode(): SceneLibrary | undefined`, `EMPTY_SCENE_LIBRARY`

- [ ] **Step 1: Write the provider**

Create `app/src/features/workbench/sceneMode.tsx`:

```tsx
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { deleteScene, listScenes, saveScene, type StoredScene } from '../../persistence/database'
import { parseScenePackage, validateScenePackage } from '../preview/scenePackage'

export interface SceneLibrary {
  scenes: StoredScene[]
  activeSceneId: string | null
  activeScene: StoredScene | null
  /** Preset packages shipped with the app; choosing one imports it on the spot. */
  presets: { id: string; name: string }[]
  /** Custom-object name → percentage of its Blender base scale. Session-only. */
  customScales: Record<string, number>
  importErrors: string[]
  importScene: (file: File) => Promise<void>
  selectScene: (id: string | null) => void
  choosePreset: (id: string) => Promise<void>
  deleteScene: (id: string) => Promise<void>
  setCustomScale: (name: string, percent: number) => void
}

/**
 * Preset packages shipped with the app. They live under `src/assets/scenes` (not `public/`, which
 * Vite cannot glob), so adding one is a file drop — no manifest, no code change.
 */
const PRESETS = Object.entries(import.meta.glob('/src/assets/scenes/*.zip', { eager: true, query: '?url', import: 'default' })).map(([path, url]) => ({
  id: path.split('/').pop()!.replace(/\.zip$/, ''),
  name: path.split('/').pop()!.replace(/\.zip$/, '').replace(/[-_]/g, ' '),
  url: url as string,
}))

const SceneContext = createContext<SceneLibrary | undefined>(undefined)

export function SceneProvider({ children }: { children: ReactNode }) {
  const [scenes, setScenes] = useState<StoredScene[]>([])
  const [activeSceneId, setActiveSceneId] = useState<string | null>(null)
  const [customScales, setCustomScales] = useState<Record<string, number>>({})
  const [importErrors, setImportErrors] = useState<string[]>([])

  useEffect(() => { void listScenes().then(setScenes) }, [])

  const importScene = useCallback(async (file: File) => {
    try {
      const buffer = new Uint8Array(await file.arrayBuffer())
      const pkg = parseScenePackage(buffer)
      const errors = validateScenePackage(pkg)
      setImportErrors(errors)
      if (errors.length) return
      const scene: StoredScene = {
        id: `scene-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: pkg.config.name || file.name.replace(/\.zip$/i, ''),
        zip: new Blob([buffer], { type: 'application/zip' }),
        config: pkg.config,
        createdAt: new Date().toISOString(),
      }
      await saveScene(scene)
      setScenes((current) => [scene, ...current])
      setActiveSceneId(scene.id)
    } catch (error) {
      setImportErrors([error instanceof Error ? error.message : 'Could not read that scene package.'])
    }
  }, [])

  const removeScene = useCallback(async (id: string) => {
    await deleteScene(id)
    setScenes((current) => current.filter((scene) => scene.id !== id))
    setActiveSceneId((current) => (current === id ? null : current))
  }, [])

  const setCustomScale = useCallback((name: string, percent: number) => {
    setCustomScales((current) => ({ ...current, [name]: percent }))
  }, [])

  // Presets are chosen the same way as imports: unzip, validate, store. The stored row is what
  // the viewport renders, so a preset and an import are indistinguishable downstream.
  const choosePreset = useCallback(async (id: string) => {
    const preset = PRESETS.find((entry) => entry.id === id)
    if (!preset) return
    const existing = scenes.find((scene) => scene.id === `preset:${id}`)
    if (existing) { setActiveSceneId(existing.id); return }
    try {
      const response = await fetch(preset.url)
      const buffer = new Uint8Array(await response.arrayBuffer())
      const pkg = parseScenePackage(buffer)
      const errors = validateScenePackage(pkg)
      setImportErrors(errors)
      if (errors.length) return
      const scene: StoredScene = {
        id: `preset:${id}`,
        name: preset.name,
        zip: new Blob([buffer], { type: 'application/zip' }),
        config: pkg.config,
        createdAt: new Date().toISOString(),
      }
      await saveScene(scene)
      setScenes((current) => [scene, ...current])
      setActiveSceneId(scene.id)
    } catch (error) {
      setImportErrors([error instanceof Error ? error.message : `Could not load the ${preset.name} preset.`])
    }
  }, [scenes])

  const activeScene = useMemo(() => scenes.find((scene) => scene.id === activeSceneId) ?? null, [activeSceneId, scenes])
  const value: SceneLibrary = {
    scenes, activeSceneId, activeScene, presets: PRESETS, customScales, importErrors,
    importScene, selectScene: setActiveSceneId, choosePreset, deleteScene: removeScene, setCustomScale,
  }
  return <SceneContext.Provider value={value}>{children}</SceneContext.Provider>
}

export function useSceneMode() {
  return useContext(SceneContext)
}

/** Lets a consumer outside the provider destructure without optional chaining. */
export const EMPTY_SCENE_LIBRARY: SceneLibrary = {
  scenes: [], activeSceneId: null, activeScene: null, presets: [], customScales: {}, importErrors: [],
  importScene: async () => {}, selectScene: () => {}, choosePreset: async () => {}, deleteScene: async () => {}, setCustomScale: () => {},
}
```

- [ ] **Step 2: Typecheck and commit**

Run: `npx tsc --noEmit -p tsconfig.app.json`

```bash
git add src/features/workbench/sceneMode.tsx
git commit -m "feat: hold the scene library, presets and prop scales in a session context"
```

---

### Task 6: Wire the scene into `Preview` (App.tsx)

**Files:**
- Modify: `app/src/App.tsx`

**Interfaces:**
- Consumes: `SceneProvider`, `useSceneMode`, `EMPTY_SCENE_LIBRARY` (Task 5); `SceneModel` (Task 4)
- Produces: nothing new — `Preview` reads the context directly.

- [ ] **Step 1: Add `Suspense` to the React import**

Replace:
```ts
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
```
with:
```ts
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
```

- [ ] **Step 2: Add the new imports**

Replace:
```ts
import { RotateProvider, useRotateMode } from './features/workbench/rotateMode'
```
with:
```ts
import { RotateProvider, useRotateMode } from './features/workbench/rotateMode'
import { EMPTY_SCENE_LIBRARY, SceneProvider, useSceneMode } from './features/workbench/sceneMode'
import { SceneModel } from './features/preview/SceneModel'
```

- [ ] **Step 3: Lift the backdrop state into the context**

Replace (inside `Preview`, around line 386):
```ts
  const [backdropIndex, setBackdropIndex] = useState(0)
  const backdrop = VIEWPORT_BACKDROPS[backdropIndex]
```
with:
```ts
  // Backdrop + scene selection live in SceneProvider so they survive tool switches (Preview remounts
  // per tool via key={tool}). The built-in backdrops are the "Default" scene choice.
  const scene = useSceneMode() ?? EMPTY_SCENE_LIBRARY
  const { scenes, activeSceneId, importErrors, importScene, selectScene, choosePreset, deleteScene, setBackdropIndex, setCustomScale, customScales } = scene
  const backdropIndex = scene.backdropIndex
  const backdrop = VIEWPORT_BACKDROPS[backdropIndex]
  const activeScene = scene.activeScene
  const sceneActive = Boolean(activeScene)
  const sceneFileRef = useRef<HTMLInputElement>(null)
```

Note the two new context fields: `backdropIndex` and `setBackdropIndex` move into `SceneLibrary`. Add them to the interface in `sceneMode.tsx`:

```ts
  backdropIndex: number
  setBackdropIndex: (index: number) => void
```

and to `EMPTY_SCENE_LIBRARY`:

```ts
  scenes: [], activeSceneId: null, activeScene: null, presets: [], backdropIndex: 0, customScales: {}, importErrors: [],
```

and inside `SceneProvider`, replace `const [customScales, setCustomScales]` with:

```ts
  const [backdropIndex, setBackdropIndex] = useState(0)
  const [customScales, setCustomScales] = useState<Record<string, number>>({})
```

adding `backdropIndex, setBackdropIndex` to the `value` object.

- [ ] **Step 3b: Derive the model group transform (must come after `plushX`)**

`modelFrame` and `plushX` are declared further down `Preview` (around lines 409–413), so this block goes **after** them, not next to the state above. Replace:
```ts
  const plushX = comparison?.plushX ?? 0
  const humanX = comparison?.humanX ?? 0
```
with:
```ts
  const plushX = comparison?.plushX ?? 0
  const humanX = comparison?.humanX ?? 0
  // ponytail: the plush anchor replaces the frame offset wholesale, so a custom scene plus
  // compareScale (human reference) is an unsupported combination. Upgrade path: compose the
  // anchor with the comparison layout's offset instead of replacing it.
  const plushAnchor = activeScene?.config.plush && !Array.isArray(activeScene.config.plush) ? activeScene.config.plush : undefined
  const modelGroupPosition: Vec3 = plushAnchor ? plushAnchor.position : [modelFrame.offset[0] + plushX, modelFrame.offset[1], modelFrame.offset[2]]
  const modelGroupQuaternion = plushAnchor ? plushAnchor.rotation : undefined
```

The outer group's marker rotation **composes** with the inner group's existing `quaternion={resolvedStandRotation}` (the model's own up/front orientation), so the plush keeps its authored stance and only its placement in the scene changes. Leave the inner group alone — do not route the marker rotation through it.

- [ ] **Step 4: Render the scene and skip the built-in backdrop**

The active scene's geometry is stored as a ZIP blob; `Preview` turns it into a URL and revokes it when the scene changes. Replace:
```ts
<color attach="background" args={[backdrop.color]} /><fog attach="fog" args={[backdrop.color, frame.floorSize * 1.2, frame.floorSize * 3]} /><BackdropSync color={backdrop.color} />
```
with:
```ts
{!sceneActive && <color attach="background" args={[backdrop.color]} />}{!sceneActive && <fog attach="fog" args={[backdrop.color, frame.floorSize * 1.2, frame.floorSize * 3]} />}{!sceneActive && <BackdropSync color={backdrop.color} />}{sceneActive && sceneUrl && <Suspense fallback={null}><SceneModel url={sceneUrl} /></Suspense>}
```

Add the URL derivation alongside the state from Step 3 (it uses `activeScene`, so it can sit in the same block):
```ts
  const sceneUrl = useMemo(() => (activeScene ? URL.createObjectURL(activeScene.zip) : null), [activeScene])
  useEffect(() => () => { if (sceneUrl) URL.revokeObjectURL(sceneUrl) }, [sceneUrl])
```

- [ ] **Step 5: Apply the plush anchor to the model group**

Replace:
```ts
<group position={[modelFrame.offset[0] + plushX, modelFrame.offset[1], modelFrame.offset[2]]}>
```
with:
```ts
<group position={modelGroupPosition} quaternion={modelGroupQuaternion}>
```

- [ ] **Step 6: Mount `SceneProvider` above the workbench**

In `Editor`'s return (around line 836), replace the opening:
```ts
return <RotateProvider orientation={activeProject.sourceMesh.previewOrientation} onOrientationChange={(previewOrientation) => dispatchSoon({ type: 'set-preview-orientation', previewOrientation })}><>
```
with:
```ts
return <RotateProvider orientation={activeProject.sourceMesh.previewOrientation} onOrientationChange={(previewOrientation) => dispatchSoon({ type: 'set-preview-orientation', previewOrientation })}><SceneProvider><>
```

And replace the closing:
```ts
onExport={() => void exportProject()} />}</></RotateProvider>
```
with:
```ts
onExport={() => void exportProject()} />}</></SceneProvider></RotateProvider>
```

- [ ] **Step 7: Typecheck and commit**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Run: `npx vitest run --config vitest.config.ts src/features/preview/viewportTools.test.tsx`
Expected: the source-scan suite still passes — the flyout edits land in Task 7.

```bash
git add src/App.tsx src/features/workbench/sceneMode.tsx
git commit -m "feat: render imported scenes and place the plush at its marker"
```

---

### Task 7: Scene flyout UI — Default / Preset / Imported, prop sliders, errors

**Files:**
- Modify: `app/src/App.tsx` (replace the Scene flyout)
- Modify: `app/src/features/preview/SceneModel.tsx` (add the custom-scale applier)
- Modify: `app/src/features/preview/viewportTools.test.tsx` (add assertions for the new flyout)

**Interfaces:**
- Consumes: `SceneLibrary` (Task 5)
- Produces: nothing

- [ ] **Step 1: Replace the Scene flyout**

Replace the whole `ViewportTool` block that begins with `<ViewportTool icon="▦" label={\`Scene: grid` and ends with its matching `</ViewportTool>` (it sits between the stretch-heatmap tool and the Dimensions tool) with:

```tsx
<ViewportTool icon="▦" label={`Scene: grid ${showGrid ? 'on' : 'off'}, backdrop ${backdrop.name}${activeScene ? `, scene ${activeScene.name}` : ''}`} active={sceneMenuOpen || showGrid || backdropIndex !== 0 || Boolean(activeScene)} onClick={() => setSceneMenuOpen((open) => !open)}>{sceneMenuOpen && <div className="viewport-tool-menu scene" aria-label="Scene options"><button className={`scene-grid${showGrid ? ' active' : ''}`} type="button" aria-pressed={showGrid} onClick={() => setShowGrid((visible) => !visible)}>Grid {showGrid ? 'on' : 'off'}</button>{VIEWPORT_BACKDROPS.map((option, index) => <button key={option.name} className={backdropIndex === index && !activeScene ? 'active' : ''} type="button" aria-pressed={backdropIndex === index && !activeScene} onClick={() => { setBackdropIndex(index); selectScene(null) }}>{option.name}</button>)}<span className="scene-section-label">Presets</span>{scene.presets.map((preset) => <button key={preset.id} className={activeSceneId === `preset:${preset.id}` ? 'active' : ''} type="button" aria-pressed={activeSceneId === `preset:${preset.id}`} onClick={() => void choosePreset(preset.id)}>{preset.name}</button>)}<span className="scene-section-label">Imported</span><button className={activeScene ? '' : 'active'} type="button" aria-pressed={!activeScene} onClick={() => selectScene(null)}>None</button>{scenes.map((row) => <span key={row.id} className="scene-row"><button className={activeSceneId === row.id ? 'active' : ''} type="button" aria-pressed={activeSceneId === row.id} onClick={() => selectScene(row.id)}>{row.name}</button><button className="scene-delete" type="button" aria-label={`Delete ${row.name}`} onClick={() => void deleteScene(row.id)}>✕</button></span>)}<button className="scene-import" type="button" onClick={() => sceneFileRef.current?.click()}>Import…</button><input ref={sceneFileRef} className="scene-file-input" type="file" accept=".zip" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importScene(file); event.target.value = '' }} />{activeScene?.config.customObjects?.map((object) => <label key={object.name} className="scene-scale-row">{object.name}<input type="range" min={25} max={400} step={5} value={customScales[object.name] ?? 100} onChange={(event) => setCustomScale(object.name, Number(event.target.value))} /><output>{customScales[object.name] ?? 100}%</output></label>)}{importErrors.length > 0 && <span className="scene-import-error">{importErrors[0]}</span>}</div>}</ViewportTool>
```

The three built-in backdrop swatches become the **Default** group: picking one clears the active scene, so Default and Imported are mutually exclusive. Presets are a flat list read from `scene.presets`; Imported is `None` plus every stored package with a delete button. Only the custom objects of the *active* scene get sliders, and each slider is a percentage of the marker's Blender `baseScale`.

**Later change — presets are previews, not project data.** Choosing a preset used to import it, which meant a shipped scene could be saved into the project (and into the exported `.riverify`) on one click. Now nothing but **Import…** writes a scene to the document: the flyout's *Presets* group is `None` plus the shipped packages, where `None` is the project's own scene. (A separate `Default` button was dropped — with no imported scene it was indistinguishable from `None`.) The provider keeps the choice in session state (`presetId`) and its one loader effect takes the bytes either from the project scene's data URL or from a fetch of the preset, so a preset and an import are still indistinguishable downstream — only one of them is stored. Project scenes are imports only: picking one makes it the project's default scene (that part is saved), and the ✕ removes it.

**Later change — scenes belong to the physical-scale tools.** `SCENE_TOOLS` in `App.tsx` lists `Showcase` and `Size`; the `SceneProvider` takes an `enabled` flag from it, which the flyout reads as `scenesEnabled`. Everywhere else — cutter, pattern, color, marking — the scene lists are hidden and the provider loads nothing, so no package is fetched or unzipped and the viewport shows the plain backdrop.

- [ ] **Step 2: Add the custom-scale applier to `SceneModel.tsx`**

The custom objects live inside the loaded GLB, so the scale is applied by name once the scene has parsed. Append to `app/src/features/preview/SceneModel.tsx`:

```tsx
/**
 * Scales the scene's marked props. Each marker's world position and rotation are already baked
 * into the GLB by Blender; only the size is the app's to set, so this writes scale and nothing else.
 */
export function SceneCustomScales({ url, customScales }: { url: string; customScales: Record<string, number> }) {
  const { scene } = useLoader(GLTFLoader, url)
  useEffect(() => {
    scene.traverse((node) => {
      const percent = customScales[node.name]
      if (percent === undefined || !('scale' in node)) return
      node.scale.setScalar(percent / 100)
    })
  }, [scene, customScales])
  return null
}
```

Add the React import at the top of the file:

```tsx
import { useEffect } from 'react'
```

Then mount it beside `SceneModel` in `Preview` — update App.tsx Step 4's replacement to:

```ts
{sceneActive && sceneUrl && <Suspense fallback={null}><SceneModel url={sceneUrl} /><SceneCustomScales url={sceneUrl} customScales={customScales} /></Suspense>}
```

and update the App.tsx import:

```ts
import { SceneCustomScales, SceneModel } from './features/preview/SceneModel'
```

- [ ] **Step 3: Add the source-scan test**

In `app/src/features/preview/viewportTools.test.tsx`, add after the `merges grid and backdrop into one scene flyout` test:

```ts
  it('offers presets, imported scenes and a per-prop size slider', () => {
    // The flyout is the scene library's only entry point: Default presets, shipped presets,
    // imported packages with a delete button, and a resize slider for each marked prop.
    const strip = appSource.slice(appSource.indexOf('className="viewport-tools"'))
    expect(strip).toContain('scene.presets.map(')
    expect(strip).toContain('scenes.map(')
    expect(strip).toContain('choosePreset(preset.id)')
    expect(strip).toContain('scene-scale-row')
    expect(strip).toContain('accept=".zip"')
    expect(strip).toContain('scene-import-error')
  })
```

- [ ] **Step 4: Run the tests and commit**

Run: `npx vitest run --config vitest.config.ts src/features/preview/viewportTools.test.tsx src/features/preview/scenePackage.test.ts`
Expected: PASS.

```bash
git add src/App.tsx src/features/preview/SceneModel.tsx src/features/preview/viewportTools.test.tsx
git commit -m "feat: pick default, preset and imported scenes and resize their props"
```

---

### Task 8: Flyout CSS

**Files:**
- Modify: `app/src/App.css` (append after the existing `.viewport-tool-menu.scene .scene-grid` rule, around line 288)

**Interfaces:**
- Consumes: the class names introduced in Task 7 (`scene-section-label`, `scene-row`, `scene-delete`, `scene-import`, `scene-file-input`, `scene-scale-row`, `scene-import-error`)
- Produces: nothing

- [ ] **Step 1: Append the rules**

Directly after:
```css
.viewport-tool-menu.scene .scene-grid { grid-column:1 / -1; }
```
add:

```css
/* Scene flyout: the section labels span the row, as do the full-width import button and errors. */
.viewport-tool-menu.scene .scene-section-label { grid-column:1/-1; padding:4px 0 0; color:#5f716b; font:700 7px 'DM Mono',monospace; text-transform:uppercase; letter-spacing:.08em; }
/* Imported scenes: a name button with a compact delete button beside it. */
.viewport-tool-menu.scene .scene-row { grid-column:1/-1; display:flex; gap:3px; }
.viewport-tool-menu.scene .scene-row button:first-child { flex:1; min-width:0; text-align:left; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.viewport-tool-menu.scene .scene-row .scene-delete { flex:0 0 22px; color:#b7543f; }
.viewport-tool-menu.scene .scene-import { grid-column:1/-1; }
.viewport-tool-menu.scene .scene-file-input { display:none; }
/* Resizable props: label on the left, percentage on the right, slider between. */
.viewport-tool-menu.scene .scene-scale-row { grid-column:1/-1; min-height:26px; padding:5px 7px; display:flex; align-items:center; gap:6px; color:#82958e; background:#111816; font:700 7px 'DM Mono',monospace; text-transform:uppercase; }
.viewport-tool-menu.scene .scene-scale-row input[type="range"] { flex:1; accent-color:#72b8aa; }
.viewport-tool-menu.scene .scene-scale-row output { flex:0 0 32px; text-align:right; color:#dce5e1; }
.viewport-tool-menu.scene .scene-import-error { grid-column:1/-1; padding:4px 7px; color:#e08b7a; font:700 7px 'DM Mono',monospace; text-transform:none; }
```

- [ ] **Step 2: Verify the guardrail and commit**

`viewportTools.test.tsx` asserts the slice of `App.css` between `.viewport:after` and `.empty-preview` contains `radial-gradient` and not `linear-gradient`. These rules are appended to the `.viewport-tool-menu` block, far from that boundary, so the assertion is untouched.

Run: `npx vitest run --config vitest.config.ts src/features/preview/viewportTools.test.tsx`
Expected: PASS.

```bash
git add src/App.css
git commit -m "feat: style the scene list, presets and prop sliders in the flyout"
```

---

### Task 9: Full verification

**Files:**
- Modify: none

**Interfaces:**
- Consumes: everything above
- Produces: nothing

- [ ] **Step 1: Typecheck**

Run (from `d:\source_code\plushify\app`): `npx tsc --noEmit -p tsconfig.app.json`
Expected: no output.

- [ ] **Step 2: Full test suite**

Run: `npx vitest run --config vitest.config.ts`
Expected: all files pass. Record the count before and after — the delta must be exactly `+1 file` (`scenePackage.test.ts`) and `+7 tests`, with zero pre-existing tests broken.

- [ ] **Step 3: Lint**

Run: `npx oxlint`
Expected: no new errors.

- [ ] **Step 4: Production build**

Run: `npm run build`
Expected: succeeds. This is also the check that `three/addons/loaders/GLTFLoader.js` resolves through Vite's pipeline.

- [ ] **Step 5: Manual smoke test (the only check that covers the WebGL path)**

Requires a scene package produced by Task 1 Step 6.

1. `npm run dev`, open a project with a plush model.
2. Open the Scene flyout → confirm `Grid`, the three backdrop swatches, `Presets`, `Imported`, `None`, and `Import…` all render; no imported rows yet.
3. `Import…` → pick the `.zip` from Blender. Expect: the scene appears behind the plush, the plush sits at the `plushify.plush` marker, the built-in `<color>`/`<fog>` are gone, and the flyout lists the scene name with a `✕`.
4. Confirm the marked props have a slider each; dragging one resizes that prop only, in place, without moving it.
5. Click a backdrop swatch → the imported scene clears and the built-in backdrop returns (Default and Imported are mutually exclusive).
6. Switch tools (e.g. Pieces → Materials) and back — the selected scene and slider positions survive (this is what the provider buys).
7. Reload the page — the scene is still listed in the flyout (Dexie persistence) but starts unselected (session-only selection).
8. Click `✕` — the scene disappears and the viewport returns to the built-in backdrop.
9. `Import…` a file that is not a ZIP (e.g. a `.png`) → the flyout shows "This scene package has no scene.json." instead of crashing.
10. Hand-edit a copy of the ZIP: unzip it, add a second object to the `plush` field, rezip, import → the flyout shows "This scene has more than one plush position; only one is allowed." and the scene is not activated. This is the bypass guard the user asked for.
11. Toggle `Grid` while a scene is active — the floor and grid still render in world space.
12. Drop a `.zip` into `app/src/assets/scenes/`, restart the dev server → it appears under `Presets` with no code change, and choosing it activates it.

- [ ] **Step 6: Commit the plan**

```bash
git add docs/superpowers/plans/2026-10-12-viewport-scene.md
git commit -m "docs: plan the blender-authored viewport scene feature"
```

---

## Explicitly out of scope

| Not doing | Why |
|---|---|
| RAR as the package format | Proprietary: no stdlib writer in Python, no browser reader without a WASM unrar port, and the user needs third-party software just to open it. ZIP costs one line on each side. |
| OBJ as the geometry format | A flat mesh list cannot express the hierarchy, materials or embedded textures a backdrop scene needs. |
| Multiple plush positions per scene | Explicitly ruled out: the marker is a singleton, enforced in Blender and re-checked at import. |
| Carrying scale across for markers | Markers export position + rotation only; the app owns prop sizing through the resize slider. |
| Manual XYZ nudge sliders in the app | The Blender `plushify.plush` marker covers placement; in-app sliders would duplicate it. |
| `.gltf` + external `.bin`/texture files inside the ZIP | The add-on writes a single self-contained `.glb`. `parseScenePackage` accepts a `scene.gltf` fallback, but the add-on never produces one. |
| Scene in the print cover / `ModelSnapshot` | Different render path; not requested. |
| Scene selection or prop scales in project JSON, snapshots, or the export archive | Explicitly session-only per the agreed design. |
| Authoring preset packages | `app/src/assets/scenes/` starts empty; presets are additive and need no code change. |
| `compareScale` (human reference) combined with a custom scene | The plush anchor replaces the frame offset wholesale. Marked with a `ponytail:` comment in Task 6 Step 3b. |

## Self-review notes

- **Spec coverage:** Blender sidebar + export → Task 1. ZIP + `scene.json` → Tasks 1, 2. Singleton plush position → Task 1 (Blender refuses) and Task 2 (`validateScenePackage` rejects; smoke step 10 proves the bypass is caught). Position + rotation only → Task 1 (`marker_entry`) and Task 2 (`validateMarker`). Resizable custom objects → Task 5 (`customScales`), Task 7 (sliders + `SceneCustomScales`). Default / Preset / Imported flyout → Task 7. Presets extensible → Task 5 (`import.meta.glob`) + smoke step 12.
- **Format decisions recorded with reasons:** ZIP over RAR, GLB over OBJ — both in Global Constraints and the out-of-scope table.
- **Type consistency:** `SceneMarker` / `SceneConfig` / `ScenePackage` / `StoredScene` / `SceneLibrary` / `EMPTY_SCENE_LIBRARY` are each defined once and referenced by the same name everywhere. `StoredScene.zip` is the package blob; `ScenePackage.geometry` is the raw GLB bytes.
- **Known ordering hazard (fixed in-plan):** `modelGroupPosition` reads `modelFrame` and `plushX`, both declared *after* the backdrop state block in `Preview`. Task 6 Step 3b places the derivation after them to avoid a TDZ `ReferenceError`.
- **Known guardrail:** `viewportTools.test.tsx` scans `App.tsx` and `App.css` as text. Tasks 7 and 8 keep every existing assertion string intact and only add one test.
- **Two checks that cannot be automated:** the Blender add-on (needs a live Blender) and the WebGL render path (jsdom has no GL context). Both are covered by explicit manual steps.
