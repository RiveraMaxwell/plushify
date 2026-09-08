import { FrontSide, MeshBasicMaterial, type DataTexture } from 'three'

// Shader patch for the instanced shell coat, ported from the validated clone (fur-shader.mjs) and
// adapted to per-fabric data: the clone drove pile/comb/tiling/cut from single uniforms because its
// demo had one material for the whole object, but here every face carries its own fabric, so those
// four values ride in as per-vertex attributes (aPile, aComb, aFur) built by furShell.ts. The clone's
// spatial Pattern toggle is dropped (fabric colour comes from the vertex `color` attribute, not a
// pattern); in its place a subtle tip-vs-root hue tint (uTwoTone) adds pile depth without a second colour.

export interface FurUniforms {
  uShellCount: { value: number }
  uNoiseTex: { value: DataTexture }
  uNoiseJit: { value: number }
  uAO: { value: number }
  uTwoTone: { value: number }
}

/** Root AO floor and the tip-vs-root tint strength, all hard-coded (plan §2.3). */
export function createFurUniforms(noiseTex: DataTexture, shells: number): FurUniforms {
  return {
    uShellCount: { value: shells },
    uNoiseTex: { value: noiseTex },
    uNoiseJit: { value: 0.5 / Math.max(1, shells - 1) },
    uAO: { value: 0.7 },
    uTwoTone: { value: 0.6 },
  }
}

const VERT_PARS = `
attribute float aShell;
attribute float aPile;
attribute vec4 aComb;
attribute vec2 aFur;
uniform float uShellCount;
varying float vRel;
varying vec3 vObjPos;
varying vec3 vObjNrm;
varying vec2 vFur;
`

// position = surface point, normal = smoothed fur direction, aShell = per-instance index, so one
// geometry and one material draw the whole stack. The strand is a quadratic Bezier (control point
// still upright at (0, 0.6), tip leaning by aComb.w), so the fur leaves the skin upright and curls
// over near the ends - which is what makes a combed coat read as hair rather than a swept surface.
// aComb.xyz is the unit comb tangent (already perpendicular to the normal), aPile the per-fabric
// length, so no normalize is needed and at furH = 1 this collapses to the constant-rotation direction.
const VERT_MAIN = `
float furH = aShell / max(1.0, uShellCount - 1.0);
vec3 furNrm = normalize(normal);
vec2 furCurve = vec2(0.0, 0.6) * (2.0 * (1.0 - furH) * furH) + vec2(sin(aComb.w), cos(aComb.w)) * (furH * furH);
transformed = position + (furNrm * furCurve.y + aComb.xyz * furCurve.x) * aPile;
vRel = furH;
vObjPos = position;
vObjNrm = furNrm;
vFur = aFur;
`

const FRAG_PARS = `
uniform sampler2D uNoiseTex;
uniform float uNoiseJit;
uniform float uAO;
uniform float uTwoTone;
varying float vRel;
varying vec3 vObjPos;
varying vec3 vObjNrm;
varying vec2 vFur;
`

