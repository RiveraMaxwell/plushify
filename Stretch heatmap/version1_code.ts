// @ts-nocheck
//
// ============================================================================
//  STRETCH HEATMAP — VERSION 1 (SVD directional modes)
//  Archived reference. Not compiled; not part of the app build.
//  Preserved before the "low-stretch UV map" (archived CV metric) replacement.
// ----------------------------------------------------------------------------
//  Source (as of archiving):
//    app/src/geometry/obj.ts:28-57    — ImportDiagnostics['stretch'] type
//    app/src/geometry/obj.ts:269-278  — triangleArea3d / triangleArea2d helpers
//    app/src/geometry/obj.ts:280-355  — calculateStretch (SVD body)
//    app/src/App.tsx:50-53            — HeatmapMode / ActiveHeatmap / StretchDiagnostics types
//    app/src/App.tsx:193-199          — heatmapColor (green->red gradient; SHARED with v2)
//    app/src/App.tsx:349-350          — activeHeatmap + heatmapMode state
//    app/src/App.tsx:425-431          — modeValues / displayedQuality(v1) / modeScore / inspectedScales
//    app/src/App.tsx:433             — v1 ViewportTool + 4-mode submenu (one long line; see file)
//  NOTE: calculateStretch() ends by also returning `areaBalance` (the v2 metric, archived in
//        version2_code). The SVD-specific output is everything except that field.
// ============================================================================

// --- app/src/geometry/obj.ts:28-57 (type) -----------------------------------
export interface ImportDiagnosticsV1 {
  objectCount: number
  groupCount: number
  triangleCount: number
  quadCount: number
  stretch: {
    score: number
    averageAreaRatio: number
    perFace: number[]
    stretchPerFace: number[]
    compressionPerFace: number[]
    shapePerFace: number[]
    directionalScales: Array<[number, number]>
    modeScores: { stretch: number; compression: number; shape: number }
    affectedAreaRatio: number
    worstFace: number
    degenerateFaces: number[]
    /** v2 heatmap (archived separately in version2_code). */
    areaBalance: { perFace: number[]; score: number; worstFace: number; pieceCount: number }
  }
}

// --- app/src/geometry/obj.ts:269-278 (helpers, shared with v2) ---------------
function triangleArea3d(a: Vec3, b: Vec3, c: Vec3): number {
  const ab: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const ac: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  const cross: Vec3 = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]]
  return Math.hypot(...cross) / 2
}

function triangleArea2d(a: Vec2, b: Vec2, c: Vec2): number {
  return Math.abs((a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])) / 2)
}

// --- app/src/geometry/obj.ts:280-355 (calculateStretch, SVD) ----------------
export function calculateStretch(vertices: Vec3[], uvs: Vec2[], faces: MeshFace[]): ImportDiagnosticsV1['stretch'] {
  const modelAreas: number[] = []
  const uvAreas: number[] = []
  faces.forEach((face) => {
    const modelArea = triangleArea3d(...face.vertices.map((id) => vertices[id]) as [Vec3, Vec3, Vec3])
    const uvArea = triangleArea2d(...face.uvs.map((id) => uvs[id]) as [Vec2, Vec2, Vec2])
    modelAreas.push(modelArea)
    uvAreas.push(uvArea)
  })
  const degenerateFaces = uvAreas.flatMap((area, faceId) => area <= 1e-12 ? [faceId] : [])
  // A collapsed face keeps its 3D area but loses its 2D area. Counting it in the global ratio
  // inflates `globalUvScale` for every other face, so one unflattenable piece would redden a model
  // that is otherwise fine. Measurable faces only: a failure is a hole in the reading, not a bias.
  const measurable = (faceId: number) => modelAreas[faceId] > 1e-12 && uvAreas[faceId] > 1e-12
  const measurableUvArea = uvAreas.reduce((sum, area, faceId) => measurable(faceId) ? sum + area : sum, 0)
  const measurableModelArea = modelAreas.reduce((sum, area, faceId) => measurable(faceId) ? sum + area : sum, 0)
  const averageAreaRatio = measurableUvArea > 1e-12
    ? measurableModelArea / measurableUvArea
    : Number.POSITIVE_INFINITY
  const globalUvScale = Number.isFinite(averageAreaRatio) ? 1 / Math.sqrt(averageAreaRatio) : 0
  const directionalScales = faces.map((face, faceId): [number, number] => {
    if (modelAreas[faceId] <= 1e-12 || uvAreas[faceId] <= 1e-12 || globalUvScale <= 0) return [Number.POSITIVE_INFINITY, 0]
    const [a, b, c] = face.vertices.map((id) => vertices[id]) as [Vec3, Vec3, Vec3]
    const [ta, tb, tc] = face.uvs.map((id) => uvs[id]) as [Vec2, Vec2, Vec2]
    const ab = b.map((value, axis) => value - a[axis]) as Vec3
    const ac = c.map((value, axis) => value - a[axis]) as Vec3
    const base = Math.hypot(...ab)
    const x = ab.reduce((sum, value, axis) => sum + value * ac[axis], 0) / base
    const y = Math.sqrt(Math.max(0, ac.reduce((sum, value) => sum + value * value, 0) - x * x))
    if (base <= 1e-12 || y <= 1e-12) return [Number.POSITIVE_INFINITY, 0]
    const du1: Vec2 = [tb[0] - ta[0], tb[1] - ta[1]]
    const du2: Vec2 = [tc[0] - ta[0], tc[1] - ta[1]]
    const j00 = du1[0] / base, j10 = du1[1] / base
    const j01 = (du2[0] - du1[0] * x / base) / y
    const j11 = (du2[1] - du1[1] * x / base) / y
    const squaredSum = j00 * j00 + j01 * j01 + j10 * j10 + j11 * j11
    const determinant = j00 * j11 - j01 * j10
    const discriminant = Math.sqrt(Math.max(0, squaredSum * squaredSum - 4 * determinant * determinant))
    const maximum = Math.sqrt(Math.max(0, (squaredSum + discriminant) / 2)) / globalUvScale
    const minimum = Math.sqrt(Math.max(0, (squaredSum - discriminant) / 2)) / globalUvScale
    return Number.isFinite(maximum) && minimum > 1e-12 ? [maximum, minimum] : [Number.POSITIVE_INFINITY, 0]
  })
  const stretchPerFace = directionalScales.map(([maximum]) => Number.isFinite(maximum) ? Math.max(0, maximum - 1) : Number.POSITIVE_INFINITY)
  const compressionPerFace = directionalScales.map(([, minimum]) => minimum > 0 ? Math.max(0, 1 / minimum - 1) : Number.POSITIVE_INFINITY)
  const shapePerFace = directionalScales.map(([maximum, minimum]) => Number.isFinite(maximum) && minimum > 0 ? maximum / minimum - 1 : Number.POSITIVE_INFINITY)
  const perFace = stretchPerFace.map((stretch, faceId) => Math.max(stretch, compressionPerFace[faceId]))
  const totalModelArea = modelAreas.reduce((sum, area) => sum + area, 0)
  const weightedScore = (values: number[]) => {
    let sum = 0, weight = 0
    values.forEach((value, faceId) => {
      if (!Number.isFinite(value) || modelAreas[faceId] <= 1e-12) return
      sum += value * value * modelAreas[faceId]
      weight += modelAreas[faceId]
    })
    return weight > 1e-12 ? Math.sqrt(sum / weight) : Number.POSITIVE_INFINITY
  }
  const cleanScore = (value: number) => Math.abs(value) < 1e-12 ? 0 : value
  const score = cleanScore(weightedScore(perFace))
  const modeScores = {
    stretch: cleanScore(weightedScore(stretchPerFace)),
    compression: cleanScore(weightedScore(compressionPerFace)),
    shape: cleanScore(weightedScore(shapePerFace)),
  }
  const affectedAreaRatio = totalModelArea > 1e-12
    ? modelAreas.reduce((sum, area, faceId) => sum + (perFace[faceId] >= .15 ? area : 0), 0) / totalModelArea
    : 1
  const worstFace = perFace.reduce((worst, value, faceId) => value > (perFace[worst] ?? -1) ? faceId : worst, 0)
  return { score, averageAreaRatio, perFace, stretchPerFace, compressionPerFace, shapePerFace, directionalScales, modeScores, affectedAreaRatio, worstFace, degenerateFaces, areaBalance: calculateAreaBalance(faces, modelAreas, uvAreas, weightedScore, cleanScore) }
}

