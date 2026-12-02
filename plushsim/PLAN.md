# PlushSim — plan (separate from Riverify)

Goal: load a 3D plush model, read its **existing seams**, and show a simulated *stuffed* result so you can judge how the sewn plush will actually look.

This folder is a standalone app. Riverify stays untouched; we only borrow its importer.

---

## 1. TL;DR decision

| Question | Answer |
| --- | --- |
| Copy all of `/app`? | **No.** ~950 lines of pure TypeScript, zero React. |
| Full cloth sim (flat panels → sew → inflate)? | **No.** Wrong tool, see §3. |
| What we simulate instead | **XPBD on the sewn mesh**: stuffing pressure + seam pinch + gravity. |
| Stack | `three` + TypeScript + Vite. **No React, no fiber, no drei, no Dexie, no router, no physics engine.** |
| Cost | ~4 days, ~1,200 new LOC + ~950 copied. |

---

## 2. What to copy (and nothing else)

Riverify's importer is already a hand-written OBJ reader — three's `OBJLoader` is not used anywhere in the app. So this is a straight file copy, not a re-implementation.

| From (`app/src/…`) | Lines | Why it's needed |
| --- | --- | --- |
| `geometry/obj.ts` | 305 | OBJ → `{vertices, uvs, faces, pieceId, seamMask}`; also normalizes to max-extent 1 and centres. Gives us **seams for free** (`findSeamMasks` = UV-island borders). One added option: `analyzePieces: false`. |
| `geometry/unfold.ts` | 57 | Flat rest layout (`unfoldTargets`). Same corner order as the render buffer → directly usable as rest pose. |
| `geometry/mirror.ts` | 163 | Imported by `obj.ts`; keep to avoid a fork. |
| `geometry/pieceEquivalence.ts` | 110 | Same. |
| `types/project.ts` (subset) | ~60 | `Vec2/Vec3/MeshFace/PatternPiece/ProjectModel` + `meshEdgeKey` + `representativePieceId`. |

Total ~695 lines copied, ~9 lines added. Put `// copied from app/src/geometry/obj.ts @ <commit>` at the top of each and sync manually.

**Not copied, on purpose:**

- `geometry/seams.ts` (222 lines). PlushSim never rebuilds a UV layout — the seams it needs are already
  in `seamMask`, and the only helper it used from this file (`meshEdges`, 12 lines) is folded into
  `sim/build.ts`, which counts per-edge usage at the same time. Copying the packing/projection/decoration
  code would have been 200 lines of dead weight.
- `App.tsx` → `createSeamGeometry` (40 lines of React component). `view/seamLines.ts` rebuilds the same
  segment list in 20 lines against the solver's index space.
- `processObj`'s equivalence pass is skipped: it took **10.7 s** on the sample to produce piece names we
  do not print. That is the whole reason `analyzePieces` exists.

**Do NOT copy:** `persistence/*`, `hooks/*`, `features/*`, `workers/processModel.ts`, `fur*`, `print/*`, `lab/*`, `clipper-lib`, `fflate`, `meshoptimizer`, `dexie`, `react`, `@react-three/*`.

> Trade-off noted: a purpose-built 90-line OBJ reader (positions + UVs + island split) would be smaller, but it would drift from Riverify's importer and from the seams the user actually sees in the editor. Copying is the cheaper *correct* option.

---

## 3. Why not a real cloth simulation

A true sim is: cut the mesh into flat panels, place them in 3D, stitch seam edges with soft constraints, then inflate. Problems here:

1. **The input mesh is already the sewn result.** Simulating sewing can only converge back to the mesh you loaded, minus accuracy. Everything you'd pay for (sewing solver, seam-pair detection, panel placement, self-collision) buys zero information.
2. The bundled sample is 27,244 triangles / 13,627 verts (`app/public/samples/sample-plush.obj`, 2.4 MB). Self-collision at that density in WASM is seconds per frame; in JS it's minutes.
3. Cloth-from-patterns is where plush sims die: seam pair matching is ambiguous, panels interpenetrate before inflation, tuning is per-model.
4. It needs a WASM physics dep (Rapier/Ammo) — the one thing we can avoid entirely.

