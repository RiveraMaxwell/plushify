import { BufferAttribute, Color, InstancedBufferAttribute, InstancedBufferGeometry, Vector3 } from 'three'
import { representativePieceId } from '../../types/project'
import { mirroredUvMaps } from '../../geometry/uvMirror'
import type { FabricColor, PatternPiece, ProjectModel, Vec2, Vec3 } from '../../types/project'
import { buildStrandNoise, mulberry32, FUR_NOISE_SEED } from './furNoise'
import { resolveFurNap } from './furNapDirection'

// Instanced shell coat, ported from the validated clone (sdd-workspace/fur-clone). Where the old
// renderer merged `faces x layers x 3` displaced vertices on the CPU, this emits ONE surface (base
// positions, smoothed normals, UVs, per-vertex fabric colour) plus an `aShell` instance index; the
// vertex shader in furMaterial.ts inflates each instance up the pile. Quality is then a single
// `instanceCount`, not a rebuild. The four per-fabric fields ride in as per-vertex attributes because
// every face can carry a different fabric: aPile (length), aComb (comb tangent + bend), aFur (cut, tiling).

/** Ceiling on the shell stack. Instanced, so this costs attribute floats, not materials or draw calls. */
export const MAX_SHELLS = 128
/** Shells drawn before the viewport Quality control overrides it (the "Normal" preset). */
export const DEFAULT_SHELLS = 24
/** Preview-only pile exaggeration. The physically-calibrated cm pile reads thin next to the stylised
 * clone (whose coat is ~2.5x longer relative to the object), so the render multiplies pile by this to
 * look fluffy. The stored `pileLengthCm` stays physical; only the preview geometry is scaled. */
export const FUR_PREVIEW_FLUFF = 2.5
/** Noise repeats across a piece at structure 0; positive structure clumps (fewer), negative fluffs (more). */
const BASE_TILING = 10
/** Key light direction for the cheap baked NdotL written into vertex colour, matching the scene's main light. */
const LIGHT_DIR: Vec3 = [0.45, 0.85, 0.3]

const clamp = (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value))

// Sorted strand-length values as the shell shader actually sees them (the R channel jittered by the
// dither channel), cached on first use. The length channel is bimodal with a ~38% short-undercoat
// floor, so a raw threshold snaps between length classes; the per-strand dither jitter is what lets
// density thin smoothly within a class, so the percentiles are taken over the jittered value. The
// reference jitter uses DEFAULT_SHELLS; changing quality shifts the removed fraction by only a few
// percent, because the density thresholds land near the undercoat's centre where half the cluster
// lies on each side.
let strandCutTable: Float32Array | undefined
function sortedStrandLengths(): Float32Array {
  if (!strandCutTable) {
    const { size, data } = buildStrandNoise({ size: 256, rand: mulberry32(FUR_NOISE_SEED) })
    const jit = 0.5 / Math.max(1, DEFAULT_SHELLS - 1)
    const lengths = new Float32Array(size * size)
    for (let i = 0; i < lengths.length; i++) {
      const len = data[i * 4] / 255
      const dither = data[i * 4 + 2] / 255
      lengths[i] = Math.max(0.01, len + (dither - 0.5) * 2 * jit)
    }
    strandCutTable = lengths.sort()
  }
  return strandCutTable
}

/**
 * Map a density percentage (0..100 = "render the longest N% of strands") to the strand-length
 * threshold the shell shader cuts on. The naive `1 - density/100` over-cuts badly because the
 * strand-length channel is skewed: density 75 discarded ~45% of strands, not 25%. This returns the
 * matching percentile of the real distribution, so density means what it says. density 100 -> 0 (a
 * solid coat); density 0 -> the longest strand (only the opaque skin shell shows, no protruding pile).
 */
export function strandLengthCut(density: number): number {
  const keep = clamp(density, 0, 100) / 100
  if (keep >= 1) return 0
  const sorted = sortedStrandLengths()
  return sorted[Math.min(sorted.length - 1, Math.floor((1 - keep) * sorted.length))]
}

