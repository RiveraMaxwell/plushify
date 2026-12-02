# Lab UV view — "squared like Blender" — options & constraints

Decision record for the `/lab` UV flat view. The current UV renders warped / "expanding
uncontrollably." This doc captures what is safe to change and what is not, so we can decide
option A vs B without re-deriving everything.

**Status:** discussion only. Nothing decided or built. Lab code is currently the safe
`rebuildFromSeams`-driven version (see §Current state).

---

## Why the UV "expands uncontrollably"

`buildUvMapGeometry` (`app/src/geometry/uvMap.ts`) only **draws** whatever UVs already exist —
it does not invent scale. So the runaway scale is in the UV data itself, from two sources in
`rebuildFromSeams` (`app/src/geometry/seams.ts`):

1. **Scale mismatch.** Imported UVs are normalized ~0–1. When a cut splits a piece and it must
   re-project, `projectComponent` does an axis-aligned orthographic drop and uses the other two
   **3D vertex coordinates directly** as UV. Those are model-space units (tens/hundreds), not
   0–1. So re-projected pieces land at 3D scale while untouched pieces stay at 0–1 → the layout
   blows up inconsistently.

2. **Aspect distortion.** Dropping an axis preserves neither angles nor aspect. A triangle tilted
   off the chosen plane gets sheared/stretched. This is exactly what the stretch heatmap measures.

## What Blender actually does

Blender's unwrap (Smart UV / Unwrap) uses a **conformal (angle-preserving)** method — LSCM/ABF
family. Pieces look "squared" because it **preserves local aspect ratio**: a square patch of
surface stays square in UV, and pieces share consistent relative scale.

Important nuance: Blender is **not** normalizing each piece to fit a 1:1 box. It is **not
stretching** in the first place. "Squared" = aspect preserved, not "scaled into a square."

## The core constraint — UVs ARE the physical pattern

**This is the thing to never get wrong:** `model.uvs` *are* the real-world piece dimensions.
The physical plush you cut and sew is generated from the UVs
(`buildUvMapGeometry` → print/export). The 3D preview is derived; the UVs are the source of
truth for "turn it into IRL."

So:
- Any change to **actual UV coordinates** = change to the **physical pattern** (printed outlines,
  sizes). That is a change to the Cutter's real output.
- A change to the **display only** (how `buildUvMapGeometry` draws) leaves `model.uvs`, the
  Cutter's Pattern tab, and print/export byte-identical.

---

## Option A — display fit-to-grid normalize (view-only)

- **Effort:** small.
- **What it does:** rescales only inside the lab UV SVG rendering (the `viewBox` / point
  transform). Never touches `model.uvs`. Layout is fit to a tidy 0–1 grid / common scale.
- **Squared aspect?** Looks tidy, **no** — a sheared triangle stays sheared, just smaller.
- **Fixes heatmap distortion?** **No.**
- **Safe for IRL?** **Yes** — pure display, no real UV change. Cutter output unaffected.
- **Verdict:** a band-aid. Stops the runaway expansion but does not make curved pieces square.

## Option B — conformal unwrap (LSCM / ARAP) — the real fix

- **Effort:** real geometry work (boundary handling, degenerate faces, performance).
- **What it does:** replaces `projectComponent` with a conformal unwrap. Pieces become genuinely
  angle/aspect-preserving at consistent scale.
- **Squared aspect?** **Yes** — the Blender behavior.
- **Fixes heatmap distortion?** **Yes** — at the source. This is the same "Option B / projection
  improvement" already flagged in `docs/stretch-heatmap-all-red-root-cause.md` and
  `docs/stretch-heatmap-all-red-fix-plan.md`.
- **Safe for IRL?** **NO — this changes real UVs**, hence the physical pattern and the Cutter's
  output. Must be **isolated, opt-in, and gated behind a before/after visual comparison** so you
  can diff against current Cutter output before anything ships.
- **Verdict:** the only thing that actually delivers "squared like Blender." Treat as a separate,
  explicitly-approved change to the Cutter.

| | Effort | Squared aspect | Fixes heatmap | Changes real UVs |
|---|---|---|---|---|
| **A** display normalize | small | looks tidy, no | no | **no** (safe) |
| **B** LSCM/ARAP | large | **yes** | **yes** | **yes** (risky) |

---

## Current state (safe, verified)

- `/lab` 3D + UV are both driven by a live `rebuildFromSeams` of the current cut graph
  (`rebuildPreview` in `app/src/features/lab/Lab.tsx`), the same code `rebuildPattern` runs on
  Apply. Pieces that are still UV-connected reuse their good UVs (`preserveComponent`); only
  forced pieces re-project (`projectComponent`). This matches the workspace/Cutter UV view.
- **The lab is read-only / in-memory.** It imports only `getProject` + `listProjects` (pure reads);
  it never uses `useDocumentSession`/`saveProject`, so nothing persists. `rebuildPreview` results
  live in a local `useMemo` and are never written back. Refresh / cache reset wipes it. Original
  `test_file/*.riverify` and saved projects are untouched.
- `seams.ts` gained `export` on `pack` and `buildPattern` earlier — visibility only, zero logic
  change (`seams.test.ts` 7/7 pass). The lab no longer imports them.
- Open trade-off: `rebuildFromSeams` runs synchronously on the main thread per draft change
  (production does it in a worker). If the knife lags on large meshes, debounce or move to a worker.

## Recommendation

For the lab experiment, keep the view as-is or apply **A** only (safe). Keep **B** (LSCM) as a
separate, explicitly-approved change to the Cutter, gated behind a visual before/after, since it
alters the physical pattern.

## Open clarifier

"Stopped expanding" is solved by A. But which "squared" do you want?
- **aspect ratio preserved** (no stretching) → that is B, the real unwrap; or
- **each piece literally scaled to fit a 1:1 box** → that is a display behavior (A-variant).

