import type { Vec3 } from '../../types/project'

/** Quaternion (x, y, z, w) that rotates the chosen up/front axes onto the fixed world up ([0,1,0]) and front ([0,0,1]). */
export function standRotationFromFrame(up: Vec3, front: Vec3): [number, number, number, number] {
  const right: Vec3 = [
    up[1] * front[2] - up[2] * front[1],
    up[2] * front[0] - up[0] * front[2],
    up[0] * front[1] - up[1] * front[0],
  ]
  // Columns of the source basis (right, up, front) form a rotation matrix; its inverse (transpose, since orthonormal)
  // maps the chosen frame onto the identity/world frame.
  const m00 = right[0], m01 = up[0], m02 = front[0]
  const m10 = right[1], m11 = up[1], m12 = front[1]
  const m20 = right[2], m21 = up[2], m22 = front[2]
  // Transpose (inverse of orthonormal matrix)
  const trace = m00 + m11 + m22
  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2
    return [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]
  }
  if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2
    return [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]
  }
  if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2
    return [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]
  }
  const s = Math.sqrt(1 + m22 - m00 - m11) * 2
  return [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s]
}