**The delta the user actually wants** is not "does it sew" — the mesh proves that. It is: with *this* seam layout, how ballooned / puckered / saggy does the plush get at *this* stuffing level. That is a deformation problem on fixed topology, and it is cheap.

---

## 4. Simulation model

XPBD (position-based dynamics, extended) on the shared-vertex mesh, in a worker.

### State
- `pos: Float32Array(3·V)` — V = 13,627 for the sample
- `prev: Float32Array(3·V)` — velocity + render interpolation
- `edges: Uint32Array(2·E)` — unique mesh edges, E ≈ 40,866 (3 per tri, deduped)
- `rest: Float32Array(E)` — rest length
- `isSeam: Uint8Array(E)` — from `seamMask` / `seamEdges`
- `faces: Uint32Array(3·T)` — normals + volume

### Constraints per step (dt = 1/30 s, 4 iterations; the volume term runs every other iteration)

1. **Distance (structural)** — every edge. Compliance from the "softness" slider (plush knit is soft: 1e-4 … 1e-3). Produces belly sag and shoulder bulges under gravity.
2. **Stuffing (global volume, XPBD gas constraint)** — `C = V − V₀`, `V₀ = V_init · (1 + stuffing)`. Gradient = per-face normal · area / 3, one scalar λ per iteration. This is the whole "plush vs. empty shell" difference, ~27k faces/iter ≈ 0.3 ms.
3. **Seam pinch** — seam-edge rest lengths shortened by `seamPull · 0.15`, plus a 1-D Laplacian smoothing pass *along* the seam polyline. Inflating a panel whose boundary is artificially short produces the pleated pucker at the stitch line — the detail that stops the result from reading as a balloon.
4. **Gravity + floor** — constant accel, floor clamp, tangential friction 0.6. Squashed bottom.
5. **Damping** — velocity × 0.98 per step.

Skipped deliberately (add only if it looks wrong): bending/dihedral constraints (upgrade path: seam-adjacent edges only), self-collision, fabric anisotropy, fur coupling.

### Parameters (v1 UI)

| Slider | Range | Default | Effect |
| --- | --- | --- | --- |
| Stuffing | 0–1 | 0.5 | fill level; the sewn pattern caps the size |
| Seam pull | 0–100 % | 30 | pucker depth |
| Softness | 0–100 % | 45 | compliance |
| Gravity | 0–2 | 0.5 | squash |
| Settle | button | — | 200 hard iterations, snap to rest |
| Reset | button | — | back to imported shape |

No centimeters anywhere. `modelToPhysicalScale` does not exist in a standalone app; gravity is a unitless strength, stuffing/softness are ratios. Physical units buy nothing for a visual judgement call.

Gravity, stuffing and the fabric all had to be re-based on measurements from the sample (13.6k vertices,
81k faces), because three of the v1 assumptions were physically wrong:

- **The pattern is the ceiling on size.** Edges are pinned to the length the pattern was cut to
  (flat/model ratio 1.01 at the median), so the sewn shell cannot hold much past the volume the model
  already has. The volume target is `V₀ · (0.85 + 0.15 · stuffing)`; asking for 1.5 V₀ made the volume
  term grind against inextensible edges forever. Fabric stretch at the 99th percentile is ~4 %.
- **Stretch does not follow the softness slider.** It is a fixed near-rigid compliance (1e-6). Softness
  is how much the *stuffing* gives, not how far the cloth stretches.
