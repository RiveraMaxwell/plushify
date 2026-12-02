import type { ProjectModel, Vec2, Vec3 } from '../../types/project'

/**
 * Experimental stretch-heatmap lab. Isolated sandbox for iterating on the stretch metric
 * WITHOUT touching the Cutter (`workspace/:id?tool=Cutter`) or `geometry/obj.ts`.
 *
 * Three modes, so the historical all-red artifact can be reproduced and compared side by side:
 * - 'cv'       — the archived "low-stretch UV map" metric the Cutter used: per-face deviation of
 *                `ratio = 3Darea/UVarea` from a mesh-wide mean `o`. Sensitive to a global baseline,
 *                so one distorted piece reddens every other face (the documented all-red artifact).
 * - 'median'   — per-piece median baseline + log-ratio (Stretchheatmap_archive/version2). Each piece
 *                is scored against its own typical face, so one bad piece stays local. BUT a
 *                uniformly-compressed piece reads ~0 here (its own median equals its ratio).
 * - 'twolayer' — recommended. Layer A = the 'median' local deviation; Layer B = piece severity
 *                (median piece ratio vs global median of piece scales) so a uniformly-bad piece
 *                still reads hot. Combine `A + λB`, λ = 1. No global mean involved, so one bad
 *                piece never reddens healthy pieces.
 */
export type LabStretchMode = 'cv' | 'median' | 'twolayer'

/** Weight on Layer B (piece severity) in the 'twolayer' combine. Locked in docs/heatmap-fix-zero-uv-risk.md. */
export const TWO_LAYER_LAMBDA = 1

export interface LabStretchResult {
  /** Per-face value driving the heatmap. Non-finite (Infinity) = degenerate / unflattenable. */
  perFace: number[]
  /** Area-weighted RMS of the finite per-face values. */
  score: number
  /** Face id with the largest finite per-face value. */
  worstFace: number
  /** Number of pieces (UV islands by `face.pieceId`) that contributed. */
  pieceCount: number
}

const EPS = 1e-12

function triangleArea3d(a: Vec3, b: Vec3, c: Vec3): number {
  const ab: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const ac: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  const cross: Vec3 = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]]
  return Math.hypot(...cross) / 2
}

function triangleArea2d(a: Vec2, b: Vec2, c: Vec2): number {
  return Math.abs((a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])) / 2)
}

