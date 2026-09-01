import type { Object3D, Vector3 } from 'three'
import { meshEdgeKey, type ProjectModel, type Vec3 } from '../types/project'

export function modelIntersectionPoint(object: Object3D, worldPoint: Vector3): Vec3 {
  return object.worldToLocal(worldPoint.clone()).toArray() as Vec3
}

export function nearestFaceEdge(model: ProjectModel, face: ProjectModel['faces'][number], point: Vec3): string {
  let best = '', bestDistance = Number.POSITIVE_INFINITY
  for (let edge = 0; edge < 3; edge++) {
    const a = model.vertices[face.vertices[edge]], b = model.vertices[face.vertices[(edge + 1) % 3]], ab = b.map((value, axis) => value - a[axis]) as Vec3
    const lengthSquared = ab.reduce((sum, value) => sum + value * value, 0) || 1
    const amount = Math.max(0, Math.min(1, ab.reduce((sum, value, axis) => sum + value * (point[axis] - a[axis]), 0) / lengthSquared))
    const distance = Math.hypot(...a.map((value, axis) => value + ab[axis] * amount - point[axis]))
    if (distance < bestDistance) { bestDistance = distance; best = meshEdgeKey(face.vertices[edge], face.vertices[(edge + 1) % 3]) }
  }
  return best
}