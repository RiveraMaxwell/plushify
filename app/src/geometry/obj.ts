import type { MeshFace, PatternPiece, ProjectModel, Vec2, Vec3 } from '../types/project'
import { classifyMirroredPieces } from './mirror'
import { findEquivalentPieces } from './pieceEquivalence'

export class ObjParseError extends Error {
  readonly line?: number

  constructor(message: string, line?: number) {
    super(line ? `Line ${line}: ${message}` : message)
    this.name = 'ObjParseError'
    this.line = line
  }
}

interface RawFace {
  vertices: [number, number, number]
  uvs: [number, number, number]
}

export interface ProcessedObj {
  model: ProjectModel
  unreducedModel: ProjectModel
  pieces: PatternPiece[]
  distortion: number
  diagnostics: ImportDiagnostics
}

export interface ImportDiagnostics {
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
  }
}

export function processObj(source: string): ProcessedObj {
  const vertices: Vec3[] = []
  const uvs: Vec2[] = []
  const rawFaces: RawFace[] = []
  const objects = new Set<string>()
  const groups = new Set<string>()
  let triangleCount = 0
  let quadCount = 0

  source.split(/\r?\n/).forEach((rawLine, index) => {
    const lineNumber = index + 1
    const fields = rawLine.replace(/#.*$/, '').trim().split(/\s+/)
    if (!fields[0]) return
    if (fields[0] === 'v') {
      if (fields.length < 4) throw new ObjParseError('Vertex requires three coordinates.', lineNumber)
      vertices.push(readNumbers(fields.slice(1, 4), 'vertex', lineNumber) as Vec3)
    } else if (fields[0] === 'vt') {
      if (fields.length < 3) throw new ObjParseError('Texture coordinate requires two values.', lineNumber)
      uvs.push(readNumbers(fields.slice(1, 3), 'texture coordinate', lineNumber) as Vec2)
    } else if (fields[0] === 'f') {
      const corners = fields.slice(1)
      if (corners.length < 3 || corners.length > 4) throw new ObjParseError('Only triangle and quad faces are supported.', lineNumber)
      if (corners.length === 3) triangleCount++
      else quadCount++
      const parsed = corners.map((corner) => parseCorner(corner, vertices.length, uvs.length, lineNumber))
      const triangles = corners.length === 3
        ? [[parsed[0], parsed[1], parsed[2]]]
        : [[parsed[0], parsed[1], parsed[2]], [parsed[0], parsed[2], parsed[3]]]
      for (const triangle of triangles) {
        rawFaces.push({
          vertices: triangle.map((corner) => corner.vertex) as [number, number, number],
          uvs: triangle.map((corner) => corner.uv) as [number, number, number],
        })
      }
    } else if (fields[0] === 'o') {
      objects.add(fields.slice(1).join(' ') || `object-${objects.size + 1}`)
    } else if (fields[0] === 'g') {
      groups.add(fields.slice(1).join(' ') || `group-${groups.size + 1}`)
    }
  })

  if (!vertices.length) throw new ObjParseError('No vertices were found.')
  if (!uvs.length) throw new ObjParseError('A UV map is required.')
  if (!rawFaces.length) throw new ObjParseError('No triangle or quad faces were found.')

  const { normalized, size } = normalizeVertices(vertices)
  const islandIds = findUvIslands(rawFaces)
  const seamMasks = findSeamMasks(rawFaces)
  const unreducedFaces = rawFaces.map((face) => ({ ...face, uvs: [...face.uvs] as [number, number, number] }))
  const faces: MeshFace[] = rawFaces.map((face, id) => ({ ...face, pieceId: islandIds[id], seamMask: seamMasks[id] }))
  const originalFaces: MeshFace[] = unreducedFaces.map((face, id) => ({ ...face, pieceId: islandIds[id], seamMask: seamMasks[id] }))
  const model = { vertices: normalized, uvs, faces, originalSize: size }
  const faceGroups = Array.from({ length: Math.max(...islandIds) + 1 }, (_, islandId) =>
    faces.flatMap((_, faceId) => islandIds[faceId] === islandId ? [faceId] : []))
  const matches = findEquivalentPieces(model, faceGroups)
  applyRepresentativeUvs(model, faceGroups, matches)
  const links = matches.map((match) => match?.representativeId)
  const pieceNames = generatedPieceNames(links)
  const pieces: PatternPiece[] = Array.from({ length: Math.max(...islandIds) + 1 }, (_, id) => ({
    id,
    templateId: links[id] ?? id,
    displayId: links[id] === undefined ? links.slice(0, id + 1).filter((link) => link === undefined).length : 0,
    name: pieceNames[id],
    faceIds: rawFaces.flatMap((_, faceId) => islandIds[faceId] === id ? [faceId] : []),
    colorId: 'fabric-1',
    rotation: 0,
  }))
  pieces.forEach((piece) => { if (piece.templateId !== piece.id) piece.displayId = pieces[piece.templateId!].displayId })
  classifyMirroredPieces(model, pieces)
  // Import diagnostics must describe the uploaded UV map, not the UV indices
  // remapped by optional equivalent-piece reduction.
  const stretch = calculateStretch(normalized, uvs, originalFaces)
  return {
    model,
    unreducedModel: { vertices: normalized, uvs, faces: originalFaces, originalSize: size },
    pieces,
    distortion: stretch.score,
    diagnostics: {
      objectCount: Math.max(objects.size, 1),
      groupCount: groups.size,
      triangleCount,
      quadCount,
      stretch,
    },
  }
}

function applyRepresentativeUvs(model: ProjectModel, faceGroups: number[][], matches: ReturnType<typeof findEquivalentPieces>): void {
  matches.forEach((match, pieceId) => {
    if (!match) return
    const representativeFaces = faceGroups[match.representativeId]
    faceGroups[pieceId].forEach((faceId) => {
      const face = model.faces[faceId]
      const mapped = face.vertices.map((vertexId) => match.vertexMap.get(vertexId)!)
      const representative = representativeFaces.map((id) => model.faces[id]).find((candidate) =>
        mapped.every((vertexId) => candidate.vertices.includes(vertexId)))
      if (!representative) throw new Error('Equivalent piece correspondence is incomplete.')
      face.uvs = mapped.map((vertexId) => representative.uvs[representative.vertices.indexOf(vertexId)]) as [number, number, number]
    })
  })
}

function generatedPieceNames(links: (number | undefined)[]): string[] {
  const templateNumbers = new Map<number, number>()
  const copyNumbers = new Map<number, number>()
  let templateCount = 0
  return links.map((matchId, id) => {
    const representativeId = matchId ?? id
    if (!templateNumbers.has(representativeId)) templateNumbers.set(representativeId, ++templateCount)
    const templateNumber = templateNumbers.get(representativeId)!
    const copyNumber = (copyNumbers.get(representativeId) ?? 0) + 1
    copyNumbers.set(representativeId, copyNumber)
    return matchId === undefined ? `Piece ${templateNumber}` : `Piece ${templateNumber} copy ${copyNumber}`
  })
}

function readNumbers(values: string[], label: string, line: number): number[] {
  const numbers = values.map(Number)
  if (numbers.some((value) => !Number.isFinite(value))) throw new ObjParseError(`Invalid ${label} number.`, line)
  return numbers
}

function parseCorner(value: string, vertexCount: number, uvCount: number, line: number) {
  const fields = value.split('/')
  if (!fields[0] || !fields[1]) throw new ObjParseError('Every face corner must include a UV index (v/vt).', line)
  return {
    vertex: resolveIndex(fields[0], vertexCount, 'vertex', line),
    uv: resolveIndex(fields[1], uvCount, 'UV', line),
  }
}

function resolveIndex(value: string, count: number, label: string, line: number): number {
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed === 0) throw new ObjParseError(`Invalid ${label} index.`, line)
  const index = parsed > 0 ? parsed - 1 : count + parsed
  if (index < 0 || index >= count) throw new ObjParseError(`${label} index is out of range.`, line)
  return index
}

