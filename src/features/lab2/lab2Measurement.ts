import type { ChannelId, FaceClass, FaceTables, FaceMeasurements, ReferenceDef } from './lab2Types'
import { LAB2_EPS } from './lab2Types'

/**
 * Measurement engine â€” per-face, per-triangle comparison of the 3D surface metric against
 * the UV chart metric (Mode A) or a supplied flat-pattern reference (Mode B).
 * Pure functions: no React, no three. Flags in-band (math spec section 1), no silent clamping.
 *
 * Prototype scope: Mode A only (Mode B needs data plushify does not carry â€” Phase 4 section 9).
 * Channels: area (ratio), length (max log principal stretch), angle (mean corner deviation),
 * directional (sigma1 - sigma2), shear (normalized off-diagonal of C in the UV basis).
 * Combined score deliberately not produced (math spec section 5: not an arbitrary average).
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
    const m = faceMetrics(p, q)
    area[i] = m.ratio
    length[i] = Math.max(Math.abs(Math.log(m.s1)), Math.abs(Math.log(m.s2)))
    angle[i] = m.ang
    aniso[i] = m.aniso
    shear[i] = m.sh
  }

  const channels = {
    area: channelOf(n, area, flags, 'dimensionless'),
    length: channelOf(n, length, flags, 'log'),
    angle: channelOf(n, angle, flags, 'radians'),
    directional: channelOf(n, aniso, flags, 'dimensionless'),
    shear: channelOf(n, shear, flags, 'dimensionless'),
  } as Record<ChannelId, import('./lab2Types').ChannelMeasurement>

  let flagged = 0, measurable = 0
  for (const f of flags) { if (f === 'measurable') measurable++; else flagged++ }

  return { reference, faceCount: n, flags, channels, coverage: { faceCount: n, flagged, measurable } }
}

function channelOf(
  n: number, values: number[], flags: FaceClass[],
  unit: import('./lab2Types').ChannelMeasurement['unit'],
): import('./lab2Types').ChannelMeasurement {
  let worst = -Infinity
  for (let i = 0; i < n; i++) {
    if (flags[i] !== 'measurable') continue
    const v = values[i]
    if (Number.isFinite(v) && v > worst) worst = v
  }
  return { values, flags, worst: Number.isFinite(worst) ? worst : undefined, unit }
}

function facePositions(t: FaceTables, i: number): number[] {
  const o = 9 * i
  return [t.positions[o], t.positions[o + 1], t.positions[o + 2],
    t.positions[o + 3], t.positions[o + 4], t.positions[o + 5],
    t.positions[o + 6], t.positions[o + 7], t.positions[o + 8]]
}

function faceUvs(t: FaceTables, i: number): number[] {
  const o = 6 * i
  return [t.uvs[o], t.uvs[o + 1], t.uvs[o + 2], t.uvs[o + 3], t.uvs[o + 4], t.uvs[o + 5]]
}


/**
 * C = J^T J in orthonormal local frames, J = A3 * A2^-1.
 *
 * Both triangles are expressed in their own orthonormal 2D frame (first edge along x, second
 * perpendicular), then projected to 3D's tangent plane. This is the standard discrete deformation
 * gradient: the raw UV edge matrix is a *sheared* basis, and using it directly (as an earlier
 * revision did) yields eigenvalues that are not the principal stretches â€” the same class of bug
 * `geometry/lscm.ts` documents as its "unnormalized frame" defect (section 8.2, bug 2).
 *
 * ratio = sqrt(det C) = area ratio; sh = F / sqrt(E*G) (normalized off-diagonal = shear).
 * ang = mean absolute corner-angle deviation between 3D triangle and UV triangle.
 */