// --- app/src/App.tsx:193-199 (heatmapColor; SHARED by v1 + v2) ---------------
function heatmapColor(value: number): Color {
  if (!Number.isFinite(value)) return new Color('#f04fc4')
  if (value <= .05) return new Color('#287f68').lerp(new Color('#62b790'), value / .05)
  if (value <= .15) return new Color('#62b790').lerp(new Color('#e5c15c'), (value - .05) / .1)
  if (value <= .3) return new Color('#e5c15c').lerp(new Color('#ee884f'), (value - .15) / .15)
  return new Color('#ee884f').lerp(new Color('#d9363e'), Math.min(1, (value - .3) / .7))
}

// --- app/src/App.tsx:50-53, 349-350, 425-431 (v1 UI wiring) -----------------
type HeatmapMode = 'overall' | 'stretch' | 'compression' | 'shape'
type ActiveHeatmap = 'none' | 'v1' | 'v2'
type StretchDiagnostics = import('./geometry/obj').ImportDiagnostics['stretch']

// state (App.tsx:349-350):
//   const [activeHeatmap, setActiveHeatmap] = useState<ActiveHeatmap>('none')
//   const [heatmapMode, setHeatmapMode] = useState<HeatmapMode>('overall')

// derived (App.tsx:425-431):
const modeValues = stretchDiagnostics && (heatmapMode === 'overall' ? stretchDiagnostics.perFace : heatmapMode === 'stretch' ? stretchDiagnostics.stretchPerFace : heatmapMode === 'compression' ? stretchDiagnostics.compressionPerFace : stretchDiagnostics.shapePerFace)
const showQuality = activeHeatmap !== 'none'
const displayedQuality = activeHeatmap === 'v1' ? modeValues : activeHeatmap === 'v2' ? stretchDiagnostics?.areaBalance.perFace : undefined
const modeScore = stretchDiagnostics && (heatmapMode === 'overall' ? stretchDiagnostics.score : stretchDiagnostics.modeScores[heatmapMode])
const inspectedFace = hoveredQualityFace ?? (activeHeatmap === 'v2' ? stretchDiagnostics?.areaBalance.worstFace : stretchDiagnostics?.worstFace)
const inspectedScales = inspectedFace === undefined ? undefined : stretchDiagnostics?.directionalScales[inspectedFace]

// v1 ViewportTool + 4-mode submenu live on App.tsx:433 (one long line):
//   <ViewportTool icon="◐" label={`Stretch heatmap v1 ${activeHeatmap === 'v1' ? 'on' : 'off'}`}
//     active={activeHeatmap === 'v1'}
//     onClick={() => setActiveHeatmap((current) => current === 'v1' ? 'none' : 'v1')}>
//     {activeHeatmap === 'v1' && <div>... 4 buttons: overall / stretch / compression / shape,
//       each onClick={() => setHeatmapMode(mode)} ...</div>}
//   </ViewportTool>


