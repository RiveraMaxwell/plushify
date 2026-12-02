# fur-threejs (piellardj) — technique notes

Repo ships only a built bundle (`docs/script/main.min.js`); GLSL decoded from it.
Demo: https://piellardj.github.io/fur-threejs/ · "shells and fins", three.js ShaderMaterial.

> **Read this first: `plushify-fur-shaders.txt`.** The repo already contains the *real*
> Plushify product's fur renderer under `plushify-reference/`, and it is a different design from
> fur-threejs in the ways that matter. See [Plushify's own renderer](#plushifys-own-renderer-the-real-target).

## Structure — three meshes per fur object

- `support` — the opaque skin (base surface) so you never see through the coat.
- `shells` — `setShellHeights(heights[])`: **one mesh + one material clone per shell**, N = `shellsCount`
  (default **50**, driven by the "Quality" slider). Heights are evenly spaced:
  `0.05 * maxLength * (i + 1) / shellsCount`.
- `fins` — vertical curtains hung from the skin: each surface vertex is duplicated into a
  base (height 0) and tip (height 1) vertex via a per-vertex `height` attribute; the shader
  extrudes it along the combed normal by `0.8 * height * maxShellHeight`. Gives silhouette strands.

## Shell vertex shader (obfuscated names resolved)

```glsl
uniform mat4  combMatrix;      // aaaa   - rotation applied to the normal ("comb" direction)
uniform float shellHeight;     // fjfef  - this shell's offset
uniform float maxShellHeight;  // ffsdfs - tallest shell (for relative position)
varying vec3  viewNormal;      // aaac
varying float relHeight;       // aaad = shellHeight / maxShellHeight
varying vec2  uv;              // aaae

void main(void) {
    vec3 dir = (combMatrix * vec4(normal, 0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position + shellHeight * dir, 1.0);
    viewNormal = (modelViewMatrix * vec4(normal, 0.0)).xyz;
    relHeight  = shellHeight / maxShellHeight;
    uv = uv;
}
```

Fin vertex shader is the same with `position + 0.8 * height * maxShellHeight * dir` and `relHeight = height`.

## Shared fragment shader — the part that makes it look like fur

```glsl
uniform sampler2D colorPattern; // aaah      - fur color / pattern (white = unicolor mode)
uniform sampler2D strandNoise;  // fqsdfsdf  - R = per-strand length, G = per-strand shade
uniform float noiseTiling;      // kfssdsf   - "Density" slider
uniform float smoothness;       // yuzohbo   - pow(smoothness + 0.5, 2)
uniform float maxAO;            // fghgfhf   - 0.7 default
uniform vec3  tint;             // dqsdqsd
uniform float time, windStrength; // fpsdfl, lkjjfoih - simplex-3D-noise wind sway

vec4  noise = texture2D(strandNoise, noiseTiling * uv);
vec4  pattern = texture2D(colorPattern, uv);
float strandLen = max(0.01, noise.r);            // this strand's length as a fraction of the pile
float t = relHeight / strandLen;                 // relative position along the strand
if (t >= 1.0) discard;                           // <-- ragged silhouette: shells past the strand die
float ao = maxAO + (1.0 - maxAO) * 0.9 * t * t;  // roots are ~30% darker
vec3  color = pattern.rgb * tint * noise.g * ao * light;
float alpha = pow(1.0 - t, smoothness);          // fade to the tip
gl_FragColor = vec4(color, alpha);
```

Fake lighting, in their words `// wrong but looks fine`:

```glsl
vec3 lightPosition = normalize(vec3(1, 0.2, 1));
float dotLight = dot(lightPosition, normalize(viewNormal));
float light = 0.8 + 0.1 * (0.5 + 0.5 * dotLight) + 0.1 * pow(max(0.0, dotLight), 6.0);
```

## Slider -> shader mapping

| Demo control | Uniform / effect |
|---|---|
| Length | `maxLength`, scales all shell heights |
| Density | `noiseTiling` — noise UV tiling, i.e. **more/thinner strands**, NOT layer count |
| Quality | `shellsCount` — number of shell meshes (default 50) |
| Smoothness | alpha exponent `pow(t + 0.5, 2)`; default 0.5 -> exponent 1.0 -> **linear** |
| Comb | `combMatrix = makeRotationX(-0.65 * PI/2 * brush)` — leans every normal the same way |
| Texture / Color | `colorPattern` (or white + `tint`) |
| Render mode | toggles shells / fins groups visibility (debug) |

Defaults: `maxAo .7, shellsCount 50, smoothness .5, brush 0, maxLength 1.5, density 1.5`.
Shells are `transparent = true` but rely on `discard` (alpha test), so depthWrite stays on.

## Gap analysis vs our `furShell.ts`

| | fur-threejs | ours today |
|---|---|---|
| Layers | 50 shells, 50 draw calls | 1-8 layers, **1 draw call** (merged) |
| Displacement | GPU, along combed normal | CPU, along area-weighted smoothed normal |
| Strand shape | noise `discard` per fragment | none (smooth translucent puff) |
| Root AO | `0.7 + 0.27 * t^2` | none |
| Tip alpha | `pow(1 - t, k)` | `t * 0.6` linear (= their default k) |
| Color | pattern texture x tint x noise.g | per-fabric solid in vertex RGB |
| Comb/bend | rotation matrix | `bendDeg` stored, not visual |
| Support mesh | separate | our opaque base model |

## Live demo inspection (2026-09-05)

State read from the running page (chair scene, texture mode, autorotate on):

| Control | Value | Meaning in the shader |
|---|---|---|
| Length | 2.75 | `maxLength`; tallest shell = `0.05 * 2.75` = 0.1375 world units |
| Density | 12 | noise UV tiling — the noise texture repeats 12x across the mesh's UV |
| Smoothness | 0.50 | alpha exponent `pow(0.5+0.5, 2)` = **1.0 → linear fade** |
| Comb | 0.50 | normal rotation `-0.65 * 90deg * 0.5` = **-29deg around X** |
| Quality | 60 | **60 shell meshes** |
| Render mode | Full | shells + fins both visible |

## Anatomy of `resources/textures/noise.png` (the actual asset)

Measured with `fur-clone/compare-noise.mjs` (decodes the PNG, reports per-channel mean, range,
level count and neighbour delta) rather than eyeballed. 256x256 RGBA:

| ch | mean | range | share > 0.5 | levels | neighbour delta |
|---|---|---|---|---|---|
| R | 0.489 | 0.00-1.00 | 52.6% | 16 | **0.171** |
| G | 0.970 | 0.63-1.00 | 100% | 6 | 0.046 |
| B | 0.000 | - | - | 1 | 0.000 |
| A | 1.000 | - | - | 1 | 0.000 |

- **R = strand length** (fraction of the pile this strand reaches). Bimodal: green regions ≈ 0
  (short undercoat hairs, discarded by almost every shell) and yellow blobs ≈ 1 (full-length
  guard hairs). That single trick is what produces the fringe of uneven hairs on the silhouette
  instead of a smooth puff. Neighbour delta 0.171 puts the blobs at **~6 texels**, i.e. fine
  speckle with small clusters - *not* the 13-23px tufts the clone originally generated.
- **G = per-strand shade** multiplier on the color. It is *not* a 0..1 ramp: it lives in
  0.63..1.00 with mean 0.970, so only ~8% of strands are visibly darker, and their delta of 0.046
  says those dark strands are ~2-texel speckles rather than patches. Neighbouring strands differ
  slightly in brightness → the streaky, non-flat coat surface.
- **B and A are unused** (B is constant 0).

Blobby (not per-pixel) still matters, but the ceiling is much higher than assumed: pure white
noise on a binary field would measure 1.0, the reference sits at 0.171, the first clone attempt at
0.043. The gap that made the clone look like felt instead of hair was 4x in scale.

One texture therefore drives both the silhouette (R) and the surface pattern (G).

## What the reference renders show

- `sphere.jpg`: face-on you see combed flow lines + shade variation; at the rim, individual
  hairs of clearly different lengths. No onion banding despite only shells.
- `chair.jpg`: ragged silhouette, darkened roots, and the color pattern goes slightly fuzzy at
  the edges because it is sampled per strand.

## Architecture insight — why they can afford 60 shells

`setShellHeights()` reuses **one geometry** and clones the material per shell, varying only the
`shellHeight` uniform. 60 shells = 60 draw calls but **1x vertex data**.

Our `furShell.ts` merges every layer into one geometry, so it duplicates vertices per layer:
8 layers x ~10k faces = 240k verts; 60 layers would be 1.8M. We cannot raise the layer count
this way. The matching move is `InstancedMesh` with a per-instance `shellHeight` attribute:
1x geometry, 1 draw call, N layers, and the discard happens in the fragment shader.

## Revised plan

1. **Cheap lift, no shader** (current CPU shell): root AO `rgb *= 0.7 + 0.3 * t^2`, and use
   `bendDeg` to rotate the displacement direction (their "Comb").
2. **Real fix**: instanced shells + procedurally generated blobby strand-noise texture
   (canvas, no shipped asset) + `onBeforeCompile` on `MeshBasicMaterial` doing
   `if (relHeight > noise.r) discard;` — our per-vertex alpha already carries `relHeight`.
   Then raise layers to ~24-48 and turn `depthWrite` back on (alpha-test, not blending).


1. **Root AO in vertex RGB** - `rgb *= 0.7 + 0.3 * t * t` per layer. ~2 lines, free at runtime.
2. **Comb / `bendDeg`** - rotate the smoothed normal by `bendDeg` before displacing. ~5 lines,
   kills the dormant slider. Their version leans everything toward one world axis.
3. **Noise strand cut** - the big one. Per-pixel version: patch `MeshBasicMaterial` with
   `onBeforeCompile`, sample a tiled noise texture, `discard` when `vertexAlpha > noise.r`
   (our vertex alpha already encodes the layer's relative height). Keeps one draw call and needs
   one small procedural noise texture. CPU fallback: drop whole shell triangles past a hashed
   strand length - coarser (triangle granularity) but zero shader work.
4. **Density semantics** - consider density -> strand tiling (their reading) instead of layer count.

## Plushify's own renderer (the real target)

`plushify-reference/` is a capture of the shipping plushify.net editor. Its fur renderer lives in
`assets/Cfx3vxne.js` (JS side) and `assets/Dapc2S232.js` (the two shaders, extracted with
`sdd-workspace/extract-shaders.mjs` into `sdd-workspace/plushify-fur-shaders.txt`). It is shells
only, instanced, and its parameter meanings are **not** the same as fur-threejs's.

### JS side

```js
new InstancedMesh(geometry, shaderMaterial, 64);
geometry.setAttribute('shellIndex', new InstancedBufferAttribute(new Float32Array(64), 1)); // 0..63
// per-vertex: position, uv, color, tangent(vec4), furLength, furDensity, furSmoothness,
//             furDirection, furComb, doubleSide
const shells = Math.max(1, Math.min(64, Math.round(surfaceArea / 3e-4)));
mesh.count = shells;
material.uniforms.shellCount.value = shells;
```

- **1 draw call for the whole coat**, 1x vertex data. Shell count is derived from surface area,
  capped at 64.
- `polygonOffset` (factor 2) plus a `colorWrite:false` shadow-proxy mesh at factor 4.
- Two canvas textures: `markingsTexture` (painted artwork) and `furLengthTexture` (painted
  per-region fur length, alpha channel = "no fur here").
- `noiseTexture` is a shipped asset, sampled for **R only**.

### Shaders, resolved

```glsl
// vertex - the strand is a quadratic Bezier, so comb bends it along its length
vec2 control = vec2(0.0, 0.6);
vec2 getStrandPosition(float t, float angle) {
  vec2 tip = vec2(sin(angle), cos(angle));
  return control * (2.0*(1.0-t)*t) + tip * (t*t);
}
float shellOffset = shellIndex / float(shellCount);
vec3 alternatingNormal = normal * mix(1.0, mix(-1.0, 1.0, mod(shellIndex,2.0)), doubleSide);
vec3 bitangent = cross(alternatingNormal, tangent.xyz) * tangent.w;
vec3 groom = tangent.xyz*cos(-furDirection) + bitangent*sin(-furDirection);
vec2 c = getStrandPosition(shellOffset, furComb);
pos = position + alternatingNormal*c.y*furLength + groom*c.x*furLength;

// fragment - one noise sample, two independent cut tests
float noiseScale = exp2(vFurSmoothness) / pow(baseFurLength, 0.75);
float furLength = texture2D(noiseTexture, vUv*uvAreaFactor*noiseScale).r;   // triplanar if uv==0
if (step(furLength, vShellOffset) + step(furLength, 1.0-vFurDensity)*step(1e-5, vShellOffset) > 0.5)
  discard;
if (step(1e-5, furLengthTex.a) * step(1e-5, vShellOffset) > 0.5) discard;    // painted bald patch
float blending = smoothstep(0.3, 1.0, vShellOffset);
baseColor *= mix(1.0, mix(0.7, 1.0, blending), applyDarken);                 // root AO, floor 0.7
gl_FragColor = vec4(baseColor * pow(vIntensity, 0.8), 1.0 - blending);
```

### What each Plushify parameter actually does

| Plushify field | Reference meaning | fur-threejs equivalent | our `furShell.ts` today |
|---|---|---|---|
| `pileLengthCm` → `furLength` | extrusion distance along the curve | Length | pile, linear |
| `density` (0..1) | **cut strands whose noise.R < 1-density** - fraction of strands rendered | *nothing like it* | **layer count** (`density / DENSITY_LAYERS`) |
| `structure` → `furSmoothness` | `exp2()` on the noise tiling - strand thickness/clumpiness | Density (tiling) | `STRUCTURE_SPREAD` vertex jitter |
| `bendDeg` → `furComb` | Bezier tip angle, bends over the strand's length | Comb (constant rotation) | stored, unused |
| - | `furDirection` - tangent-space grain | none | grain texture exists |
| - | `shellCount` from surface area | Quality slider | fixed by density |

### Consequences for the port

1. **No fins.** The reference product is shells-only. The clone's fin/card machinery is not needed
   to match it, and neither is a second geometry.
2. **`density` as layer count is a divergence from the reference, not a simplification of it.**
   The reference maps density to a strand-fraction discard and derives the shell count from
   surface area. Our `layers = round(density / DENSITY_LAYERS)` changes the meaning of a stored
   document field.
3. **Instancing is already proven at 64 shells** with 1 draw call. The "merged geometry duplicates
   vertices per layer" ceiling in `furShell.ts` disappears with `InstancedMesh` + `shellIndex`.
4. **`bendDeg` should drive a Bezier, not a constant rotation.** That is what makes a comb angle
   read as a curl instead of a lean.
5. **Root AO floor is 0.7 in both** fur-threejs and Plushify - the reference agrees with the demo
   here, which is a good sign for the clone's `uAO = 0.7`.
6. **Shading is a rim term** `pow(max(dot(n,v), dot(-n,v)), 0.8)`, not directional light. Neither
   the demo nor the clone does this; the clone's baked lambert is a third design.
