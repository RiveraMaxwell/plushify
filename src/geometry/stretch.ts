import type { ProjectModel, Vec2, Vec3 } from '../types/project'

/**
 * Canonical stretch measurement for a flattened mesh.
 *
 * For each triangle we build the deformation gradient J that maps UV space to
 * the 3D triangle's tangent plane. The singular values s1 >= s2 of J are the
 * principal stretches: a length in UV space becomes s times as long on the 3D
 * surface along the corresponding principal direction. Their product is the
 * area ratio (3D area / UV area).
 *
 * A uniform scale is not distortion. A UV island may sit in an atlas at any
 * texel density, and a pattern piece can be rescaled as a whole when it is
 * printed. `analyzeStretch` therefore removes one robust scale per piece
 * before scoring shape distortion, and reports the removed scale separately
 * as a scale mismatch between pieces. Mixing those two quantities into one
 * number is what made uniformly-scaled (but perfectly shaped) islands read
 * as hot as genuinely sheared ones.
 */

export interface FaceStretch {
  /** Largest principal stretch (UV length -> 3D length). */
  s1: number
  /** Smallest principal stretch. */
  s2: number
  /** 3D area / UV area; equals s1 * s2. */
  areaRatio: number
  /** 3D triangle area, used as the statistical weight of the face. */
  modelArea: number
  /** UV triangle area. */
  uvArea: number
}

export interface StretchAnalysis {
  /**
   * Per-face shape distortion in log units:
   * max(|log(s1/k)|, |log(s2/k)|) where k is the piece's robust scale.
   * 0 = the triangle kept its shape and relative area; log(1.2) ~= 0.182
   * means a 20% length error in the worst direction. Infinity = degenerate.
   */
  perFace: number[]
  /** Area-weighted RMS of the finite per-face values. */
  score: number
  /** Face id with the largest finite per-face value. */
  worstFace: number
  /** Number of groups (pieces) that contributed. */
  pieceCount: number
  /** Robust scale k removed from each group, keyed by group id. */
  groupScale: Map<number, number>
  /**
   * |log(k_group / k_global)| per group: how far the piece's overall scale
   * sits from the mesh-wide scale. This is a sizing/packing diagnostic, not
   * shape distortion, so it is reported separately from `perFace`.
   */
  scaleMismatchByGroup: Map<number, number>
  /** Largest scale mismatch across groups (0 when there is at most one). */
  maxScaleMismatch: number
}

const EPS = 1e-12

function triangleArea3d(a: Vec3, b: Vec3, c: Vec3): number {
  const ab: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const ac: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  const cross: Vec3 = [
    ab[1] * ac[2] - ab[2] * ac[1],
    ab[2] * ac[0] - ab[0] * ac[2],
    ab[0] * ac[1] - ab[1] * ac[0],
  ]
  return Math.hypot(...cross) / 2
}

function triangleArea2d(a: Vec2, b: Vec2, c: Vec2): number {
  return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2
}

/**
 * Principal stretches of one triangle, or undefined when either triangle is
 * degenerate. Exported for callers (Lab 2 channels) that need s1/s2 directly
 * instead of the calibrated per-face distortion.
 */
