# Fur Direction Integration Brainstorming

## Current State

### Colors (`app/src/features/colors/`)
- `ColorsEditor.tsx` → `FurControls` (UI sliders)
- Per-fabric `FabricFurSettings`: `pileLengthCm`, `density`, `structure`, `bendDeg` (0–90°), `lighting`
- `bendDeg` = strength of bend (0 = fur stands straight up, 90 = fur lies flat)

### Pattern (`app/src/features/pattern/` + `workbench/tools/PiecesTool.tsx`)
- `PatternPiece.direction?: [Vec2, Vec2]` — a two-point piece-local UV line (the "grain arrow")
- `PatternPiece.directionType?: 'stretch' | 'nap'` — arrow caps in UI, printed label on sheet
- `mirrored?: boolean` — set on copies generated with copy & flip
- `templateId?: number` — copies share their template's UV layout & fields

### Fur rendering (`app/src/features/preview/`)
- `furShell.ts` → builds an `InstancedBufferGeometry`; per-face attributes:
  - `aPile` (length), `aComb` (vec4 = tangent.xyz + bendRad), `aFur` (cut + tiling)
- `furMaterial.ts` → patches `MeshBasicMaterial`. Vertex shader (line 50):
  ```glsl
  vec2 furCurve = vec2(0.0, 0.6) * (2.0*(1.0-furH)*furH) + vec2(sin(aComb.w), cos(aComb.w)) * (furH*furH);
  transformed = position + (furNrm * furCurve.y + aComb.xyz * furCurve.x) * aPile;
  ```
  = quadratic Bézier: leaves root upright, leans tip toward `aComb.xyz` by `aComb.w` radians.

## Big Reveal: This Is ~90% Already Wired

`furShell.ts:208–216` already reads `piece.direction` and pushes it through the UV→world Jacobian into `aComb.xyz`:

```ts
const direction = pattern
  ? piecesById.get(face.pieceId)?.direction ?? piecesById.get(resolvedId)?.direction
  : undefined
let nap: Vec2 | undefined
if (direction) {
  const dx = direction[1][0] - direction[0][0], dy = direction[1][1] - direction[0][1]
  const len = Math.hypot(dx, dy)
  if (len > 1e-6) nap = [dx / len, dy / len]
}
const napWorld = nap ? napWorldDirection(p, uv, nap) : undefined
```

And `strandTangent` (line 158) projects that world nap onto the surface tangent plane and stores it as `aComb.xyz`. `combs.push(tangent.x, tangent.y, tangent.z, bendRad)` at line 224 already carries `bendDeg` (in radians) as `aComb.w`.

**So "nap arrow → fur leans that way" already works end-to-end.** The only missing piece of the brainstorm is `directionType: 'stretch'` semantics.

## Not-Bug Finding

I initially flagged `representativePieceId` (`types/project.ts:273`) as a possible template-chain bug — it doesn't follow multi-level `templateId` chains. Confirmed safe: `normalizeProject.ts` forces every copy's `templateId` to be the id of an actual template (`isPatternTemplate` asserts `(templateId ?? id) === id`). The chain is always one link deep. Not a bug.

## What Remains To Do

### 1. Plumb `directionType: 'stretch'` → halve effective bend (pending)

The nap vector is already normalized and projected into `aComb.xyz`. For stretch, halve the bend angle at build time — zero shader changes:

```ts
// furShell.ts, near line 198
const bendDeg = clamp(fur.bendDeg, 0, 90)
const isStretch = (piecesById.get(face.pieceId)?.directionType
                ?? piecesById.get(resolvedId)?.directionType
                ?? 'nap') === 'stretch'
const bendRad = (nap && isStretch ? bendDeg * 0.5 : bendDeg) * (Math.PI / 180)
```

Rationale: on a stretch axis, the same total lean splits into two symmetric directions, so a strand can only lie at half the angle from vertical. Only halve when a nap vector is actually driving `aComb.xyz` — with no authored direction, the fallback lean is arbitrary and halving is meaningless.

### 2. Mirrored pieces (SHIPPED — real bug, was NOT auto-handled)

I earlier claimed the Jacobian auto-flips mirrored copies. **That was wrong.** The mirror axis is not always a UV u-flip, so the copy's own UV triangles can differ from the template's in ways Jacobian alone cannot resolve. `geometry/uvMirror.ts` exists precisely for this: it measures each copy's UV linear map from the mesh. The debug overlay (App.tsx:562) has always applied this map; the fur shell did NOT. Result: mirrored pieces showed a "correct" debug arrow but the fur bent the wrong way — matching the reported bug.

Fix (shipped): extracted a shared helper `resolveFurNap` in `app/src/features/preview/furNapDirection.ts` that:
1. Reads the template's authored `piece.direction`.
2. Applies `applyUvMap(mirroredUvMaps.get(piece.id), grain)` for mirrors.
3. Normalizes and returns the UV-frame nap (undefined when no direction / zero-length).

Both `createFurShell` and `useDirectionTexture` now call the SAME function. Any drift between "what pattern data implies" and "what the mesh shows" is now impossible by construction. New tests: `furNapDirection.test.ts` (10 cases including a real mirrored mesh via `mirroredUvMaps`) and a `furShell.test.ts` integration asserting the copy's `aComb.xyz` is world-flipped vs the template.

### 3. Debug overlay in Color (added → used to catch bug → REMOVED)

