// Copied from app/src/geometry/mirror.ts (Riverify). Only the types import path changed.
import { meshEdgeKey, type PatternPiece, type ProjectModel, type Vec3 } from './types'

export type MirrorAxis = 0 | 1 | 2

export interface MirrorEdgeMap {
  axis: MirrorAxis
  tolerance: number
  vertexPartners: Array<number | undefined>
  edgePartners: Map<string, string>
  unmatchedEdgeCount: number
}

export interface MirrorEdgeMapOptions {
  /** Explicit mirror axis. When omitted the best axis is auto-detected. */
  axis?: MirrorAxis
  /** Spatial tolerance factor relative to mesh bounding-box diagonal. */
  toleranceFactor?: number
}

const DEFAULT_TOLERANCE_FACTOR = 1e-5
const ALL_AXES: MirrorAxis[] = [0, 1, 2]

/**
 * Builds a mirror edge map, optionally auto-detecting the best reflection axis.
 *
 * When `options.axis` is provided only that axis is evaluated.
 * Otherwise all three axes are scored and the one with the most vertex pairs
 * (tie-broken by fewest unmatched edges) is selected.
 */
export function buildMirrorEdgeMap(model: ProjectModel, options: MirrorEdgeMapOptions = {}): MirrorEdgeMap {
  const toleranceFactor = options.toleranceFactor ?? DEFAULT_TOLERANCE_FACTOR
  if (options.axis !== undefined) return buildMirrorEdgeMapForAxis(model, options.axis, toleranceFactor)
  return ALL_AXES.map((axis) => buildMirrorEdgeMapForAxis(model, axis, toleranceFactor))
    .reduce((best, candidate) => {
      const bestPairs = best.vertexPartners.filter((p) => p !== undefined).length
      const candidatePairs = candidate.vertexPartners.filter((p) => p !== undefined).length
      if (candidatePairs > bestPairs) return candidate
      if (candidatePairs === bestPairs && candidate.unmatchedEdgeCount < best.unmatchedEdgeCount) return candidate
      return best
    })
}

function buildMirrorEdgeMapForAxis(model: ProjectModel, axis: MirrorAxis, toleranceFactor: number): MirrorEdgeMap {
  const scale = meshScale(model.vertices)
  const tolerance = Math.max(scale * toleranceFactor, Number.EPSILON * 100)
  const index = buildSpatialIndex(model.vertices, tolerance)
  const candidates = model.vertices.map((vertex) => closestMirroredVertex(model.vertices, index, vertex, tolerance, axis))
  const vertexPartners = candidates.map((partner, vertexId) =>
    partner !== undefined && candidates[partner] === vertexId ? partner : undefined)
  const edges = new Set(model.faces.flatMap((face) => face.vertices.map((vertexId, edge) =>
    meshEdgeKey(vertexId, face.vertices[(edge + 1) % 3]))))
  const edgePartners = new Map<string, string>()

  edges.forEach((key) => {
    const [a, b] = edgeVertices(key)
    const mirroredA = vertexPartners[a], mirroredB = vertexPartners[b]
    if (mirroredA === undefined || mirroredB === undefined) return
    const partner = meshEdgeKey(mirroredA, mirroredB)
    if (edges.has(partner)) edgePartners.set(key, partner)
  })

  return { axis, tolerance, vertexPartners, edgePartners, unmatchedEdgeCount: edges.size - edgePartners.size }
}

