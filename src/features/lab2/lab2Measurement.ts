import { faceStretch } from '../../geometry/stretch'
import type { Vec2, Vec3 } from '../../types/project'
import type { ChannelId, FaceClass, FaceTables, FaceMeasurements, ReferenceDef } from './lab2Types'
import { LAB2_EPS } from './lab2Types'

/**
 * Measurement engine — per-face comparison of the 3D surface metric against
 * the UV chart metric (Mode A). Pure functions: no React, no three.
 *
 * The principal stretches come from the shared engine in
 * `geometry/stretch.ts`. The previous local copy transposed the UV edge
 * matrix inverse, so a perfect triangle reported s1 ~= 1.618 instead of 1
 * and every shape channel disagreed with the area channel.
 *
 * Channel definitions (all except area are scale-invariant by construction,
 * so a uniformly scaled island reads 0 on every shape channel):
 * - area:        s1*s2 = 3D area / UV area (calibration removes group scale)
 * - length:      0.5*log(s1/s2), worst length error after removing the
 *                face's own uniform scale
 * - directional: log(s1/s2), anisotropy between principal directions
 * - shear:       (s1-s2)/(s1+s2), bounded in [0, 1)
 * - angle:       mean absolute corner-angle deviation, radians
 */

export function measure(tables: FaceTables, reference: ReferenceDef): FaceMeasurements {
  const n = tables.faceIds.length
  const flags: FaceClass[] = tables.flags
  const area = new Array<number>(n)
  const length = new Array<number>(n)
  const angle = new Array<number>(n)
  const aniso = new Array<number>(n)
  const shear = new Array<number>(n)

  for (let i = 0; i < n; i++) {
    if (flags[i] !== 'measurable') {
      area[i] = length[i] = angle[i] = aniso[i] = shear[i] = Number.NaN
      continue
    }
    const p = facePositions(tables, i)
    const q = faceUvs(tables, i)
    const stretch = faceStretch(p[0], p[1], p[2], q[0], q[1], q[2])
    if (!stretch) {
      area[i] = length[i] = angle[i] = aniso[i] = shear[i] = Number.NaN
      continue
    }
    const { s1, s2 } = stretch
    area[i] = stretch.areaRatio
    length[i] = 0.5 * Math.log(s1 / s2)
    aniso[i] = Math.log(s1 / s2)
    shear[i] = (s1 - s2) / (s1 + s2)
    angle[i] = meanCornerAngleDeviation(p, q)
  }

  const channels = {
    area: channelOf(n, area, flags, 'dimensionless'),
    length: channelOf(n, length, flags, 'log'),
    angle: channelOf(n, angle, flags, 'radians'),
    directional: channelOf(n, aniso, flags, 'log'),
    shear: channelOf(n, shear, flags, 'dimensionless'),
  } as Record<ChannelId, import('./lab2Types').ChannelMeasurement>

  let flagged = 0
  let measurable = 0
  for (const flag of flags) {
    if (flag === 'measurable') measurable++
    else flagged++
  }

  return { reference, faceCount: n, flags, channels, coverage: { faceCount: n, flagged, measurable } }
}

function channelOf(
  n: number,
  values: number[],
  flags: FaceClass[],
  unit: import('./lab2Types').ChannelMeasurement['unit'],
): import('./lab2Types').ChannelMeasurement {
  let worst = -Infinity
  for (let i = 0; i < n; i++) {
    if (flags[i] !== 'measurable') continue
    const value = values[i]
    if (Number.isFinite(value) && value > worst) worst = value
  }
  return { values, flags, worst: Number.isFinite(worst) ? worst : undefined, unit }
}

function facePositions(tables: FaceTables, i: number): [Vec3, Vec3, Vec3] {
  const offset = 9 * i
  const p = tables.positions
  return [
    [p[offset], p[offset + 1], p[offset + 2]],
    [p[offset + 3], p[offset + 4], p[offset + 5]],
    [p[offset + 6], p[offset + 7], p[offset + 8]],
  ]
}

function faceUvs(tables: FaceTables, i: number): [Vec2, Vec2, Vec2] {
  const offset = 6 * i
  const q = tables.uvs
  return [
    [q[offset], q[offset + 1]],
    [q[offset + 2], q[offset + 3]],
    [q[offset + 4], q[offset + 5]],
  ]
}

/**
 * Mean of |angle3d - angleUv| over the three corners. Summing the signed
 * angles first (the old implementation) always yields pi - pi = 0 for every
 * triangle, distorted or not.
 */
function meanCornerAngleDeviation(p: [Vec3, Vec3, Vec3], q: [Vec2, Vec2, Vec2]): number {
  let total = 0
  for (let corner = 0; corner < 3; corner++) {
    total += Math.abs(cornerAngle3(p, corner) - cornerAngle2(q, corner))
  }
  return total / 3
}

function cornerAngle3(p: [Vec3, Vec3, Vec3], corner: number): number {
  const a = p[corner]
  const b = p[(corner + 1) % 3]
  const c = p[(corner + 2) % 3]
  const u: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const v: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  const denominator = Math.hypot(...u) * Math.hypot(...v)
  if (denominator < LAB2_EPS) return 0
  const cosine = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / denominator
  return Math.acos(Math.max(-1, Math.min(1, cosine)))
}

function cornerAngle2(q: [Vec2, Vec2, Vec2], corner: number): number {
  const a = q[corner]
  const b = q[(corner + 1) % 3]
  const c = q[(corner + 2) % 3]
  const u: Vec2 = [b[0] - a[0], b[1] - a[1]]
  const v: Vec2 = [c[0] - a[0], c[1] - a[1]]
  const denominator = Math.hypot(...u) * Math.hypot(...v)
  if (denominator < LAB2_EPS) return 0
  const cosine = (u[0] * v[0] + u[1] * v[1]) / denominator
  return Math.acos(Math.max(-1, Math.min(1, cosine)))
}