// Inserted right after <color_fragment>, so diffuseColor already carries the fabric colour times the
// baked lighting written into the vertex color. vFur.x is the density cut threshold (a percentile of
// the strand-length distribution) and vFur.y the world-space noise tiling, both constant across a face.
// The noise is sampled by triplanar mapping from the object-space surface position (vObjPos), weighted
// by the surface normal (vObjNrm), so strand size is constant across pieces instead of tracking each
// piece's UV scale. Three texture fetches per fragment - the coat is heavily overdrawn, so this is the
// main per-fragment cost; a best-plane (single fetch, hard axis switch) variant is the fallback if it
// ever measures too slow. The first step() cuts a fragment above its own strand tip; the second cuts
// strands shorter than the density threshold, but never on the skin shell (vRel == 0), which stays an
// opaque base. uNoiseJit is half a shell step: without it every shell's cut edge is a hard contour and
// the coat shows concentric rings.
const FRAG_MAIN = `
vec3 triw = abs(vObjNrm); triw /= max(1e-5, triw.x + triw.y + triw.z);
vec4 furNoise = texture2D(uNoiseTex, vObjPos.zy * vFur.y) * triw.x
              + texture2D(uNoiseTex, vObjPos.xz * vFur.y) * triw.y
              + texture2D(uNoiseTex, vObjPos.xy * vFur.y) * triw.z;
float strandLen = max(0.01, furNoise.r + (furNoise.b - 0.5) * 2.0 * uNoiseJit);
float furCut = step(strandLen, vRel) + step(strandLen, vFur.x) * step(1e-5, vRel);
if (furCut > 0.5) discard;
diffuseColor.rgb *= mix(1.0, furNoise.g, 0.9);
diffuseColor.rgb *= uAO + (1.0 - uAO) * 0.9 * vRel * vRel;
// Two-tone pile (rec #6): a subtle cool-root / warm-tip hue shift so a solid coat reads as layered
// hair rather than flat fabric. It tints the fabric colour already in diffuseColor (never a second
// colour), so per-fabric authoring survives; uTwoTone scales it (0 = off). Brightness falloff stays
// the AO line above's job, so this only nudges hue and the two complement instead of doubling up.
vec3 furTint = mix(vec3(0.85, 0.90, 1.08), vec3(1.10, 1.03, 0.90), vRel);
diffuseColor.rgb *= mix(vec3(1.0), furTint, uTwoTone);
`

const VERT_PATCHES: ReadonlyArray<readonly [string, string]> = [
  ['#include <common>', VERT_PARS],
  ['#include <begin_vertex>', VERT_MAIN],
]

const FRAG_PATCHES: ReadonlyArray<readonly [string, string]> = [
  ['#include <common>', FRAG_PARS],
  ['#include <color_fragment>', FRAG_MAIN],
]

/** Fail loudly instead of silently rendering an unpatched, flat, opaque coat. */
function inject(src: string, patches: ReadonlyArray<readonly [string, string]>, stage: string): string {
  for (const [anchor, code] of patches) {
    if (!src.includes(anchor)) throw new Error(`fur shader: '${anchor}' missing from three's meshbasic ${stage} shader`)
    src = src.replace(anchor, `${anchor}\n${code}`)
  }
  return src
}

/** Applies the two shader patches to a compiled meshbasic program (structural type so it is testable without three's Shader export). */
export function patchFurShader(shader: { vertexShader: string; fragmentShader: string }): void {
  shader.vertexShader = inject(shader.vertexShader, VERT_PATCHES, 'vertex')
  shader.fragmentShader = inject(shader.fragmentShader, FRAG_PATCHES, 'fragment')
}

/**
 * A MeshBasicMaterial patched into a shell-fur renderer. The uniforms object is shared by reference
 * with the compiled program, so a quality change is a single write to uShellCount/uNoiseJit plus a new
 * geometry.instanceCount - no recompile. Cull front-only: a shell is a closed surface, so its far
 * hemisphere hides behind its near one (the model's winding is assumed outward, as the base mesh relies
 * on it too; if holes appear on a flipped mesh, this is the line to switch to DoubleSide).
 *
 * Drawn as opaque, depth-writing alpha-TESTED geometry, not blended transparency. The strand gaps are
 * removed with `discard` in the fragment shader and every surviving strand fragment is opaque, so
 * `depthWrite: true` lets the near shells occlude the far ones (self-occlusion). Blending with
 * `depthWrite: false` instead let the whole pile see through itself to the flat root layer, which read
 * as a translucent, cheap veil; the ragged silhouette now comes from the tip `discard`, not an alpha fade.
 */
export function createFurMaterial(uniforms: FurUniforms): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ vertexColors: true, depthWrite: true, side: FrontSide, toneMapped: false, fog: false })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    patchFurShader(shader)
  }
  return material
}