- **A volume constraint cannot hold a pose.** Squash is isochoric — the measured pancake
  (1.34 × 0.16 × 2.53) is still 1.0 V₀. The stuffing is modelled as elastic memory of the shape the
  plush settles into (shape matching on the vertices), so gravity at 0.4 costs 1 % of height at
  stuffing 1 and 6 % at stuffing 0, and the body recovers to its settled height when gravity returns
  to 0. An opposite-vertex bending constraint was tried first and did not resist at all (h 0.21 vs
  0.15 without it).
- **XPBD multipliers are per-timestep.** Carrying them across frames turned them into a force
  integrator, and the soft end of the softness slider detonated the surface.
- **Contacts belong inside the iteration loop, and the floor must never shape the stuffing memory.**
  The volume projection pushes the belly outward — downward at the bottom — so a contact applied once
  at the end of a step lops off whatever crossed the floor since. `settle()` then recorded that clipped
  shape as the plush's own silhouette, so every Settle (or slider drag) flattened a little more, the
  body got shorter, the floor ate a higher band, and it ratcheted upward until only the top was round.
  Settle now relaxes a silhouette from memory with no gravity and no floor, snapshots *that*, and only
  then lets gravity and contact deform it — so re-settling is idempotent (measured: `h` 0.9967 →
  0.9972 and volume 0.925 constant over seven settles).

These are guarded in `src/sim/sample.test.ts` (shape ±10 % over 300 ticks, p99 stretch < 1.15, volume
< 1.01 V₀, both ends of the softness slider finite, re-settling idempotent) and `src/sim/solver.test.ts`.

---

## 5. Architecture

```
plushsim/
  PLAN.md
  package.json          # three, typescript, vite, vitest
  index.html
  src/
    main.ts             # dropzone → import → mount viewport + controls
    import/             # copied, paths adjusted, header comment per file
      types.ts
      obj.ts
      mirror.ts
      pieceEquivalence.ts
      seams.ts
      unfold.ts
    sim/
      build.ts          # ProcessedObj → SimMesh (shared verts, edges, seam flags, rest pose)
      solver.ts         # pure functions, no three import, no DOM
      worker.ts         # message loop: init | setParams | settle | step
      client.ts         # owns the worker, double-buffers positions to the renderer
      solver.test.ts
    view/
      renderer.ts       # WebGLRenderer, OrbitControls from three/addons, MeshBasicMaterial vertexColors
      fabric.ts         # per-piece fabric color (same rule as Riverify's snapshotMesh)
      seamLines.ts      # LineSegments overlay from copied createSeamGeometry
    ui/
      controls.ts       # 4 sliders + 2 buttons, plain DOM
```

Data flow:

```
File → text → processObj()                    (main thread, ~60 ms for 2.4 MB)
     → buildSimMesh()                          (shared verts, edges, rest, isSeam)
     → worker.init(positions, edges, faces, rest, isSeam)
     → worker.settle(200)                      (one-off, ~0.5 s)
     → loop @30 Hz: worker.step(10) ──transfer──▶ renderer (lerp at display rate)
```

Simulation is a **fixed 30 Hz**; the renderer lerps between the last two sim states. Nobody can tell a plush runs at 30 Hz and it halves the CPU budget.

---

## 6. Performance (built and measured)

Sample: 13,627 verts · 27,244 tris · 40,870 edges · 1,588 seam edges · watertight (8 stray open edges).

| Step | Measured |
| --- | --- |
| Import (`processObj`, no equivalence pass) | ~350 ms |
| `buildSimMesh` (edges, flat rest, stitch search) | ~340 ms |
| First settle, 200 iterations | ~340 ms |
| Live tick, 30 Hz | see below |

Per tick, in Node on this machine (identical code, no DOM):

| Iterations | ms/tick | Where it goes |
| --- | --- | --- |
| 4 (shipped default) | **6.2** | ~1.55 ms per Gauss-Seidel iteration |
| 6 | 9.8 | |
| 8 | 12.9 | |
| 10 | 16.0 | |

