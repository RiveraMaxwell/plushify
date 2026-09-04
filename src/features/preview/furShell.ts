import { BufferAttribute, BufferGeometry, Vector3 } from 'three'
import type { FabricColor, FabricFurSettings, ProjectModel } from '../../types/project'

// ponytail: layered shell fur ("onion" layers), not strand shells: density -> layer count,
// structure -> deterministic per-face pile jitter, layer alpha -> soft silhouette. Upgrade path:
// vertex-merged true smoothing, noise/alpha textures, per-piece shells colored by piece.colorId,
// bendDeg tilting the pile direction.

/** Layer count = round(density / this): 0% -> 1 layer ... 100% -> 8 layers. */
const DENSITY_LAYERS = 12.5
/** Vertex alpha of the outermost layer; inner layers fade linearly toward 0. */
const TIP_ALPHA = 0.6
/** Maximum per-face pile jitter at |structure| = 2 (a quarter of the pile either way). */
const STRUCTURE_SPREAD = 0.25

/** Deterministic per-face jitter in [-1, 1] hashed from the face's vertex indices (stable across rebuilds). */
function faceJitter(a: number, b: number, c: number): number {
  let hash = (Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b) ^ Math.imul(c + 1, 0xc2b2ae35)) >>> 0
  hash = Math.imul(hash ^ hash >>> 15, 0x2c1b3c6d) >>> 0
  hash = Math.imul(hash ^ hash >>> 12, 0x297a2d39) >>> 0
  return (((hash ^ hash >>> 15) >>> 0) / 4294967296) * 2 - 1
}

/**
 * Per-vertex normals area-weighted over incident faces. The shell displaces along these instead of
 * flat face normals so neighbouring faces stay welded at shared vertices — no faceted cracks in the
 * silhouette. Sharp creases (ears, seams) smear slightly; acceptable for a translucent MVP.
 */
function smoothedNormals(model: ProjectModel): Map<number, Vector3> {
  const normals = new Map<number, Vector3>()
  const accumulate = (id: number, normal: Vector3) => {
    const entry = normals.get(id)
    if (entry) entry.add(normal)
    else normals.set(id, normal.clone())
  }
  for (const face of model.faces) {
    const [a, b, c] = face.vertices
    const va = new Vector3(...model.vertices[a]), vb = new Vector3(...model.vertices[b]), vc = new Vector3(...model.vertices[c])
    // Un-normalized on purpose: the cross-product length (2 * triangle area) is the area weight.
    const normal = vb.clone().sub(va).cross(vc.clone().sub(va))
    face.vertices.forEach((id) => accumulate(id, normal))
  }
  normals.forEach((normal) => normal.normalize())
  return normals
}

/**
 * Builds the fur shell: one triangle per face per density layer, displaced along smoothed vertex
 * normals. The outermost layer sits at exactly pileLengthCm / modelToPhysicalScale (silhouette
 * invariant); inner layers fade in beneath it through per-vertex RGBA alpha (white RGB — the mesh
 * material's color tints it, keeping per-fabric coloring in App.tsx).
 */
export function createFurShell(model: ProjectModel, fur: FabricFurSettings, modelToPhysicalScale: number): BufferGeometry {
  const pile = fur.pileLengthCm / Math.max(modelToPhysicalScale, 1e-6)
  const layers = Math.max(1, Math.round(fur.density / DENSITY_LAYERS))
  const jitterScale = STRUCTURE_SPREAD * (Math.min(Math.abs(fur.structure), 2) / 2)
  const smooth = smoothedNormals(model)
  const positions: number[] = []
  const colors: number[] = []
  for (const face of model.faces) {
    const [a, b, c] = face.vertices
    const va = new Vector3(...model.vertices[a]), vb = new Vector3(...model.vertices[b]), vc = new Vector3(...model.vertices[c])
    const spread = 1 + faceJitter(a, b, c) * jitterScale
    for (let layer = 1; layer <= layers; layer++) {
      const t = layer / layers
      const alpha = t * TIP_ALPHA
      for (const [vertexId, v] of [[a, va], [b, vb], [c, vc]] as const) {
        const displaced = v.clone().addScaledVector(smooth.get(vertexId)!, pile * t * spread)
        positions.push(displaced.x, displaced.y, displaced.z)
        colors.push(1, 1, 1, alpha)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 4))
  return geometry
}

/** Fur silhouette shows whenever any fabric specifies a pile length above zero. */
export function shouldRenderFurShell(fabrics: FabricColor[] | undefined): boolean {
  return Boolean(fabrics?.some((fabric) => (fabric.fur?.pileLengthCm ?? 0) > 0))
}

