// Copied from app/src/geometry/pieceEquivalence.ts (Riverify). Only the types import path changed.
import type { ProjectModel, Vec3 } from './types'

export interface PieceMatch {
  representativeId: number
  vertexMap: Map<number, number>
}

type PieceGraph = {
  faceIds: number[]
  faces: Map<number, [number, number, number]>
  vertices: number[]
  neighbors: Map<number, Map<number, number>>
  faceKeys: Set<string>
}

/** Finds congruent mesh regions from topology and 3D edge lengths, independent of UV layout. */
export function findEquivalentPieces(model: ProjectModel, faceGroups: number[][]): Array<PieceMatch | undefined> {
  const tolerance = Math.max(modelScale(model.vertices) * 1e-6, 1e-9)
  const graphs = faceGroups.map((faceIds) => buildGraph(model, faceIds))
  const matches: Array<PieceMatch | undefined> = Array(graphs.length).fill(undefined)

  for (let candidateId = 0; candidateId < graphs.length; candidateId++) {
    for (let representativeId = 0; representativeId < candidateId; representativeId++) {
      if (matches[representativeId]) continue
      const vertexMap = matchGraphs(graphs[candidateId], graphs[representativeId], tolerance)
      if (vertexMap) {
        matches[candidateId] = { representativeId, vertexMap }
        break
      }
    }
  }
  return matches
}

function buildGraph(model: ProjectModel, faceIds: number[]): PieceGraph {
  const vertices = [...new Set(faceIds.flatMap((faceId) => model.faces[faceId]?.vertices ?? []))].sort((a, b) => a - b)
  const faces = new Map<number, [number, number, number]>()
  const neighbors = new Map(vertices.map((vertexId) => [vertexId, new Map<number, number>()]))
  const faceKeys = new Set<string>()
  faceIds.forEach((faceId) => {
    const face = model.faces[faceId]
    if (!face) return
    faces.set(faceId, face.vertices)
    faceKeys.add(faceKey(face.vertices))
    face.vertices.forEach((a, edge) => {
      const b = face.vertices[(edge + 1) % 3]
      const length = distance(model.vertices[a], model.vertices[b])
      neighbors.get(a)?.set(b, length)
      neighbors.get(b)?.set(a, length)
    })
  })
  return { faceIds, faces, vertices, neighbors, faceKeys }
}

function matchGraphs(candidate: PieceGraph, representative: PieceGraph, tolerance: number): Map<number, number> | undefined {
  if (candidate.faceIds.length !== representative.faceIds.length || candidate.vertices.length !== representative.vertices.length) return
  const options = new Map<number, number[]>()
  for (const vertexId of candidate.vertices) {
    const signature = vertexSignature(candidate, vertexId, tolerance)
    const compatible = representative.vertices.filter((otherId) => vertexSignature(representative, otherId, tolerance) === signature)
    if (!compatible.length) return
    options.set(vertexId, compatible)
  }
  const order = [...candidate.vertices].sort((a, b) => options.get(a)!.length - options.get(b)!.length || candidate.neighbors.get(b)!.size - candidate.neighbors.get(a)!.size)
  const mapping = new Map<number, number>(), used = new Set<number>()

  const search = (index: number): boolean => {
    if (index === order.length) return mappedFacesMatch(candidate, representative, mapping)
    const vertexId = order[index]
    for (const otherId of options.get(vertexId)!) {
      if (used.has(otherId) || !mappedNeighborsAgree(candidate, representative, vertexId, otherId, mapping, tolerance)) continue
      mapping.set(vertexId, otherId); used.add(otherId)
      if (search(index + 1)) return true
      mapping.delete(vertexId); used.delete(otherId)
    }
    return false
  }
  return search(0) ? mapping : undefined
}

function vertexSignature(graph: PieceGraph, vertexId: number, tolerance: number): string {
  const lengths = [...graph.neighbors.get(vertexId)!.values()].map((length) => Math.round(length / tolerance)).sort((a, b) => a - b)
  return `${lengths.length}:${lengths.join(',')}`
}

function mappedNeighborsAgree(candidate: PieceGraph, representative: PieceGraph, vertexId: number, otherId: number, mapping: Map<number, number>, tolerance: number): boolean {
  for (const [mappedVertex, mappedOther] of mapping) {
    const first = candidate.neighbors.get(vertexId)!.get(mappedVertex)
    const second = representative.neighbors.get(otherId)!.get(mappedOther)
    if ((first === undefined) !== (second === undefined)) return false
    if (first !== undefined && second !== undefined && Math.abs(first - second) > tolerance) return false
  }
  return true
}

function mappedFacesMatch(candidate: PieceGraph, representative: PieceGraph, mapping: Map<number, number>): boolean {
  return candidate.faceIds.every((faceId) => {
    const vertices = candidate.faces.get(faceId)!
    return representative.faceKeys.has(faceKey(vertices.map((vertexId) => mapping.get(vertexId)!) as [number, number, number]))
  })
}

function faceKey(vertices: [number, number, number]): string { return [...vertices].sort((a, b) => a - b).join(':') }
function distance(a: Vec3, b: Vec3): number { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) }
function modelScale(vertices: Vec3[]): number {
  if (!vertices.length) return 1
  const min: Vec3 = [...vertices[0]], max: Vec3 = [...vertices[0]]
  vertices.forEach((vertex) => vertex.forEach((value, axis) => { min[axis] = Math.min(min[axis], value); max[axis] = Math.max(max[axis], value) }))
  return Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) || 1
}