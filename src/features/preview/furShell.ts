import { BufferAttribute, BufferGeometry, Vector3 } from 'three'
import type { FabricColor, ProjectModel } from '../../types/project'

// ponytail: flat per-face normals + single shell layer. Upgrade path: N shells with vertex normal
// interpolation + noise/alpha (density, structure), per-piece shells colored by piece.colorId.
export function createFurShell(model: ProjectModel, pileLengthCm: number, modelToPhysicalScale: number): BufferGeometry {
  const positions: number[] = []
  for (const face of model.faces) {
    const [a, b, c] = face.vertices
    const va = new Vector3(...model.vertices[a]), vb = new Vector3(...model.vertices[b]), vc = new Vector3(...model.vertices[c])
    const normal = vb.clone().sub(va).cross(vc.clone().sub(va)).normalize()
    positions.push(va.x, va.y, va.z, vb.x, vb.y, vb.z, vc.x, vc.y, vc.z)
    for (const v of [va, vb, vc]) {
      const displaced = v.clone().addScaledVector(normal, pileLengthCm / Math.max(modelToPhysicalScale, 1e-6))
      positions.push(displaced.x, displaced.y, displaced.z)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  return geometry
}

/** Fur silhouette shows whenever any fabric specifies a pile length above zero. */
export function shouldRenderFurShell(fabrics: FabricColor[] | undefined): boolean {
  return Boolean(fabrics?.some((fabric) => (fabric.fur?.pileLengthCm ?? 0) > 0))
}
