# PlushSim

Standalone preview: load a plush OBJ, read its existing seams, and see how it looks stuffed.

Not part of the Riverify app. Only the OBJ importer is shared (copied), see *Provenance* below.

## Run

```bash
npm install
npm run dev      # then open the printed http://localhost:5173 — do not open index.html from disk
npm test         # solver + real-sample pipeline checks
npm run build    # typecheck + production bundle in dist/
npm run preview  # serve that bundle over http
```

Opening `index.html` or `dist/index.html` with a `file://` URL cannot work: browsers block ES modules
and module workers on that protocol. The page says so instead of failing silently.

### VS Code

`F5` → **PlushSim Dev + Chromium**: dev server on `127.0.0.1:5174`, Chrome debug profile on `9223`, so it
never collides with Riverify (`5173` / `9222`).

**Launch Chromium for PlushSim** also works on its own — its `preLaunchTask` (`wait-for-plushsim`) starts
the dev server if nothing is listening, then waits for it. That task runs
`plushsim/scripts/ensure-dev-server.mjs`, which polls `127.0.0.1`, `localhost` and `::1` (the three can
disagree on Windows).

The task-started server is detached, so it outlives the debug session. Stop it with:

```bash
netstat -ano | findstr :5174     # note the PID
taskkill /PID <pid> /F
```

Drop an OBJ anywhere on the window, use **Open OBJ**, or **Load sample** (bundled 27k-triangle plush).

## What it does

The model you load is *already the sewn plush*, so the app does not re-run sewing. It deforms the
existing surface with four constraints, solved in a worker at 30 Hz:

| Constraint | What it adds |
| --- | --- |
| Distance, flat-pattern rest length, near-rigid | the cloth can bend, it cannot stretch past the pattern |
| Global volume, target `V₀ · (0.85 + 0.15 · stuffing)` | inflation up to the size the pattern was cut for |
| Seam edges lengthened by `seamPull` | gathered fabric at each stitch line |
| Elastic memory of the settled shape | the stuffing: holds the silhouette so gravity squashes instead of flattening |

The stuffed pose is the *rest* state; gravity and the floor deform it, and the stuffing pulls it back.
No single constraint can do that job — a pancake keeps its volume, so the volume term is blind to squash.
Contacts run inside the solve loop, and the shape the floor has already clipped is never recorded as the
stuffing's memory, or every re-settle would flatten the bottom a little further.

Sliders: **Stuffing** (0 floppy → 1 taut), **Seam pull**, **Softness**, **Gravity**. **Settle** runs
200 hard iterations; **Reset** restores the imported shape (the live sim re-settles from there).

Colours are per piece so seams are readable; seam lines are drawn from the UV seam edges.

## Numbers (measured on `public/samples/sample-plush.obj`)

13,627 verts · 27,244 tris · 40,870 edges · 1,588 seam edges · watertight (8 stray open edges).

| Step | Time |
| --- | --- |
| Import (parse + islands + seams) | ~350 ms |
| `buildSimMesh` (edges, flat rest, stitches) | ~340 ms |
| First settle (200 iterations) | ~340 ms |
| Live tick (4 iterations @ 30 Hz) | ~6.2 ms |

The sim runs in a worker, so the render thread stays at display rate. Parameter changes coalesce:
while the worker is busy a newer slider value replaces the queued one.

## Limits

- Hard cap: nothing above ~120k triangles (the solver cost is linear; it would just crawl).
- The volume constraint needs a closed surface. A sheet with no volume gets distance constraints only,
  and an import warning.
- Triangles wound inward are flipped automatically (`buildSimMesh`).
- The flat rest length comes from the UV layout. When the UVs are not a plausible flat pattern
  (median edge ratio outside 0.6–1.6) the 3D lengths are used instead and a warning is shown.
- Not simulated: self-collision, bending stiffness, fabric anisotropy, fur, sewing from the printable
  pattern.

## Provenance

Copied verbatim from `../app/src/geometry/` (Riverify), only the types import path changed:

| File | Change |
| --- | --- |
| `obj.ts` | added `processObj(source, { analyzePieces })` — the piece-equivalence matcher costs ~10 s on a real plush and only feeds piece names, so PlushSim disables it |
| `mirror.ts`, `pieceEquivalence.ts` | verbatim (imported by `obj.ts`) |
| `unfold.ts` | verbatim |

`src/import/types.ts` is the subset of Riverify's `types/project.ts` these files need. Not copied:
`seams.ts` (its only useful part here is `meshEdges`, which `sim/build.ts` does in 12 lines while
collecting per-edge usage), the packing/projection code, persistence, workers wrappers, fur, print.

If Riverify's `obj.ts` changes, re-copy and re-apply the `analyzePieces` flag. See `PLAN.md` §2.
