# Fur Bend Setting — How It Works

**Bend** (`bendDeg`, 0–90°, default **45°**) controls how much each fur strand curls over from standing upright to lying flat/combed against the surface.

---

## Pipeline Overview

```
ColorsEditor (slider) → furShell.ts (pack into aComb) → furMaterial.ts (vertex shader Bezier)
```

---

## Step-by-Step

### 1. UI → Radians (`furShell.ts:198`)
```ts
const bendRad = clamp(fur.bendDeg, 0, 90) * (Math.PI / 180)
```

### 2. Packed into the `aComb` Vertex Attribute (`furShell.ts:223-224`)
```ts
const tangent = strandTangent(n[i], napWorld)
combs.push(tangent.x, tangent.y, tangent.z, bendRad)
```

`aComb` is a `vec4`:
- **xyz** — **comb tangent**: unit direction the fur leans along the surface.
- **w** — `bendRad` (the bend angle in radians).

### 3. Comb Tangent Direction (`strandTangent`, `furShell.ts:158-165`)

Priority order:
1. **Authored nap** on the piece → project onto surface plane (perpendicular to normal). This is the "grain" direction.
2. **Fallback lean**: `normalize(0, -normal.z, normal.y)` (the clone's default; for a +Z-facing surface, straight down −Y).
3. **Never zero** — degenerate cases fall back to world up.

### 4. Vertex Shader: Quadratic Bezier Strand (`furMaterial.ts:47-56`)

```glsl
float furH = aShell / max(1.0, uShellCount - 1.0);  // 0 at root → 1 at tip
vec3 furNrm = normalize(normal);
vec2 furCurve = vec2(0.0, 0.6) * (2.0 * (1.0 - furH) * furH)   // upright control point
              + vec2(sin(aComb.w), cos(aComb.w)) * (furH * furH); // tip leans by bendRad
transformed = position + (furNrm * furCurve.y + aComb.xyz * furCurve.x) * aPile;
```

- **Root** (`furH = 0`): `furCurve = (0, 0)` → strand starts exactly on the skin.
- **Control point** at `(0, 0.6)` → lower 60% of the strand stays mostly upright.
- **Tip** (`furH = 1`): `furCurve = (sin(bendRad), cos(bendRad))` → tip points in the direction rotated by `bendRad` from the surface normal toward the comb tangent.

This shape **concentrates the curl near the tip**, which is what makes the coat read as hair instead of a uniformly swept surface.

---

## Visual Result by Value

| Bend | Tip Direction | Look |
|------|---------------|------|
| **0°** | Straight up along normal (`sin=0, cos=1`) | Fur stands straight up; no lean |
| **45°** (default) | 45° from upright toward comb tangent | Natural over-curl; reference look |
| **90°** | Fully along comb tangent, parallel to surface (`sin=1, cos=0`) | Fur lies flat; fully combed over |

> **Higher = flatter / more combed**  
> **Lower = more upright**

---

## Key Properties

- **Per-fabric** — each fabric has its own `bendDeg`.
- **Direction** — follows the piece's authored nap if present; otherwise a uniform downward lean.
- **No extra uniforms** — the angle rides in `aComb.w`, the direction in `aComb.xyz`; the shader needs no extra uniform for bend.
- **Works with nap** — if you draw a nap arrow on a piece, the bend leans *along that arrow*, not a fixed world axis.

---

## Related Files

| File | Role |
|------|------|
| `src/features/colors/ColorsEditor.tsx` | UI slider (0–90°) |
| `src/features/preview/furShell.ts` | `strandTangent()`, packs `aComb` |
| `src/features/preview/furMaterial.ts` | Vertex shader Bezier bend |
| `src/types/project.ts` | `FabricFurSettings.bendDeg` type |