function normalizeVertices(vertices: Vec3[]): { normalized: Vec3[]; size: Vec3 } {
  const min: Vec3 = [...vertices[0]]
  const max: Vec3 = [...vertices[0]]
  for (const vertex of vertices) {
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis], vertex[axis])
      max[axis] = Math.max(max[axis], vertex[axis])
    }
  }
  const size: Vec3 = [max[0] - min[0], max[1] - min[1], max[2] - min[2]]
  const scale = Math.max(...size) || 1
  const center: Vec3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2]
  return {
    size,
    normalized: vertices.map((vertex) => [
      (vertex[0] - center[0]) / scale,
      (vertex[1] - center[1]) / scale,
      (vertex[2] - center[2]) / scale,
    ]),
  }
}

function edgeKey(a: number, b: number): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`
}

function findUvIslands(faces: RawFace[]): number[] {
  const coordinateOwners = new Map<number, number[]>()
  faces.forEach((face, faceId) => {
    for (const uvId of face.uvs) {
      coordinateOwners.set(uvId, [...(coordinateOwners.get(uvId) ?? []), faceId])
    }
  })
  const ids = Array(faces.length).fill(-1) as number[]
  let island = 0
  for (let start = 0; start < faces.length; start++) {
    if (ids[start] !== -1) continue
    const queue = [start]
    ids[start] = island
    while (queue.length) {
      const faceId = queue.pop()!
      const face = faces[faceId]
      for (const uvId of face.uvs) {
        const owners = coordinateOwners.get(uvId) ?? []
        owners.forEach((neighbor) => {
          if (ids[neighbor] === -1) {
            ids[neighbor] = island
            queue.push(neighbor)
          }
        })
      }
    }
    island++
  }
  return ids
}

function findSeamMasks(faces: RawFace[]): number[] {
  const counts = new Map<string, number>()
  for (const face of faces) {
    for (let edge = 0; edge < 3; edge++) {
      const key = edgeKey(face.uvs[edge], face.uvs[(edge + 1) % 3])
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
  }
  return faces.map((face) => face.uvs.reduce((mask, uv, edge) => {
    const key = edgeKey(uv, face.uvs[(edge + 1) % 3])
    return counts.get(key) === 1 ? mask | (1 << edge) : mask
  }, 0))
}

function triangleArea3d(a: Vec3, b: Vec3, c: Vec3): number {
  const ab: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const ac: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  const cross: Vec3 = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]]
  return Math.hypot(...cross) / 2
}

function triangleArea2d(a: Vec2, b: Vec2, c: Vec2): number {
  return Math.abs((a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])) / 2)
}

export function calculateStretch(vertices: Vec3[], uvs: Vec2[], faces: MeshFace[]): ImportDiagnostics['stretch'] {
  const modelAreas: number[] = []
  const uvAreas: number[] = []
  faces.forEach((face) => {
    const modelArea = triangleArea3d(...face.vertices.map((id) => vertices[id]) as [Vec3, Vec3, Vec3])
    const uvArea = triangleArea2d(...face.uvs.map((id) => uvs[id]) as [Vec2, Vec2, Vec2])
    modelAreas.push(modelArea)
    uvAreas.push(uvArea)
  })
  const degenerateFaces = uvAreas.flatMap((area, faceId) => area <= 1e-12 ? [faceId] : [])
  const totalUvArea = uvAreas.reduce((sum, area) => sum + area, 0)
  const averageAreaRatio = totalUvArea > 1e-12
    ? modelAreas.reduce((sum, area) => sum + area, 0) / totalUvArea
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
  const weightedScore = (values: number[]) => degenerateFaces.length || totalModelArea <= 1e-12 || values.some((value) => !Number.isFinite(value))
    ? Number.POSITIVE_INFINITY
    : Math.sqrt(values.reduce((sum, value, faceId) => sum + value * value * modelAreas[faceId], 0) / totalModelArea)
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
  return { score, averageAreaRatio, perFace, stretchPerFace, compressionPerFace, shapePerFace, directionalScales, modeScores, affectedAreaRatio, worstFace, degenerateFaces }
}