export function faceStretch(
  a: Vec3, b: Vec3, c: Vec3,
  ua: Vec2, ub: Vec2, uc: Vec2,
): FaceStretch | undefined {
  const modelArea = triangleArea3d(a, b, c)
  const uvArea = triangleArea2d(ua, ub, uc)
  if (!(modelArea > EPS) || !(uvArea > EPS)) return undefined

  // UV edge matrix Q with columns e1 = ub-ua and e2 = uc-ua:
  //   Q = [[e1x, e2x], [e1y, e2y]]
  //   Q^-1 = 1/det [[e2y, -e2x], [-e1y, e1x]]
  // The off-diagonal entries are NOT interchangeable. Swapping them (using
  // the transpose of Q^-1) makes even an identical 3D/UV triangle report
  // s1 ~= 1.618 instead of 1, which was the Lab 2/3 all-red bug.
  const e1x = ub[0] - ua[0], e1y = ub[1] - ua[1]
  const e2x = uc[0] - ua[0], e2y = uc[1] - ua[1]
  const det = e1x * e2y - e1y * e2x
  if (!Number.isFinite(det) || Math.abs(det) < EPS) return undefined
  const i00 = e2y / det, i01 = -e2x / det
  const i10 = -e1y / det, i11 = e1x / det

  // Express the 3D edges in an orthonormal tangent frame so Euclidean lengths
  // on the surface are preserved. The UV edges stay in raw chart coordinates;
  // orthonormalizing those too would silently rescale the chart.
  const ab: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const ac: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  const normal: Vec3 = [
    ab[1] * ac[2] - ab[2] * ac[1],
    ab[2] * ac[0] - ab[0] * ac[2],
    ab[0] * ac[1] - ab[1] * ac[0],
  ]
  const normalLength = Math.hypot(...normal)
  const abLength = Math.hypot(...ab)
  if (!(normalLength > EPS) || !(abLength > EPS)) return undefined
  const nHat: Vec3 = [normal[0] / normalLength, normal[1] / normalLength, normal[2] / normalLength]
  const xAxis: Vec3 = [ab[0] / abLength, ab[1] / abLength, ab[2] / abLength]
  // yAxis = nHat x xAxis: unit, in-plane, perpendicular to xAxis.
  const yAxis: Vec3 = [
    nHat[1] * xAxis[2] - nHat[2] * xAxis[1],
    nHat[2] * xAxis[0] - nHat[0] * xAxis[2],
    nHat[0] * xAxis[1] - nHat[1] * xAxis[0],
  ]
  const project = (p: Vec3): Vec2 => {
    const d: Vec3 = [p[0] - a[0], p[1] - a[1], p[2] - a[2]]
    return [
      d[0] * xAxis[0] + d[1] * xAxis[1] + d[2] * xAxis[2],
      d[0] * yAxis[0] + d[1] * yAxis[1] + d[2] * yAxis[2],
    ]
  }
  const edgeB = project(b)
  const edgeC = project(c)

  // J = A * Q^-1, where A's columns are the projected 3D edges.
  const j00 = edgeB[0] * i00 + edgeC[0] * i10
  const j01 = edgeB[0] * i01 + edgeC[0] * i11
  const j10 = edgeB[1] * i00 + edgeC[1] * i10
  const j11 = edgeB[1] * i01 + edgeC[1] * i11

  // C = J^T J; its eigenvalues are the squared principal stretches.
  const e = j00 * j00 + j10 * j10
  const f = j00 * j01 + j10 * j11
  const g = j01 * j01 + j11 * j11
  // Stable eigenvalue form: lambda2 via det/lambda1 avoids the cancellation
  // in (trace - discriminant) / 2 when s1 ~= s2 (the undistorted case).
  const mean = (e + g) / 2
  const radius = Math.sqrt(Math.max(0, ((e - g) / 2) ** 2 + f * f))
  const lambda1 = mean + radius
  const lambda2 = lambda1 > EPS ? Math.max(0, (e * g - f * f) / lambda1) : 0
  const s1 = Math.sqrt(lambda1)
  const s2 = Math.sqrt(lambda2)
  if (!(s1 > EPS) || !(s2 > EPS) || !Number.isFinite(s1) || !Number.isFinite(s2)) return undefined

  return { s1, s2, areaRatio: modelArea / uvArea, modelArea, uvArea }
}

/** Principal stretches for every face; undefined entries are degenerate. */
export function faceStretches(model: ProjectModel): (FaceStretch | undefined)[] {
  return model.faces.map((face) => {
    const [a, b, c] = face.vertices.map((id) => model.vertices[id]) as [Vec3, Vec3, Vec3]
    const [ua, ub, uc] = face.uvs.map((id) => model.uvs[id]) as [Vec2, Vec2, Vec2]
    if (!a || !b || !c || !ua || !ub || !uc) return undefined
    return faceStretch(a, b, c, ua, ub, uc)
  })
}

