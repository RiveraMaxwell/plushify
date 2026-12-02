# Scene presets

Drop Riverify scene packages here — the Blender add-on's `.zip` (`scene.json` + `scene.glb`) — and
they show up in the viewport **Scene** flyout under *Presets*:

- **None** is the project's own scene — the plain backdrop — and is the only built-in choice.
- A preset from this folder is a *preview*: it is fetched when chosen and never written to the project,
  so a shipped scene cannot end up in an exported `.riverify`. Picking **None** goes back to the
  project's own scene.
- Scenes appear in the **Document showcase** and **Scale calibration** tools only; the cut, pattern,
  material and marking tools render against the plain backdrop.
- Only **Import…** adds a scene to the project. Imported scenes are project data: they autosave, export
  inside the `.riverify`, and the ✕ beside one in *Project scenes* removes it again.

- One `.zip` per scene. Nothing else belongs in this folder.
- The file name is the button label: `studio-shelf.zip` becomes **studio shelf**.
- `src/assets` rather than `public/`, because Vite cannot glob `public/`. The folder is read at build
  time, so a new zip needs a dev-server restart (or a reload after `vite build`).
- Nothing here yet is fine: the *Presets* section then shows only **Default** and **None**, and
  **Import…** in the same flyout takes a scene from anywhere on disk without touching this folder.
