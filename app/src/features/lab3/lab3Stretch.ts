import type { ProjectModel, Vec2, Vec3 } from '../../types/project'

/**
 * Stretch lab 3 — per-face stretch metric.
 *
 * Same local-metric-tensor math as lab 2 (and Blender's UV stretch view):
 * per-triangle deformation gradient J (UV -> 3D), C = J^T J, principal stretches
 * s1, s2. Per-face stretch = max(s1, 1/s2): =1 undistorted, >1 when the face is
 * stretched OR compressed symmetrically. Degenerate / unmeasurable faces = Infinity.
 *
 * Self-contained: lab 3 does not import from features/lab or features/lab2, so an
 * experiment here can be deleted without touching either lab.
 */
export interface Lab3StretchResult {
  perFace: number[]
  score: number
  worstFace: number
  faceCount: number
  measurable: number
}

const EPS = 1e-12

function triangleArea3(a: Vec3, b: Vec3, c: Vec3): number {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
  const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx
  return Math.sqrt(cx * cx + cy * cy + cz * cz) / 2
}

function triangleArea2(ua: Vec2, ub: Vec2, uc: Vec2): number {
  return Math.abs((ub[0] - ua[0]) * (uc[1] - ua[1]) - (uc[0] - ua[0]) * (ub[1] - ua[1])) / 2
}

/** Orthonormal tangent frame of a 3D triangle; returns [0,0, bx,by, cx,cy] in that frame. */
function orthonormalFrame3(
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  cx: number, cy: number, cz: number,
): number[] | undefined {
  const abx = bx - ax, aby = by - ay, abz = bz - az
  const acx = cx - ax, acy = cy - ay, acz = cz - az
  const nx = aby * acz - abz * acy, ny = abz * acx - abx * acz, nz = abx * acy - aby * acx
  const nlen = Math.sqrt(nx * nx + ny * ny + nz * nz)
  if (nlen < EPS) return undefined
  const ablen = Math.sqrt(abx * abx + aby * aby + abz * abz)
  if (ablen < EPS) return undefined
  const ex = abx / ablen, ey = aby / ablen, ez = abz / ablen
  let ux = ny * ez - nz * ey, uy = nz * ex - nx * ez, uz = nx * ey - ny * ex
  const ulen = Math.sqrt(ux * ux + uy * uy + uz * uz)
  if (ulen < EPS) return undefined
  ux /= ulen; uy /= ulen; uz /= ulen
  const project = (px: number, py: number, pz: number): [number, number] => [
    (px - ax) * ex + (py - ay) * ey + (pz - az) * ez,
    (px - ax) * ux + (py - ay) * uy + (pz - az) * uz,
  ]
  const b = project(bx, by, bz), c = project(cx, cy, cz)
  return [0, 0, b[0], b[1], c[0], c[1]]
}

function faceMetrics(p3: number[], q2: number[]): { s1: number; s2: number; ratio: number } | undefined {
  const e1x = q2[2] - q2[0], e1y = q2[3] - q2[1]
  const e2x = q2[4] - q2[0], e2y = q2[5] - q2[1]
  const det = e1x * e2y - e1y * e2x
  if (!Number.isFinite(det) || Math.abs(det) < EPS) return undefined
  const P = orthonormalFrame3(p3[0], p3[1], p3[2], p3[3], p3[4], p3[5], p3[6], p3[7], p3[8])
  if (!P) return undefined
  const i00 = e2y / det, i01 = -e1y / det, i10 = -e2x / det, i11 = e1x / det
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
  return { s1, s2, ratio: Math.sqrt(Math.max(0, E * G - F * F)) }
}

export function calculateLab3Stretch(model: ProjectModel): Lab3StretchResult {
  const { vertices, uvs, faces } = model
  const perFace = new Array<number>(faces.length).fill(Number.POSITIVE_INFINITY)
  let measurable = 0
  let weighted = 0, weight = 0
  let worstVal = -1, worstFace = 0

  faces.forEach((face, faceId) => {
    const a = vertices[face.vertices[0]], b = vertices[face.vertices[1]], c = vertices[face.vertices[2]]
    const ua = uvs[face.uvs[0]], ub = uvs[face.uvs[1]], uc = uvs[face.uvs[2]]
    const area3 = triangleArea3(a, b, c)
    const area2 = triangleArea2(ua, ub, uc)
    if (area3 <= EPS || area2 <= EPS) return
    const m = faceMetrics(
      [a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]],
      [ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]],
    )
    if (!m) return
    measurable++
    const stretch = Math.max(m.s1, 1 / Math.max(m.s2, EPS))
    perFace[faceId] = stretch
    weighted += stretch * stretch * area3
    weight += area3
    if (stretch > worstVal) { worstVal = stretch; worstFace = faceId }
  })

  const score = weight > EPS ? Math.sqrt(weighted / weight) : Number.POSITIVE_INFINITY
  return { perFace, score, worstFace, faceCount: faces.length, measurable }
}