/**
 * Scale factor converting a per-piece UV tiling into a world-space repeat density. The fur noise is
 * sampled from object-space position (see furMaterial's triplanar lookup), so tiling must be expressed
 * in repeats per model unit. Multiplying by sqrt(total UV area / total surface area) keeps the average
 * strand density the old per-piece UV tiling produced, while making it uniform across pieces (no more
 * per-piece unwraps or pole pinching changing hair size).
 */
function worldTilingScale(model: ProjectModel): number {
  let uvArea = 0
  let surfaceArea = 0
  const ab = new Vector3()
  const ac = new Vector3()
  const cross = new Vector3()
  for (const face of model.faces) {
    const [a, b, c] = face.vertices
    const va = model.vertices[a], vb = model.vertices[b], vc = model.vertices[c]
    ab.set(vb[0] - va[0], vb[1] - va[1], vb[2] - va[2])
    ac.set(vc[0] - va[0], vc[1] - va[1], vc[2] - va[2])
    surfaceArea += cross.crossVectors(ab, ac).length() * 0.5
    const ua = model.uvs[face.uvs[0]], ub = model.uvs[face.uvs[1]], uc = model.uvs[face.uvs[2]]
    uvArea += Math.abs((ub[0] - ua[0]) * (uc[1] - ua[1]) - (uc[0] - ua[0]) * (ub[1] - ua[1])) * 0.5
  }
  return surfaceArea > 1e-9 ? Math.sqrt(uvArea / surfaceArea) : 1
}

/**
 * Per-vertex normals area-weighted over incident faces, welded by POSITION (not vertex id). The shells
 * displace along these instead of flat face normals so neighbouring faces stay welded - otherwise the
 * shell stack splays apart along every shared edge, leaving a bald gap where the fur looks "cut off".
 * Welding by id is not enough: plush pieces are separate UV islands that duplicate the same seam corner
 * under different ids, and the harness sphere is non-indexed, so coincident corners must be matched by
 * their rounded position (exactly like the clone's smoothNormals) to stay smooth.
 */
function smoothedNormals(model: ProjectModel): Map<number, Vector3> {
  const keyOf = (v: Vec3) => `${Math.round(v[0] * 1e4)},${Math.round(v[1] * 1e4)},${Math.round(v[2] * 1e4)}`
  const byPosition = new Map<string, Vector3>()
  const accumulate = (pos: Vec3, normal: Vector3) => {
    const key = keyOf(pos)
    const entry = byPosition.get(key)
    if (entry) entry.add(normal)
    else byPosition.set(key, normal.clone())
  }
  for (const face of model.faces) {
    const [a, b, c] = face.vertices
    const va = new Vector3(...model.vertices[a]), vb = new Vector3(...model.vertices[b]), vc = new Vector3(...model.vertices[c])
    // Un-normalized on purpose: the cross-product length (2 * triangle area) is the area weight.
    const normal = vb.clone().sub(va).cross(vc.clone().sub(va))
    accumulate(model.vertices[a], normal)
    accumulate(model.vertices[b], normal)
    accumulate(model.vertices[c], normal)
  }
  byPosition.forEach((normal) => normal.normalize())
  const normals = new Map<number, Vector3>()
  for (const face of model.faces) {
    for (const id of face.vertices) {
      if (!normals.has(id)) normals.set(id, byPosition.get(keyOf(model.vertices[id]))!)
    }
  }
  return normals
}

/** Cheap baked NdotL written into vertex colour so the coat reads as 3D rather than a flat silhouette.
 *  `floor` is the shadow-side minimum (environment bounce) — the viewport backdrop picks it (see
 *  `VIEWPORT_BACKDROPS` in App.tsx); 0.42 is the historical neutral default. Peak brightness stays 1. */
function bakeShade(normal: Vector3, floor: number): number {
  const l = Math.hypot(...LIGHT_DIR) || 1
  const d = Math.max(0, (normal.x * LIGHT_DIR[0] + normal.y * LIGHT_DIR[1] + normal.z * LIGHT_DIR[2]) / l)
  return floor + (1 - floor) * d
}