interface FaceMetrics { E: number; F: number; G: number; ratio: number; s1: number; s2: number; aniso: number; ang: number; sh: number }
function faceMetrics(p: number[], q: number[]): FaceMetrics {
  // Deformation gradient J = A3 * A2^-1, comparing the 3D triangle's metric against the UV
  // triangle's metric *in the chart's own (UV) basis*. C = J^T J is then the surface metric
  // expressed in chart coordinates; its eigenvalues are the squared principal stretches and
  // sqrt(det C) is the area ratio (1 for an undistorted triangle regardless of chart skew).
  //
  // The 3D edges are projected into an orthonormal tangent frame (P) so that Euclidean lengths
  // in 3D are preserved; the UV edges stay in their raw chart basis (Q-free). Using an
  // orthonormal frame on the UV side too would silently rescale the chart and corrupt the ratio
  // (the bug this revision fixes).
  const e1x = q[2] - q[0], e1y = q[3] - q[1]
  const e2x = q[4] - q[0], e2y = q[5] - q[1]
  const det = e1x * e2y - e1y * e2x
  if (!Number.isFinite(det) || Math.abs(det) < LAB2_EPS) {
    return { E: NaN, F: NaN, G: NaN, ratio: NaN, s1: NaN, s2: NaN, aniso: NaN, ang: NaN, sh: NaN }
  }
  const P = orthonormalFrame3(p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8])
  if (!P) return { E: NaN, F: NaN, G: NaN, ratio: NaN, s1: NaN, s2: NaN, aniso: NaN, ang: NaN, sh: NaN }
  const i00 = e2y / det, i01 = -e1y / det, i10 = -e2x / det, i11 = e1x / det
  // 3D edges projected into the 3D tangent frame (Euclidean lengths preserved)
  const A0 = [P[2] - P[0], P[3] - P[1]]
  const A1 = [P[4] - P[0], P[5] - P[1]]
  const j00 = A0[0] * i00 + A1[0] * i10, j01 = A0[0] * i01 + A1[0] * i11
  const j10 = A0[1] * i00 + A1[1] * i10, j11 = A0[1] * i01 + A1[1] * i11
  const E = j00 * j00 + j10 * j10
  const F = j00 * j01 + j10 * j11
  const G = j01 * j01 + j11 * j11
  const tr = E + G
  const disc = Math.sqrt(Math.max(0, tr * tr - 4 * (E * G - F * F)))
  const s1 = Math.sqrt(Math.max(0, (tr + disc) / 2))
  const s2 = Math.sqrt(Math.max(0, (tr - disc) / 2))
  const ratio = Math.sqrt(Math.max(0, E * G - F * F))
  const aniso = s1 - s2
  const sh = F / Math.max(1e-15, Math.sqrt(E * G))
  const ang = Math.abs((cornerAngle3(p, 0) + cornerAngle3(p, 1) + cornerAngle3(p, 2)
    - cornerAngle2(q, 0) - cornerAngle2(q, 1) - cornerAngle2(q, 2)) / 3)
  return { E, F, G, ratio, s1, s2, aniso, ang, sh }
}

/** Orthonormal tangent frame for a 3D triangle: origin at a, x along ab (unit), y = n x x. */
function orthonormalFrame3(
  ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number,
): number[] | undefined {
  const abx = bx - ax, aby = by - ay, abz = bz - az
  const acx = cx - ax, acy = cy - ay, acz = cz - az
  // normal = ab x ac
  const nx = aby * acz - abz * acy, ny = abz * acx - abx * acz, nz = abx * acy - aby * acx
  const nlen = Math.sqrt(nx * nx + ny * ny + nz * nz)
  if (nlen < LAB2_EPS) return undefined
  const ablen = Math.sqrt(abx * abx + aby * aby + abz * abz)
  if (ablen < LAB2_EPS) return undefined
  const ex = abx / ablen, ey = aby / ablen, ez = abz / ablen
  // ey_tangent = normalize(n x e)  (in-plane, perpendicular to e)
  let ux = ny * ez - nz * ey, uy = nz * ex - nx * ez, uz = nx * ey - ny * ex
  const ulen = Math.sqrt(ux * ux + uy * uy + uz * uz)
  if (ulen < LAB2_EPS) return undefined
  ux /= ulen; uy /= ulen; uz /= ulen
  const project = (px: number, py: number, pz: number): [number, number] => {
    const dx = px - ax, dy = py - ay, dz = pz - az
    return [dx * ex + dy * ey + dz * ez, dx * ux + dy * uy + dz * uz]
  }
  const b = project(bx, by, bz), c = project(cx, cy, cz)
  return [0, 0, b[0], b[1], c[0], c[1]]
}

function cornerAngle3(p: number[], corner: number): number {
  const a = [p[3 * corner], p[3 * corner + 1], p[3 * corner + 2]]
  const b = [p[3 * ((corner + 1) % 3)], p[3 * ((corner + 1) % 3) + 1], p[3 * ((corner + 1) % 3) + 2]]
  const c = [p[3 * ((corner + 2) % 3)], p[3 * ((corner + 2) % 3) + 1], p[3 * ((corner + 2) % 3) + 2]]
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  const denom = norm3(u) * norm3(v)
  if (denom < LAB2_EPS) return 0
  return Math.acos(Math.max(-1, Math.min(1, dot3(u, v) / denom)))
}

function cornerAngle2(q: number[], corner: number): number {
  const a = [q[2 * corner], q[2 * corner + 1]]
  const b = [q[2 * ((corner + 1) % 3)], q[2 * ((corner + 1) % 3) + 1]]
  const c = [q[2 * ((corner + 2) % 3)], q[2 * ((corner + 2) % 3) + 1]]
  const u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - a[0], c[1] - a[1]]
  const denom = norm2(u) * norm2(v)
  if (denom < LAB2_EPS) return 0
  return Math.acos(Math.max(-1, Math.min(1, dot2(u, v) / denom)))
}

function dot3(u: number[], v: number[]): number { return u[0] * v[0] + u[1] * v[1] + u[2] * v[2] }
function norm3(u: number[]): number { return Math.sqrt(dot3(u, u)) }
function dot2(u: number[], v: number[]): number { return u[0] * v[0] + u[1] * v[1] }
function norm2(u: number[]): number { return Math.sqrt(dot2(u, u)) }