/**
 * Area-weighted median. Weighting matters: an unweighted median lets a swarm
 * of tiny faces (or tiny pieces) set the baseline for the whole piece, so a
 * small seam edit that splits off a few faces can swing every color.
 */
export function weightedMedian(entries: { value: number; weight: number }[]): number | undefined {
  const usable = entries.filter((entry) => Number.isFinite(entry.value) && entry.weight > EPS)
  if (!usable.length) return undefined
  const sorted = [...usable].sort((left, right) => left.value - right.value)
  const total = sorted.reduce((sum, entry) => sum + entry.weight, 0)
  let cumulative = 0
  for (const entry of sorted) {
    cumulative += entry.weight
    if (cumulative >= total / 2) return entry.value
  }
  return sorted[sorted.length - 1].value
}

/**
 * Calibrated stretch analysis. `groupOf` assigns each face to a piece;
 * faces whose group is undefined read as degenerate.
 */
export function analyzeStretch(
  model: ProjectModel,
  groupOf: (faceId: number) => number | undefined,
): StretchAnalysis {
  const stretches = faceStretches(model)
  const groups = new Map<number, number[]>()
  model.faces.forEach((_, faceId) => {
    const key = groupOf(faceId)
    if (key === undefined) return
    const group = groups.get(key)
    if (group) group.push(faceId)
    else groups.set(key, [faceId])
  })

  // One robust scale per piece: k = sqrt(area-weighted median area ratio).
  // Dividing s1/s2 by k removes atlas packing density and any uniform
  // rescale of the whole piece, leaving only shape/relative-area error.
  const groupScale = new Map<number, number>()
  const groupArea = new Map<number, number>()
  groups.forEach((faceIds, key) => {
    const entries: { value: number; weight: number }[] = []
    let area = 0
    faceIds.forEach((faceId) => {
      const stretch = stretches[faceId]
      if (!stretch) return
      entries.push({ value: stretch.areaRatio, weight: stretch.modelArea })
      area += stretch.modelArea
    })
    const medianRatio = weightedMedian(entries)
    if (medianRatio !== undefined && medianRatio > EPS) {
      groupScale.set(key, Math.sqrt(medianRatio))
      groupArea.set(key, area)
    }
  })

  const globalScale = weightedMedian(
    [...groupScale.entries()].map(([key, scale]) => ({ value: scale, weight: groupArea.get(key) ?? 0 })),
  )
  const scaleMismatchByGroup = new Map<number, number>()
  let maxScaleMismatch = 0
  if (globalScale !== undefined && globalScale > EPS) {
    groupScale.forEach((scale, key) => {
      const mismatch = Math.abs(Math.log(scale / globalScale))
      scaleMismatchByGroup.set(key, mismatch)
      maxScaleMismatch = Math.max(maxScaleMismatch, mismatch)
    })
  }

  const perFace = new Array<number>(model.faces.length).fill(Number.POSITIVE_INFINITY)
  let weighted = 0
  let weight = 0
  let worstFace = 0
  let worstValue = -1
  model.faces.forEach((_, faceId) => {
    const stretch = stretches[faceId]
    const key = groupOf(faceId)
    const scale = key === undefined ? undefined : groupScale.get(key)
    if (!stretch || scale === undefined || !(scale > EPS)) return
    const value = Math.max(
      Math.abs(Math.log(stretch.s1 / scale)),
      Math.abs(Math.log(stretch.s2 / scale)),
    )
    perFace[faceId] = value
    weighted += value * value * stretch.modelArea
    weight += stretch.modelArea
    if (value > worstValue) {
      worstValue = value
      worstFace = faceId
    }
  })

  const score = weight > EPS ? Math.sqrt(weighted / weight) : Number.POSITIVE_INFINITY
  return {
    perFace,
    score: Math.abs(score) < EPS ? 0 : score,
    worstFace,
    pieceCount: groups.size,
    groupScale,
    scaleMismatchByGroup,
    maxScaleMismatch,
  }
}