export function classifyMirroredPieces(model: ProjectModel, pattern: PatternPiece[]): void {
  const mirror = buildMirrorEdgeMap(model)
  const verticesFor = (piece: PatternPiece) => new Set(piece.faceIds.flatMap((faceId) => model.faces[faceId]?.vertices ?? []))
  const pieces = new Map(pattern.map((piece) => [piece.id, piece]))

  // Phase 1: For pieces already linked as copies, check if they are mirror-flipped.
  pattern.forEach((piece) => {
    if ((piece.templateId ?? piece.id) === piece.id) { delete piece.mirrored; return }
    const representative = pieces.get(piece.templateId!)
    if (!representative) { delete piece.mirrored; return }
    const candidateVertices = verticesFor(piece)
    const mirroredVertices = [...verticesFor(representative)].map((vertexId) => mirror.vertexPartners[vertexId])
    piece.mirrored = mirroredVertices.length === candidateVertices.size
      && mirroredVertices.every((vertexId) => vertexId !== undefined && candidateVertices.has(vertexId))
  })

  // Phase 2: Discover mirror equivalences for pieces not yet linked as copies.
  // For each representative piece, find unlinked pieces whose vertex set is
  // the mirror image of the representative's vertex set.
  const vertexSets = new Map(pattern.map((piece) => [piece.id, verticesFor(piece)]))
  const linked = new Set(pattern.filter((p) => (p.templateId ?? p.id) !== p.id).map((p) => p.id))
  for (const piece of pattern) {
    if (linked.has(piece.id)) continue
    if ((piece.templateId ?? piece.id) !== piece.id) continue
    const repVertices = vertexSets.get(piece.id)!
    const mirroredRep = [...repVertices].map((vid) => mirror.vertexPartners[vid])
    if (mirroredRep.some((vid) => vid === undefined)) continue
    const mirroredSet = new Set(mirroredRep)
    for (const candidate of pattern) {
      if (candidate.id === piece.id || linked.has(candidate.id)) continue
      if ((candidate.templateId ?? candidate.id) !== candidate.id) continue
      const candVertices = vertexSets.get(candidate.id)!
      if (candVertices.size === mirroredSet.size && [...candVertices].every((vid) => mirroredSet.has(vid))) {
        candidate.templateId = piece.id
        candidate.mirrored = true
        linked.add(candidate.id)
      }
    }
  }
}

function buildSpatialIndex(vertices: Vec3[], cellSize: number): Map<string, number[]> {
  const index = new Map<string, number[]>()
  vertices.forEach((vertex, vertexId) => {
    const key = cellKey(vertex, cellSize)
    const bucket = index.get(key)
    if (bucket) bucket.push(vertexId)
    else index.set(key, [vertexId])
  })
  return index
}

function closestMirroredVertex(vertices: Vec3[], index: Map<string, number[]>, vertex: Vec3, tolerance: number, axis: MirrorAxis): number | undefined {
  const target: Vec3 = [vertex[0], vertex[1], vertex[2]]
  target[axis] = -target[axis]
  let bestId: number | undefined
  let bestDistance = Number.POSITIVE_INFINITY
  let ambiguous = false
  const tieThreshold = Math.max(tolerance * 1e-6, Number.EPSILON * 10)
  const cell = target.map((value) => Math.floor(value / tolerance)) as Vec3

  for (let x = cell[0] - 1; x <= cell[0] + 1; x++) {
    for (let y = cell[1] - 1; y <= cell[1] + 1; y++) {
      for (let z = cell[2] - 1; z <= cell[2] + 1; z++) {
        for (const candidateId of index.get(`${x}:${y}:${z}`) ?? []) {
          const candidate = vertices[candidateId]
          const distance = Math.hypot(candidate[0] - target[0], candidate[1] - target[1], candidate[2] - target[2])
          if (distance < bestDistance - tieThreshold) {
            bestId = candidateId
            bestDistance = distance
            ambiguous = false
          } else if (Math.abs(distance - bestDistance) <= tieThreshold) {
            ambiguous = true
          }
        }
      }
    }
  }

  return !ambiguous && bestDistance <= tolerance ? bestId : undefined
}

function cellKey(vertex: Vec3, cellSize: number): string {
  return vertex.map((value) => Math.floor(value / cellSize)).join(':')
}

function meshScale(vertices: Vec3[]): number {
  if (!vertices.length) return 1
  const min: Vec3 = [...vertices[0]], max: Vec3 = [...vertices[0]]
  vertices.forEach((vertex) => vertex.forEach((value, axis) => {
    min[axis] = Math.min(min[axis], value)
    max[axis] = Math.max(max[axis], value)
  }))
  return Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) || 1
}

function edgeVertices(key: string): [number, number] {
  return key.split(':').map(Number) as [number, number]
}