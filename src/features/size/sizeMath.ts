import { DEFAULT_FABRIC_WIDTH_CM, pieceCopyPlan, type CoordinateFrame, type FabricColor, type PatternPiece, type ProjectModel, type Vec2, type Vec3 } from '../../types/project'

export type DimensionAxis = 'length' | 'width' | 'height'

export interface PhysicalDimensions {
  length: number
  width: number
  height: number
}

export interface ScaleCalibration { modelToPhysicalScale: number }

export interface FabricEstimate {
  colorId: string
  name: string
  value: string
  fur?: FabricColor['fur']
  areaCm2: number
  lengthCm: number
  yards: number
}

/** Fixed fabric length per yard: 36 in. Bolt width varies by supplier. */
export const YARD_CM = 36 * 2.54

export function yardsNeeded(lengthCm: number): number {
  if (!Number.isFinite(lengthCm) || lengthCm <= 0) return 1
  return Math.max(1, Math.ceil(lengthCm / YARD_CM - 1e-9))
}

export function modelRanges(model: ProjectModel): Vec3 {
  const original = model.originalSize
  if (original?.length === 3 && original.every((value) => Number.isFinite(value) && value > 0)) return original
  if (!model.vertices.length) return [1, 1, 1]
  const min: Vec3 = [...model.vertices[0]], max: Vec3 = [...model.vertices[0]]
  model.vertices.forEach((vertex) => vertex.forEach((value, axis) => {
    min[axis] = Math.min(min[axis], value)
    max[axis] = Math.max(max[axis], value)
  }))
  return max.map((value, axis) => Math.max(value - min[axis], 1e-9)) as Vec3
}

export function dimensionsFromScale(model: ProjectModel, calibration: ScaleCalibration): PhysicalDimensions {
  const [width, height, depth] = modelRanges(model).map((range) => range * calibration.modelToPhysicalScale)
  return { length: depth, width, height }
}

/** Measures semantic right/up/front extents, independent of storage-axis order. */
export function dimensionsFromFrameScale(model: ProjectModel, calibration: ScaleCalibration, frame: CoordinateFrame): PhysicalDimensions {
  const extent = (direction: Vec3) => {
    const length = Math.hypot(...direction)
    if (!model.vertices.length || length <= 1e-9) return 0
    const unit = direction.map((value) => value / length) as Vec3
    const values = model.vertices.map((vertex) => vertex[0] * unit[0] + vertex[1] * unit[1] + vertex[2] * unit[2])
    return (Math.max(...values) - Math.min(...values)) * calibration.modelToPhysicalScale
  }
  return { width: extent(frame.right), height: extent(frame.up), length: extent(frame.front) }
}

export function scaleForDimension(model: ProjectModel, axis: DimensionAxis, valueCm: number, frame: CoordinateFrame): ScaleCalibration {
  const direction = axis === 'width' ? frame.right : axis === 'height' ? frame.up : frame.front
  const range = dimensionsFromFrameScale(model, { modelToPhysicalScale: 1 }, frame)[axis]
  if (!Number.isFinite(direction[0] + direction[1] + direction[2]) || range <= 0) throw new Error('Coordinate-frame dimension must be positive and finite.')
  return calibrateScale(range, valueCm)
}

export function calibrateScale(modelDistance: number, physicalDistanceCm: number): ScaleCalibration {
  if (!Number.isFinite(modelDistance) || modelDistance <= 0 || !Number.isFinite(physicalDistanceCm) || physicalDistanceCm <= 0) throw new Error('Calibration distances must be positive finite numbers.')
  return { modelToPhysicalScale: physicalDistanceCm / modelDistance }
}

export function patternScaleFromCalibration(model: ProjectModel, calibration: ScaleCalibration): number {
  let modelArea = 0, uvArea = 0
  model.faces.forEach((face) => {
    modelArea += triangleArea3d(...face.vertices.map((id) => model.vertices[id]) as [Vec3, Vec3, Vec3])
    uvArea += triangleArea2d(...face.uvs.map((id) => model.uvs[id]) as [Vec2, Vec2, Vec2])
  })
  return modelArea > 0 && uvArea > 0 ? calibration.modelToPhysicalScale * Math.sqrt(modelArea / uvArea) : calibration.modelToPhysicalScale
}

/** How much a piece's flattened (UV) area disagrees with its real 3D surface area, relative to the
 *  mesh. The global pattern scale uses one mesh-wide 3D/UV ratio for every piece, so a piece whose
 *  local ratio differs from the typical one is sized by a value that is locally wrong — its printed
 *  area (and fabric forecast) drifts from reality. We compare each piece's local ratio to the median
 *  ratio across pieces (robust to one outlier dragging the mean), so a distorted piece stands out
 *  from its neighbors regardless of its size. Read-only: reports the drift, changes no output. */
