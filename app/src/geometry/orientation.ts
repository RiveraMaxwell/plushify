import type { ProjectModel, Vec3 } from '../types/project'

export type OrientationOperation = 'rotateLeft' | 'rotateRight' | 'flipForward' | 'flipBackward' | 'rollLeft' | 'rollRight'

const transforms: Record<OrientationOperation, (vertex: Vec3) => Vec3> = {
  rotateLeft: ([x, y, z]) => [z, y, -x],
  rotateRight: ([x, y, z]) => [-z, y, x],
  flipForward: ([x, y, z]) => [x, -z, y],
  flipBackward: ([x, y, z]) => [x, z, -y],
  rollLeft: ([x, y, z]) => [y, -x, z],
  rollRight: ([x, y, z]) => [-y, x, z],
}

export function orientModel(model: ProjectModel, operation: OrientationOperation): ProjectModel {
  const vertices = model.vertices.map(transforms[operation])
  const originalSize = transforms[operation](model.originalSize).map(Math.abs) as Vec3
  return { ...model, vertices, originalSize }
}