function median(values: number[]): number | undefined {
  if (!values.length) return undefined
  const sorted = [...values].sort((left, right) => left - right)
  const middle = sorted.length >> 1
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

/** Area-weighted RMS over finite per-face values (a single collapsed face cannot blow it up). */
function areaWeightedRms(perFace: number[], modelAreas: number[]): number {
  let weighted = 0
  let weight = 0
  perFace.forEach((value, faceId) => {
    if (Number.isFinite(value) && modelAreas[faceId] > EPS) {
      weighted += value * value * modelAreas[faceId]
      weight += modelAreas[faceId]
    }
  })
  return weight > EPS ? Math.sqrt(weighted / weight) : Number.POSITIVE_INFINITY
}

function argmaxFinite(perFace: number[]): number {
  let worst = 0
  perFace.forEach((value, faceId) => {
    if (value > (perFace[worst] ?? -1)) worst = faceId
  })
  return worst
}

function cleanScore(value: number): number {
  return Math.abs(value) < EPS ? 0 : value
}


/**
 * Core of the per-piece ('median' / 'twolayer') metric, driven by an explicit face grouping.
 *
 * `groupOf(faceId)` assigns each face to a piece. Two callers, two groupings:
 * - `calculateLabStretch` groups by the model's own `face.pieceId` (authored UV islands).
 * - `calculateLabStretchForGroups` groups by the *current cut graph's* face components, so the
 *   heatmap reacts the instant a cut splits a piece — without waiting for a rebuild that copies
 *   imported UVs back (`preserveComponent`) and would leave the area ratios unchanged.
 *
 * Layer A = `|log(ratio / group median ratio)|` (localization within a piece).
 * Layer B = `|log(group median ratio / global median of group ratios)|` (a uniformly-stretched
 * piece reads hot even though every face agrees with its own median).
 */
function scoreByGroup(model: ProjectModel, groupOf: (faceId: number) => number | undefined, lambda: number, mode: LabStretchMode): LabStretchResult {
  const { vertices, uvs, faces } = model
  const modelAreas: number[] = []
  const uvAreas: number[] = []
  faces.forEach((face) => {
    modelAreas.push(triangleArea3d(...face.vertices.map((id) => vertices[id]) as [Vec3, Vec3, Vec3]))
    uvAreas.push(triangleArea2d(...face.uvs.map((id) => uvs[id]) as [Vec2, Vec2, Vec2]))
  })

  const groupFaces = new Map<number, number[]>()
  faces.forEach((_, faceId) => {
    const key = groupOf(faceId)
    if (key === undefined) return
    const group = groupFaces.get(key)
    if (group) group.push(faceId)
    else groupFaces.set(key, [faceId])
  })

  // Layer A — per-face deviation from its own group's median ratio.
  const perFace = new Array<number>(faces.length).fill(Number.POSITIVE_INFINITY)
  // Group severity, computed once; reused by Layer B.
  const groupScale = new Map<number, number>()
  groupFaces.forEach((faceIds, key) => {
    const ratios: number[] = []
    faceIds.forEach((faceId) => {
      if (modelAreas[faceId] > EPS && uvAreas[faceId] > EPS) ratios.push(modelAreas[faceId] / uvAreas[faceId])
    })
    const baseline = median(ratios)
    if (baseline === undefined || baseline <= EPS) return
    groupScale.set(key, baseline)
    faceIds.forEach((faceId) => {
      if (modelAreas[faceId] > EPS && uvAreas[faceId] > EPS) perFace[faceId] = Math.abs(Math.log((modelAreas[faceId] / uvAreas[faceId]) / baseline))
    })
  })

  if (mode === 'median') {
    return { perFace, score: cleanScore(areaWeightedRms(perFace, modelAreas)), worstFace: argmaxFinite(perFace), pieceCount: groupFaces.size }
  }

  // Layer B — group severity = |log(group scale / global median of group scales)|.
  const globalScale = median([...groupScale.values()])
  if (globalScale !== undefined && globalScale > EPS) {
    const layerB = new Map<number, number>()
    groupScale.forEach((scale, key) => { layerB.set(key, Math.abs(Math.log(scale / globalScale))) })
    faces.forEach((_, faceId) => {
      if (Number.isFinite(perFace[faceId])) {
        perFace[faceId] = perFace[faceId] + lambda * (layerB.get(groupOf(faceId)!) ?? 0)
      }
    })
  }
  return { perFace, score: cleanScore(areaWeightedRms(perFace, modelAreas)), worstFace: argmaxFinite(perFace), pieceCount: groupFaces.size }
}

export function calculateLabStretch(model: ProjectModel, mode: LabStretchMode = 'median', lambda = TWO_LAYER_LAMBDA): LabStretchResult {
  if (mode === 'cv') return scoreCv(model)
  return scoreByGroup(model, (faceId) => model.faces[faceId].pieceId, lambda, mode)
}

/**
 * Per-piece stretch scored on the **current cut graph's** face components (see `faceComponents`),
 * reading the model's imported UVs. This is the reactive input for the lab: adding a seam re-slices
 * the groupings immediately, so a split shows up without a rebuild. Unsplit components keep their
 * UVs, so they correctly read unchanged. Faces not covered by any component (isolated by seams)
 * read degenerate (magenta).
 */
export function calculateLabStretchForGroups(model: ProjectModel, components: number[][], mode: LabStretchMode = 'median', lambda = TWO_LAYER_LAMBDA): LabStretchResult {
  if (mode === 'cv') return scoreCv(model)
  const componentOf = new Map<number, number>()
  components.forEach((faceIds, index) => { faceIds.forEach((faceId) => componentOf.set(faceId, index)) })
  return scoreByGroup(model, (faceId) => componentOf.get(faceId), lambda, mode)
}

/** Archived global-mean CV (mode 'cv'): per-face deviation from the mesh-wide mean ratio o. */
function scoreCv(model: ProjectModel): LabStretchResult {
  const { vertices, uvs, faces } = model
  const modelAreas: number[] = []
  const uvAreas: number[] = []
  faces.forEach((face) => {
    modelAreas.push(triangleArea3d(...face.vertices.map((id) => vertices[id]) as [Vec3, Vec3, Vec3]))
    uvAreas.push(triangleArea2d(...face.uvs.map((id) => uvs[id]) as [Vec2, Vec2, Vec2]))
  })
  const measurableUv = uvAreas.reduce((sum, area, faceId) => modelAreas[faceId] > EPS && area > EPS ? sum + area : sum, 0)
  const measurableModel = modelAreas.reduce((sum, area, faceId) => modelAreas[faceId] > EPS && uvAreas[faceId] > EPS ? sum + area : sum, 0)
  const o = measurableUv > EPS ? measurableModel / measurableUv : Number.POSITIVE_INFINITY
  const perFace = uvAreas.map((uvArea, faceId) =>
    uvArea > EPS && modelAreas[faceId] > EPS && o > EPS
      ? Math.abs(modelAreas[faceId] / uvArea - o) / o
      : Number.POSITIVE_INFINITY,
  )
  return { perFace, score: cleanScore(areaWeightedRms(perFace, modelAreas)), worstFace: argmaxFinite(perFace), pieceCount: 1 }
}