Roughly the debug flow: I initially wired the Color workspace's `<Preview>` into `DirectionOverlayContext.Provider` (a small helper `DirectionOverlayProvider` in PiecesTool) so the arrows the pattern workspace already draws would show inside Color — giving a live reference for "which way should the fur lean?".

That exposed the real bug (see §2) — mirrored copies showed correct arrows but wrong fur. Once the shell was fixed to consume the same resolver, keeping arrows overlaid on the Color workspace added UI clutter without signal (the Pattern workspace already shows them). Reverted cleanly: no `DirectionOverlayContext` reference remains in `MaterialsTool.tsx`.

**Kept from that detour:**
- `useDirectionTexture` in `App.tsx` (Pattern tool) now calls `resolveFurNap` too. So its arrows stay equal to what the shell bends, including on mirrors.

## Performance

No shader change. No new uniform. No new attribute — `aComb` already carries `tangent.xyz + bendRad` per-vertex. Adding the stretch factor = one Map lookup per face at build time, skipped when the direction is undefined. Total: ~5 lines of JS.

## Files Touched This Session

| File | Change | Status |
|---|---|---|
| `app/src/features/preview/furNapDirection.ts` (new) | Shared nap resolver: reads template `piece.direction`, applies `mirroredUvMaps` remap, normalizes. Single source of truth for shell + Pattern overlay. | ✅ shipped |
| `app/src/features/preview/furNapDirection.test.ts` (new) | 10 tests: template pass-through, copy inheritance, mirror remap, degenerate cases, real mirrored mesh via `mirroredUvMaps` | ✅ shipped |
| `app/src/features/preview/furShell.ts` | Uses `resolveFurNap` + `mirroredUvMaps(model, pattern)` — mirrored copies now bend correctly | ✅ shipped (bug fix) |
| `app/src/features/preview/furShell.test.ts` | Integration asserting the copy's `aComb.xyz` is world-flipped vs the template | ✅ shipped (bug fix) |
| `app/src/App.tsx` (`useDirectionTexture`) | Uses `resolveFurNap` so arrows match the shell's nap. Color tool opt-in REMOVED. | ✅ shipped |
| `app/src/features/workbench/tools/MaterialsTool.tsx` | Color workspace arrow debug opted **back out** (fixed bug made it redundant) — file restored to no overlay context reference | ✅ reverted |
| `app/src/features/workbench/tools/PiecesTool.tsx` | `DirectionOverlayProvider` helper was added then removed. Original shape restored. | ✅ reverted |
| `app/src/features/preview/furShell.ts` | Read `directionType` next to `direction`; halve `bendRad` on stretch with a real `nap` | pending |
| `app/docs/fur-bend-setting.md` | Extend pipeline diagram to include `mirroredUvMaps` step | pending |

## Open Questions

- [ ] Should `directionType: 'stretch'` also affect `structure` (clumping)? Probably **not** — structure is a noise frequency, directionType is a geometric axis; keep independent.
- [ ] Halve in JS at build time, or as a flag in the shader? JS = zero runtime cost, no shader recompile, easiest to test. Only pick shader if we later want mixed nap + stretch **on the same face**.
- [ ] Fallback when `direction` is authored but degenerate (`len < 1e-6`) — currently no nap → uniform lean. **Do not** halve. The `nap &&` guard above already handles this.
- [ ] Printed sheet: `printLayout.ts:133` already emits both NAP and STRETCH arrows. No change.

## Answered (User Decisions)

- **Stretch halves effective bend:** yes, implemented as `bendRad *= 0.5` at build time, gated by a real `nap` vector.
- **Mirrored pieces:** rely on existing `mirroredUvMaps` / `isMirroredCopy` machinery — no new logic.
- **Performance / per-piece attributes:** already the design; acceptable.

## Follow-up 2: Fake directional lighting now follows the backdrop

Not a direction fix, but landed in the same file. `bakeShade` used a hard-coded `0.42 + 0.58 * d`; the
shadow floor is now the `shade_floor` picked by the ▨ Backdrop toggle: Dark **0.30**, Grey **0.42**
(historical), Light **0.70**. Peak stays 1.0, and `lighting: false` on a fabric still fully flattens the
coat — the backdrop value only moves the *lit* branch.

Thread: `VIEWPORT_BACKDROPS[i].shadeFloor` → `<Model furShadeFloor>` → `createFurShell(..., pileScale,
shadeFloor)` → `bakeShade(normal, floor)` returns `floor + (1 − floor) * d`. `DEFAULT_SHADE_FLOOR = 0.42`
keeps every other caller (tests, snapshots) at the pre-change pixel budget.

Cost per ▨ cycle is one `createFurShell` rebuild (a couple of milliseconds on a plush mesh): the value
is baked into `geometry.attributes.color`, no shader recompile, but the `useMemo` dep on `furShadeFloor`
fires a fresh build. Grey → Light is very visible; Dark → Grey is subtle (0.30 vs 0.42) — matching how
those backdrops were chosen (Grey is the clone-matched reference, Dark the product default).


## Suggested Next Step (smallest diff possible)

Color-tool arrow overlay has been reverted (bug is now fixed for mirrored pieces, arrows on the fur edit screen added noise). Pattern tool overlay remains, and now shares the same `resolveFurNap` code as the shell.

Still pending: the `directionType: 'stretch'` halving — a ~5-line addition to `furShell.ts` (read the type alongside the direction, halve `bendRad` when nap + stretch), plus the corresponding test case.

---
*Brainstorming notes; not a spec yet.*