/** Historical default shadow floor, used when the caller has no backdrop to match. */
export const DEFAULT_SHADE_FLOOR = 0.42


/**
 * The strand's comb direction in world space, from the piece's nap vector in UV space, via the face's
 * UV->position Jacobian. Returns undefined when the UV triangle is degenerate (no invertible basis),
 * which the caller treats as "no nap" and falls back to the uniform lean.
 */
export function napWorldDirection(positions: readonly [Vector3, Vector3, Vector3], uvs: readonly [Vec2, Vec2, Vec2], nap: Vec2): Vector3 | undefined {
  const e1 = positions[1].clone().sub(positions[0])
  const e2 = positions[2].clone().sub(positions[0])
  const s1x = uvs[1][0] - uvs[0][0], s1y = uvs[1][1] - uvs[0][1]
  const s2x = uvs[2][0] - uvs[0][0], s2y = uvs[2][1] - uvs[0][1]
  const det = s1x * s2y - s2x * s1y
  if (Math.abs(det) < 1e-9) return undefined
  const inv = 1 / det
  // dP/du and dP/dv: how world position changes per unit of U and V across this triangle.
  const dPdu = e1.clone().multiplyScalar(s2y).sub(e2.clone().multiplyScalar(s1y)).multiplyScalar(inv)
  const dPdv = e2.clone().multiplyScalar(s1x).sub(e1.clone().multiplyScalar(s2x)).multiplyScalar(inv)
  return dPdu.multiplyScalar(nap[0]).add(dPdv.multiplyScalar(nap[1]))
}

/**
 * Unit comb tangent at a vertex: the nap direction projected into the surface tangent plane, or - when
 * there is no nap - the clone's uniform lean (normal crossed toward world X), which combs everything the
 * same way. Never zero: a degenerate projection falls back to the lean, then to world up.
 */
export function strandTangent(normal: Vector3, napWorld: Vector3 | undefined): Vector3 {
  if (napWorld) {
    const projected = napWorld.clone().addScaledVector(normal, -napWorld.dot(normal))
    if (projected.lengthSq() > 1e-8) return projected.normalize()
  }
  const lean = new Vector3(0, -normal.z, normal.y)
  return lean.lengthSq() > 1e-8 ? lean.normalize() : new Vector3(0, 1, 0)
}

/**
 * Builds the instanced shell surface: one triangle per furry face (base position, smoothed normal, UV,
 * fabric colour x baked shade) plus per-vertex pile/comb/cut/tiling and an `aShell` instance index. Each
 * face resolves to its piece's fabric (mirrored copies follow the template family, exactly like the base
 * mesh's vertex colours). A fabric's tip reaches exactly pileLengthCm * pileScale / modelToPhysicalScale
 * model units (the silhouette invariant, now carried in `aPile` rather than baked into positions).
 * `pileScale` defaults to 1 (physical); the preview passes FUR_PREVIEW_FLUFF to exaggerate the coat.
 * `shadeFloor` biases the fake NdotL's shadow side so the coat matches the viewport backdrop's ambient;
 * 0.42 is the historical neutral default. Returns undefined when no visible face has fur.
 */
