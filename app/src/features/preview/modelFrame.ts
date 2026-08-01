import { representativePieceId, type PatternPiece, type ProjectModel, type Vec3 } from '../../types/project'

export interface ModelFrame {
  center: Vec3
  floorSize: number
  offset: Vec3
  radius: number
}

export interface PieceFrame {
  center: Vec3
  direction: Vec3
  radius: number
}

export function getModelFrame(model: ProjectModel): ModelFrame {
  if (!model.vertices.length) return { center: [0, 0.5, 0], floorSize: 4, offset: [0, 0, 0], radius: 1 }

  const min: Vec3 = [...model.vertices[0]]
  const max: Vec3 = [...model.vertices[0]]
  model.vertices.forEach((vertex) => vertex.forEach((value, axis) => {
    min[axis] = Math.min(min[axis], value)
    max[axis] = Math.max(max[axis], value)
  }))

  const width = max[0] - min[0]
  const height = max[1] - min[1]
  const depth = max[2] - min[2]
  const largestDimension = Math.max(width, height, depth, 0.001)
  const middleX = (min[0] + max[0]) / 2
  const middleZ = (min[2] + max[2]) / 2

  return {
    center: [0, height / 2, 0],
    floorSize: Math.max(largestDimension * 3.5, 1),
    offset: [-middleX, -min[1], -middleZ],
    radius: Math.sqrt(width ** 2 + height ** 2 + depth ** 2) / 2 || 1,
  }
}

export function getPieceFrame(model: ProjectModel, pattern: PatternPiece[], pieceId: number): PieceFrame | undefined {
  const faceIds = model.faces.flatMap((face, faceId) => representativePieceId(pattern, face.pieceId) === pieceId ? [faceId] : [])
  if (!faceIds.length) return
  const vertexIds = [...new Set(faceIds.flatMap((faceId) => model.faces[faceId].vertices))]
  const min: Vec3 = [...model.vertices[vertexIds[0]]], max: Vec3 = [...min]
  vertexIds.forEach((vertexId) => model.vertices[vertexId].forEach((value, axis) => {
    min[axis] = Math.min(min[axis], value)
    max[axis] = Math.max(max[axis], value)
  }))
  const center = min.map((value, axis) => (value + max[axis]) / 2) as Vec3
  const normal: Vec3 = [0, 0, 0]
  faceIds.forEach((faceId) => {
    const face = model.faces[faceId], a = model.vertices[face.vertices[0]], b = model.vertices[face.vertices[1]], c = model.vertices[face.vertices[2]]
    const ab = b.map((value, axis) => value - a[axis]) as Vec3, ac = c.map((value, axis) => value - a[axis]) as Vec3
    normal[0] += ab[1] * ac[2] - ab[2] * ac[1]
    normal[1] += ab[2] * ac[0] - ab[0] * ac[2]
    normal[2] += ab[0] * ac[1] - ab[1] * ac[0]
  })
  const normalLength = Math.hypot(...normal)
  const fallback = [1, .45, 1] as Vec3
  const fallbackLength = Math.hypot(...fallback)
  const direction = (normalLength > 1e-9 ? normal.map((value) => value / normalLength) : fallback.map((value) => value / fallbackLength)) as Vec3
  const radius = Math.max(...vertexIds.map((vertexId) => Math.hypot(...model.vertices[vertexId].map((value, axis) => value - center[axis]))), .001)
  return { center, direction, radius }
}