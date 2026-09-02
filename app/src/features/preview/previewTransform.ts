import type { Vec3 } from '../../types/project'

export type PreviewQuaternion = [number, number, number, number]

export interface PreviewModelTransform {
  offset: Vec3
  center: Vec3
  groundedPivotY: number
  plushX: number
  rotation?: PreviewQuaternion
}

const identityRotation: PreviewQuaternion = [0, 0, 0, 1]

/** Rotates a vector into the world space used by the preview's rotated model group. */
export function rotatePreviewVector(vector: Vec3, rotation: PreviewQuaternion = identityRotation): Vec3 {
  const [x, y, z] = vector
  const [qx, qy, qz, qw] = rotation
  const tx = 2 * (qy * z - qz * y)
  const ty = 2 * (qz * x - qx * z)
  const tz = 2 * (qx * y - qy * x)
  return [x + qw * tx + qy * tz - qz * ty, y + qw * ty + qz * tx - qx * tz, z + qw * tz + qx * ty - qy * tx]
}

/** Maps a model-space point through the exact nested transforms used to render the preview model. */
export function previewWorldPoint(point: Vec3, { offset, center, groundedPivotY, plushX, rotation }: PreviewModelTransform): Vec3 {
  const rotated = rotatePreviewVector([point[0] - center[0], point[1], point[2] - center[2]], rotation)
  return [offset[0] + plushX + center[0] + rotated[0], offset[1] + groundedPivotY + rotated[1], offset[2] + center[2] + rotated[2]]
}