So the whole budget is ~1.55 ms × iterations, and 4 iterations at 30 Hz costs **~19 % of one core** in a
worker. Scaling is linear and predictable: 120k triangles would be ~9× → too slow, hence the cap.

What changed against the original estimate: the volume gradient is the expensive pass, so it now runs
every other iteration, and the seam "Laplacian" was dropped — lengthening the seam rest lengths alone
produces the gathering, so there is no per-seam pass at all.

Contingencies still on the shelf:

1. **Settle-then-hold** — already what parameter changes do: 40 iterations once, then 4/tick.
2. 8 iterations / 24 Hz above 40k tris. (Not implemented; the 4-iteration default is already conservative.)
3. **Hard cap:** ~120k tris. (Not enforced yet — the UI would simply crawl. `ponytail:` add a guard when
   someone actually loads one.)

`ponytail:` ceiling — upgrade path is `meshoptimizer`'s simplifier for the *sim* mesh only, rendering the
full-res one. Both come from one buffer today, so that needs a second mesh.

No WASM, no GPU compute, no physics engine. All flat typed arrays, so if 6 ms ever bites, the same code
compiles to WASM unchanged.

---

## 7. Stages and acceptance checks

| # | Stage | Check | Status |
| --- | --- | --- | --- |
| 0 | Importer + viewport | `sample-plush.obj` loads, seam overlay visible | **done** — build + preview server smoke-tested |
| 1 | Solver core | `solver.test.ts`: closed sphere inflates toward the stuffing target, deflates when under-filled, no NaN, floor respected, stitched panels stay together, seam pull adds fabric | **done** — 7/7 pass |
| 2 | Live sim | Worker + coalescing client + sliders; one request in flight so a slow mesh cannot build a backlog | **done** — `sample.test.ts` covers import→settle→step on the real sample |
| 3 | Look pass | Side-by-side against the original: stitch gathering + sagging base, not a balloon | **needs a human eyeball** — the numbers are right (0.995 V₀ at stuffing 0.5, 1.515 V₀ at 1.0) but "does it read as a plush" is a visual call |
| 4 | Polish | README, sample button, reset, seam toggle, warnings, drag-drop | **done** |

**Kill criteria (unchanged):** if stage 3 cannot be distinguished from a scaled balloon after a day of
tuning, the seam-pucker approach is wrong and we revisit (next candidate: per-panel inflate with
seam-adjacent stiffening).

Note for stage 3: the sample is watertight, so its 1,588 seam edges are *interior* edges. Lengthening
them pushes the two sides apart along the stitch, which reads as a raised, tight seam rather than a
pleat. Pleating needs split panels (duplicated vertices) — `splitSphere` in the tests covers that case.

---

## 8. Risks

| Risk | Mitigation |
| --- | --- |
| Looks like a balloon | Seam pinch + gravity are mandatory, not polish. Stage 3 is the go/no-go |
| Copied files drift from Riverify | Header comment with source path + commit; `obj.ts` carries one documented `analyzePieces` flag to re-apply. Only move to an npm workspace `packages/geometry` if it bites twice |
| Dense user meshes | Not enforced. Measured cost is ~1.55 ms per iteration scaling linearly, so the 4-iteration default is safe to ~50k tris and the cap should be added at 120k |
| Worker transfer overhead | The worker sends a copy (`positions.slice()`), not a transfer. 163 KB at 30 Hz is cheaper than ping-pong ownership and removes a class of bug |
| Open mesh (non-closed) | Detected via edge use count; the volume term is inert, and a hole over 0.5 % of edges raises a warning |
| Normalized units | `processObj` normalizes to max-extent 1, so all sim lengths are in normalized units. Ratios only — do not add a cm-based physics config |

---

## 9. Deliberately not in v1

Sewing from the printable pattern, cloth tearing, self-collision, fur on the simulated surface, export back to Riverify, multi-model scenes, undo. Add when a real use case shows up.