export function pieceAreaDrift(model: ProjectModel, pattern: PatternPiece[]): { worstName?: string; worstError: number; unreliableCount: number } {
  const UNRELIABLE = 0.1 // a piece whose area is off by >10% cannot be trusted for print sizing
  const pieces = pattern.filter((piece) => (piece.templateId ?? piece.id) === piece.id && piece.includeInPrint !== false)
  const ratios: { name: string; error: number }[] = []
  pieces.forEach((piece) => {
    let pieceModelArea = 0, pieceUvArea = 0
    piece.faceIds.forEach((faceId) => {
      const face = model.faces[faceId]
      if (!face) return
      pieceModelArea += triangleArea3d(...face.vertices.map((id) => model.vertices[id]) as [Vec3, Vec3, Vec3])
      pieceUvArea += triangleArea2d(...face.uvs.map((id) => model.uvs[id]) as [Vec2, Vec2, Vec2])
    })
    if (!(pieceUvArea > 0)) return
    ratios.push({ name: piece.name, error: pieceModelArea / pieceUvArea })
  })
  if (!ratios.length) return { worstError: 0, unreliableCount: 0 }
  const sorted = [...ratios].map((entry) => entry.error).sort((a, b) => a - b)
  const median = sorted.length % 2 ? sorted[(sorted.length - 1) >> 1] : (sorted[sorted.length >> 1] + sorted[(sorted.length >> 1) - 1]) / 2
  if (!(median > 0)) return { worstError: 0, unreliableCount: 0 }
  let worst: { name: string; error: number } | undefined
  let unreliableCount = 0
  ratios.forEach((entry) => {
    const error = Math.abs(entry.error / median - 1)
    if (error > UNRELIABLE) unreliableCount++
    if (!worst || error > worst.error) worst = { name: entry.name, error }
  })
  return { worstName: worst?.name, worstError: worst?.error ?? 0, unreliableCount }
}

export function scaledModelDistance(calibration: ScaleCalibration, start: Vec3, end: Vec3): number {
  return Math.hypot(end[0] - start[0], end[1] - start[1], end[2] - start[2]) * calibration.modelToPhysicalScale
}

export function fabricEstimatesFromScale(model: ProjectModel, pattern: PatternPiece[], colors: FabricColor[], calibration: ScaleCalibration, seamAllowanceMm: number, fabricWidthCm: number = DEFAULT_FABRIC_WIDTH_CM): FabricEstimate[] {
  const scale = patternScaleFromCalibration(model, calibration)
  const allowanceCm = Math.min(Math.max(seamAllowanceMm, 0), 50) / 10
  const areas = new Map<string, number>()
  pattern.filter((piece) => (piece.templateId ?? piece.id) === piece.id && piece.includeInPrint !== false).forEach((piece) => {
    let uvArea = 0, seamLength = 0
    piece.faceIds.forEach((faceId) => {
      const face = model.faces[faceId]
      if (!face) return
      uvArea += triangleArea2d(...face.uvs.map((id) => model.uvs[id]) as [Vec2, Vec2, Vec2])
      for (let edge = 0; edge < 3; edge++) {
        if ((face.seamMask & (1 << edge)) === 0) continue
        const start = model.uvs[face.uvs[edge]], end = model.uvs[face.uvs[(edge + 1) % 3]]
        seamLength += Math.hypot(end[0] - start[0], end[1] - start[1])
      }
    })
    const cutArea = uvArea * scale ** 2 + seamLength * scale * allowanceCm + Math.PI * allowanceCm ** 2
    const plan = pieceCopyPlan(pattern, piece.id)
    const area = cutArea * (plan.copies + plan.flippedCopies)
    areas.set(piece.colorId, (areas.get(piece.colorId) ?? 0) + area)
  })
  return colors.flatMap((color) => {
    const areaCm2 = areas.get(color.id) ?? 0
    if (areaCm2 <= 0) return []
    const width = Number.isFinite(fabricWidthCm) && fabricWidthCm > 0 ? Math.min(fabricWidthCm, 1000) : DEFAULT_FABRIC_WIDTH_CM
    const lengthCm = areaCm2 / width * 1.15
    return [{ ...color, colorId: color.id, areaCm2, lengthCm, yards: yardsNeeded(lengthCm) }]
  })
}

function triangleArea3d(a: Vec3, b: Vec3, c: Vec3): number {
  const ab: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const ac: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  return Math.hypot(ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]) / 2
}

function triangleArea2d(a: Vec2, b: Vec2, c: Vec2): number {
  return Math.abs((a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])) / 2)
}