// Copied from app/src/geometry/unfold.ts (Riverify). Only the types import path changed.
import type { ProjectModel, Vec2, Vec3 } from './types'

/**
 * Flat target positions for every face-corner, in the same face-major / corner order as the
 * 3D position buffer built in `Model` (corner `i` uses `face.vertices[i]` and `face.uvs[i]`).
 * The UV layout is uniformly scaled so its surface area matches the mesh, then centered on the
 * mesh so the flattened sheet stays where the model sits, upright on the XY plane facing +Z.
 * Interpolating a corner's 3D position toward its target with a single factor unfolds the mesh.
 */
export function unfoldTargets(model: ProjectModel): Float32Array {
  const { vertices, uvs, faces } = model
  let modelArea = 0, uvArea = 0
  faces.forEach((face) => {
    modelArea += triangleArea3d(vertices[face.vertices[0]], vertices[face.vertices[1]], vertices[face.vertices[2]])
    uvArea += triangleArea2d(uvs[face.uvs[0]], uvs[face.uvs[1]], uvs[face.uvs[2]])
  })
  const scale = modelArea > 1e-12 && uvArea > 1e-12 ? Math.sqrt(modelArea / uvArea) : 1

  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity
  faces.forEach((face) => face.uvs.forEach((id) => {
    const uv = uvs[id]
    if (!uv) return
    minU = Math.min(minU, uv[0]); maxU = Math.max(maxU, uv[0])
    minV = Math.min(minV, uv[1]); maxV = Math.max(maxV, uv[1])
  }))
  if (!Number.isFinite(minU)) { minU = maxU = minV = maxV = 0 }
  const centerU = (minU + maxU) / 2, centerV = (minV + maxV) / 2

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity
  vertices.forEach((vertex) => {
    minX = Math.min(minX, vertex[0]); maxX = Math.max(maxX, vertex[0])
    minY = Math.min(minY, vertex[1]); maxY = Math.max(maxY, vertex[1])
    minZ = Math.min(minZ, vertex[2]); maxZ = Math.max(maxZ, vertex[2])
  })
  if (!Number.isFinite(minX)) { minX = maxX = minY = maxY = minZ = maxZ = 0 }
  const centerX = (minX + maxX) / 2, centerY = (minY + maxY) / 2, centerZ = (minZ + maxZ) / 2

  const targets = new Float32Array(faces.length * 9)
  faces.forEach((face, faceId) => face.uvs.forEach((id, corner) => {
    const uv = uvs[id] ?? [centerU, centerV]
    const base = faceId * 9 + corner * 3
    targets[base] = (uv[0] - centerU) * scale + centerX
    targets[base + 1] = (uv[1] - centerV) * scale + centerY
    targets[base + 2] = centerZ
  }))
  return targets
}

function triangleArea3d(a: Vec3, b: Vec3, c: Vec3): number {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
  return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2
}

function triangleArea2d(a: Vec2, b: Vec2, c: Vec2): number {
  return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2
}