export function createFurShell(model: ProjectModel, pattern: PatternPiece[] | undefined, fabrics: FabricColor[] | undefined, modelToPhysicalScale: number, pileScale = 1, shadeFloor = DEFAULT_SHADE_FLOOR): InstancedBufferGeometry | undefined {
  const piecesById = new Map(pattern?.map((piece) => [piece.id, piece]))
  const fabricsById = new Map(fabrics?.map((fabric) => [fabric.id, fabric]))
  const smooth = smoothedNormals(model)
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const colors: number[] = []
  const piles: number[] = []
  const combs: number[] = []
  const furs: number[] = []
  // Mirror maps computed once per shell build so the per-face collection below can resolve a
  // mirrored copy's UV-frame direction correctly (same data the 3D debug overlay uses).
  const uvMaps = pattern ? mirroredUvMaps(model, pattern) : undefined
  // World-space tiling normaliser: converts the per-fabric UV tiling into repeats-per-model-unit so
  // strand size is constant across pieces (see worldTilingScale + the triplanar lookup in furMaterial).
  const areaScale = worldTilingScale(model)
  for (const face of model.faces) {
    const resolvedId = pattern ? representativePieceId(pattern, face.pieceId) : face.pieceId
    const fabric = pattern ? fabricsById.get(piecesById.get(resolvedId)?.colorId ?? '') : fabrics?.[0]
    const fur = fabric?.fur
    if (!fabric || !fur || fur.pileLengthCm <= 0) continue
    const pile = (fur.pileLengthCm * pileScale) / Math.max(modelToPhysicalScale, 1e-6)
    const cut = strandLengthCut(fur.density)
    const tiling = BASE_TILING * Math.pow(2, -clamp(fur.structure, -2, 2)) * areaScale
    const bendRad = clamp(fur.bendDeg, 0, 90) * (Math.PI / 180)
    const rgb = new Color(fabric.value)
    // Fake directional lighting is baked into the vertex colour; when a fabric turns it off the coat
    // is drawn flat (shade 1), matching the clone's "shade" toggle. Undefined keeps the default (on).
    const lit = fur.lighting !== false
    const [a, b, c] = face.vertices
    const p: [Vector3, Vector3, Vector3] = [new Vector3(...model.vertices[a]), new Vector3(...model.vertices[b]), new Vector3(...model.vertices[c])]
    const n: [Vector3, Vector3, Vector3] = [smooth.get(a)!, smooth.get(b)!, smooth.get(c)!]
    const uv: [Vec2, Vec2, Vec2] = [model.uvs[face.uvs[0]], model.uvs[face.uvs[1]], model.uvs[face.uvs[2]]]
    // Nap direction authored on the piece's template, remapped through the copy's UV mirror map when
    // this face belongs to a mirrored copy. Shared with `useDirectionTexture` (App.tsx) so what the
    // debug overlay draws on the mesh IS what the shell bends along.
    const nap = resolveFurNap(face.pieceId, piecesById, uvMaps)
    const napWorld = nap ? napWorldDirection(p, uv, nap) : undefined
    for (let i = 0; i < 3; i++) {
      positions.push(p[i].x, p[i].y, p[i].z)
      normals.push(n[i].x, n[i].y, n[i].z)
      uvs.push(uv[i][0], uv[i][1])
      const shade = lit ? bakeShade(n[i], shadeFloor) : 1
      colors.push(rgb.r * shade, rgb.g * shade, rgb.b * shade)
      piles.push(pile)
      const tangent = strandTangent(n[i], napWorld)
      combs.push(tangent.x, tangent.y, tangent.z, bendRad)
      furs.push(cut, tiling)
    }
  }
  if (!positions.length) return undefined
  const geometry = new InstancedBufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2))
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3))
  geometry.setAttribute('aPile', new BufferAttribute(new Float32Array(piles), 1))
  geometry.setAttribute('aComb', new BufferAttribute(new Float32Array(combs), 4))
  geometry.setAttribute('aFur', new BufferAttribute(new Float32Array(furs), 2))
  const shellIndex = new Float32Array(MAX_SHELLS)
  for (let i = 0; i < MAX_SHELLS; i++) shellIndex[i] = i
  geometry.setAttribute('aShell', new InstancedBufferAttribute(shellIndex, 1))
  geometry.instanceCount = DEFAULT_SHELLS
  geometry.computeBoundingSphere()
  return geometry
}

/** Fur silhouette shows whenever any fabric specifies a pile length above zero. */
export function shouldRenderFurShell(fabrics: FabricColor[] | undefined): boolean {
  return Boolean(fabrics?.some((fabric) => (fabric.fur?.pileLengthCm ?? 0) > 0))
}
