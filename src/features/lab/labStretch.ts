import { analyzeStretch } from '../../geometry/stretch'
import type { ProjectModel, Vec2, Vec3 } from '../../types/project'

/**
 * Stretch lab 1 metric.
 *
 * The measurement itself lives in `geometry/stretch.ts` and is shared with
 * Lab 2/3: per-face principal stretches s1/s2 of the UV->3D deformation
 * gradient, calibrated by one robust scale per piece. That replaced the old
 * area-ratio-only metric, which could not see shear at all (a 2x stretch
 * with a 0.5x compression preserves area and read as perfect).
 *
 * Modes kept for comparison:
 * - 'median'   — shape distortion only. A uniformly scaled island reads 0;
 *                its scale difference is reported separately as
 *                `maxScaleMismatch`, not painted as distortion.
 * - 'twolayer' — shape distortion + lambda * per-piece scale mismatch.
 *                A combined diagnostic for when relative piece sizes matter
 *                (they do at print time if pieces are not rescaled), but it
 *                is no longer the default: it makes atlas packing density
 *                look like bad flattening.
 * - 'cv'       — the archived global-mean area CV, kept only to reproduce
 *                the historical all-red artifact.
 */
export type LabStretchMode = 'cv' | 'median' | 'twolayer'

/** Weight on the scale-mismatch layer in 'twolayer' mode. */
export const TWO_LAYER_LAMBDA = 1

export interface LabStretchResult {
  /** Per-face value driving the heatmap, in log units. Infinity = degenerate. */
  perFace: number[]
  /** Area-weighted RMS of the finite per-face values. */
  score: number
  /** Face id with the largest finite per-face value. */
  worstFace: number
  /** Number of pieces (groups) that contributed. */
  pieceCount: number
  /**
   * Largest per-piece scale mismatch in log units, reported separately from
   * shape distortion. log(1.2) ~= 0.182 means one piece sits 20% off the
   * mesh-wide scale and would print at the wrong relative size if the print
   * pipeline did not rescale it.
   */
  maxScaleMismatch: number
}

const EPS = 1e-12

function scoreByGroup(
  model: ProjectModel,
  groupOf: (faceId: number) => number | undefined,
  lambda: number,
  mode: LabStretchMode,
): LabStretchResult {
  const analysis = analyzeStretch(model, groupOf)
  if (mode === 'median') {
    return {
      perFace: analysis.perFace,
      score: analysis.score,
      worstFace: analysis.worstFace,
      pieceCount: analysis.pieceCount,
      maxScaleMismatch: analysis.maxScaleMismatch,
    }
  }

  // Twolayer: add each piece's scale mismatch back in, explicitly.
  const perFace = analysis.perFace.map((value, faceId) => {
    if (!Number.isFinite(value)) return value
    const key = groupOf(faceId)
    const mismatch = key === undefined ? 0 : analysis.scaleMismatchByGroup.get(key) ?? 0
    return value + lambda * mismatch
  })
  let weighted = 0
  let weight = 0
  let worstFace = 0
  let worstValue = -1
  perFace.forEach((value, faceId) => {
    if (!Number.isFinite(value)) return
    const [a, b, c] = model.faces[faceId].vertices.map((id) => model.vertices[id]) as [Vec3, Vec3, Vec3]
    const area = triangleArea3d(a, b, c)
    if (!(area > EPS)) return
    weighted += value * value * area
    weight += area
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
    pieceCount: analysis.pieceCount,
    maxScaleMismatch: analysis.maxScaleMismatch,
  }
}

export function calculateLabStretch(
  model: ProjectModel,
  mode: LabStretchMode = 'median',
  lambda = TWO_LAYER_LAMBDA,
): LabStretchResult {
  if (mode === 'cv') return scoreCv(model)
  return scoreByGroup(model, (faceId) => model.faces[faceId].pieceId, lambda, mode)
}

/**
 * Stretch scored on explicit face groups (e.g. the rebuilt pattern's pieces)
 * instead of the model's stored `pieceId`s.
 */
export function calculateLabStretchForGroups(
  model: ProjectModel,
  components: number[][],
  mode: LabStretchMode = 'median',
  lambda = TWO_LAYER_LAMBDA,
): LabStretchResult {
  if (mode === 'cv') return scoreCv(model)
  const componentOf = new Map<number, number>()
  components.forEach((faceIds, index) => {
    faceIds.forEach((faceId) => componentOf.set(faceId, index))
  })
  return scoreByGroup(model, (faceId) => componentOf.get(faceId), lambda, mode)
}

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

/** Archived global-mean CV (mode 'cv'): per-face deviation from the mesh-wide mean ratio. */
function scoreCv(model: ProjectModel): LabStretchResult {
  const { vertices, uvs, faces } = model
  const modelAreas: number[] = []
  const uvAreas: number[] = []
  faces.forEach((face) => {
    modelAreas.push(triangleArea3d(...face.vertices.map((id) => vertices[id]) as [Vec3, Vec3, Vec3]))
    uvAreas.push(triangleArea2d(...face.uvs.map((id) => uvs[id]) as [Vec2, Vec2, Vec2]))
  })
  const measurableUv = uvAreas.reduce((sum, area, faceId) => (modelAreas[faceId] > EPS && area > EPS ? sum + area : sum), 0)
  const measurableModel = modelAreas.reduce((sum, area, faceId) => (modelAreas[faceId] > EPS && uvAreas[faceId] > EPS ? sum + area : sum), 0)
  const mean = measurableUv > EPS ? measurableModel / measurableUv : Number.POSITIVE_INFINITY
  const perFace = uvAreas.map((uvArea, faceId) =>
    uvArea > EPS && modelAreas[faceId] > EPS && mean > EPS
      ? Math.abs(modelAreas[faceId] / uvArea - mean) / mean
      : Number.POSITIVE_INFINITY,
  )
  let weighted = 0
  let weight = 0
  let worstFace = 0
  let worstValue = -1
  perFace.forEach((value, faceId) => {
    if (!Number.isFinite(value) || !(modelAreas[faceId] > EPS)) return
    weighted += value * value * modelAreas[faceId]
    weight += modelAreas[faceId]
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
    pieceCount: 1,
    maxScaleMismatch: 0,
  }
}
