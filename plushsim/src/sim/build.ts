import { unfoldTargets } from '../import/unfold'
import type { ProjectModel } from '../import/types'

/** Everything the solver needs, precomputed once per import. */
export interface SimMesh {
  vertexCount: number
  /** Shared-vertex positions, 3 per vertex. */
  positions: Float32Array
  /** Triangle indices into `positions`, 3 per face (render corner order). */
  indices: Uint32Array
  /** Unique mesh edges, 2 per edge. */
  edges: Uint32Array
  /** Flat-pattern rest length per edge. */
  rest: Float32Array
  /** 1 when the edge lies on a UV seam or a topological border. */
  boundary: Uint8Array
  /**
   * Median flat-pattern edge length over model edge length. The pattern is what the cloth can hold, so
   * a pattern smaller than the model caps how far the plush can inflate (volume ~ scale³).
   */
  patternScale: number
  /** Coincident vertex pairs across panels — the stitch that stops inflated panels cracking apart. */
  stitches: Uint32Array
  /** Enclosed volume of the imported model, before any parameter is applied. */
  volume0: number
  /** Lowest point of the imported model; the floor sits here. */
  floorY: number
  warnings: string[]
}

// A UV layout only counts as a pattern when its edges run at model scale. Wider than this and the UVs
// are a parameterisation (a sphere's u/v grid, a normalised 0-1 square), not a cut pattern: using those
// lengths as rest would shrink the plush to a fraction of itself and stretch the cloth fighting back.
const FLAT_LAYOUT_MIN = 0.85
const FLAT_LAYOUT_MAX = 1.15
// Per-edge sanity band. A degenerate 3D edge can have a perfectly normal flat length (the sample has
// edges whose flat/model ratio is 44 and 1000), and a rest length a thousand times the current length
// launches both endpoints on the first iteration.
const FLAT_EDGE_MIN = 0.5
const FLAT_EDGE_MAX = 2

export function buildSimMesh(model: ProjectModel): SimMesh {
  const warnings: string[] = []
  const vertexCount = model.vertices.length
  const faceCount = model.faces.length
  const positions = new Float32Array(vertexCount * 3)
  model.vertices.forEach((vertex, id) => {
    positions[id * 3] = vertex[0]
    positions[id * 3 + 1] = vertex[1]
    positions[id * 3 + 2] = vertex[2]
  })

  const indices = new Uint32Array(faceCount * 3)
  model.faces.forEach((face, faceId) => {
    indices[faceId * 3] = face.vertices[0]
    indices[faceId * 3 + 1] = face.vertices[1]
    indices[faceId * 3 + 2] = face.vertices[2]
  })

  // Unique edges. An edge is a seam when the UV mask says so, or when only one face uses it
  // (a model split into panels has no shared vertex ids across the stitch).
  const edgeIds = new Map<string, number>()
  const edgeA: number[] = [], edgeB: number[] = [], edgeSeam: number[] = [], edgeUses: number[] = []
  model.faces.forEach((face) => {
    for (let corner = 0; corner < 3; corner++) {
      const a = face.vertices[corner], b = face.vertices[(corner + 1) % 3]
      const key = a < b ? `${a}:${b}` : `${b}:${a}`
      const seam = (face.seamMask & (1 << corner)) !== 0 ? 1 : 0
      const existing = edgeIds.get(key)
      if (existing === undefined) {
        edgeIds.set(key, edgeA.length)
        edgeA.push(a); edgeB.push(b); edgeSeam.push(seam); edgeUses.push(1)
      } else {
        edgeUses[existing]++
        if (seam) edgeSeam[existing] = 1
      }
    }
  })
  const edgeCount = edgeA.length
  const edges = new Uint32Array(edgeCount * 2)
  const boundary = new Uint8Array(edgeCount)
  for (let e = 0; e < edgeCount; e++) {
    edges[e * 2] = edgeA[e]
    edges[e * 2 + 1] = edgeB[e]
    boundary[e] = edgeSeam[e] || edgeUses[e] === 1 ? 1 : 0
  }

  const rest = flatRestLengths(model, positions, indices, edges)
  if (rest.ratioWarning) warnings.push(rest.ratioWarning)

  const stitches = findStitches(positions, edgeIds)
  let volume0 = meshVolume(positions, indices)
  // Models are not guaranteed to be wound outward. A negative volume would make the stuffing
  // constraint push inward forever, so flip the render/solver winding once, here.
  if (volume0 < 0) {
    for (let face = 0; face < faceCount; face++) {
      const second = indices[face * 3 + 1]
      indices[face * 3 + 1] = indices[face * 3 + 2]
      indices[face * 3 + 2] = second
    }
    volume0 = -volume0
    warnings.push('Triangles were wound inward and have been flipped for the solver.')
  }
  if (!Number.isFinite(volume0) || volume0 <= 1e-9) warnings.push('The model encloses no volume, so stuffing is disabled.')

  let floorY = Infinity
  for (let vertex = 0; vertex < vertexCount; vertex++) floorY = Math.min(floorY, positions[vertex * 3 + 1])
  if (!Number.isFinite(floorY)) floorY = 0

  const seamEdgeCount = boundary.reduce((sum, flag) => sum + flag, 0)
  const openEdgeCount = edgeUses.reduce((sum, uses) => sum + (uses === 1 ? 1 : 0), 0)
  if (!seamEdgeCount) warnings.push('No seam edges were found — seam pull has nothing to act on.')
  // A handful of open edges is normal modelling noise; a real hole is a different animal.
  if (openEdgeCount > edgeCount * 0.005) warnings.push(`${openEdgeCount} edges border an open hole; inflation will pull those rims apart.`)

  return { vertexCount, positions, indices, edges, rest: rest.lengths, patternScale: rest.patternScale, boundary, stitches, volume0: Math.abs(volume0), floorY, warnings }
}

/** Rest lengths from the flat pattern layout, falling back to the model when the UVs are not a plausible flat sheet. */
function flatRestLengths(model: ProjectModel, positions: Float32Array, indices: Uint32Array, edges: Uint32Array): { lengths: Float32Array; patternScale: number; ratioWarning?: string } {
  const edgeCount = edges.length / 2
  const modelLengths = new Float32Array(edgeCount)
  for (let e = 0; e < edgeCount; e++) modelLengths[e] = edgeLength(positions, edges, e)

  // unfoldTargets returns face-major corner positions; a vertex belongs to one panel, so any corner works.
  const flat = new Float32Array(positions.length).fill(Number.NaN)
  const targets = unfoldTargets(model)
  for (let face = 0; face < indices.length / 3; face++) {
    for (let corner = 0; corner < 3; corner++) {
      const vertex = indices[face * 3 + corner]
      if (!Number.isNaN(flat[vertex * 3])) continue
      flat[vertex * 3] = targets[face * 9 + corner * 3]
      flat[vertex * 3 + 1] = targets[face * 9 + corner * 3 + 1]
      flat[vertex * 3 + 2] = targets[face * 9 + corner * 3 + 2]
    }
  }

  const ratios: number[] = []
  const lengths = new Float32Array(edgeCount)
  for (let e = 0; e < edgeCount; e++) {
    const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3
    const modelLength = modelLengths[e]
    if (modelLength <= 1e-9) { lengths[e] = 0; continue }
    const flatLength = Math.hypot(flat[a] - flat[b], flat[a + 1] - flat[b + 1], flat[a + 2] - flat[b + 2])
    const ratio = flatLength / modelLength
    if (!Number.isFinite(ratio) || ratio < FLAT_EDGE_MIN || ratio > FLAT_EDGE_MAX) {
      lengths[e] = modelLength
      continue
    }
    lengths[e] = flatLength
    ratios.push(ratio)
  }
  ratios.sort((x, y) => x - y)
  const median = ratios.length ? ratios[Math.floor(ratios.length / 2)] : 1
  if (!ratios.length || median < FLAT_LAYOUT_MIN || median > FLAT_LAYOUT_MAX) {
    return {
      lengths: modelLengths,
      patternScale: 1,
      ratioWarning: `The UV layout is not a usable flat pattern (edge ratio ${median.toFixed(2)}); rest lengths use the 3D model instead.`,
    }
  }
  return { lengths, patternScale: median, ratioWarning: undefined }
}

function edgeLength(positions: Float32Array, edges: Uint32Array, edge: number): number {
  const a = edges[edge * 2] * 3, b = edges[edge * 2 + 1] * 3
  return Math.hypot(positions[a] - positions[b], positions[a + 1] - positions[b + 1], positions[a + 2] - positions[b + 2])
}

/** Vertex pairs that occupy the same point but belong to different panels. Greedy one-to-one match. */
function findStitches(positions: Float32Array, edgeIds: Map<string, number>): Uint32Array {
  const vertexCount = positions.length / 3
  let diagonal = 0
  for (let vertex = 0; vertex < vertexCount; vertex++) {
    diagonal = Math.max(diagonal, Math.hypot(positions[vertex * 3], positions[vertex * 3 + 1], positions[vertex * 3 + 2]))
  }
  const epsilon = Math.max(diagonal * 2e-6, 1e-7)
  if (!Number.isFinite(epsilon)) return new Uint32Array(0)

  const buckets = new Map<string, number[]>()
  for (let vertex = 0; vertex < vertexCount; vertex++) {
    const key = cellKey(positions, vertex, epsilon)
    const bucket = buckets.get(key)
    if (bucket) bucket.push(vertex)
    else buckets.set(key, [vertex])
  }

  const partner = new Int32Array(vertexCount).fill(-1)
  const pairs: number[] = []
  for (let vertex = 0; vertex < vertexCount; vertex++) {
    if (partner[vertex] !== -1) continue
    const cx = Math.floor(positions[vertex * 3] / epsilon)
    const cy = Math.floor(positions[vertex * 3 + 1] / epsilon)
    const cz = Math.floor(positions[vertex * 3 + 2] / epsilon)
    let best = -1, bestDistance = epsilon
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      for (const candidate of buckets.get(`${cx + dx}:${cy + dy}:${cz + dz}`) ?? []) {
        if (candidate === vertex || partner[candidate] !== -1) continue
        const key = vertex < candidate ? `${vertex}:${candidate}` : `${candidate}:${vertex}`
        if (edgeIds.has(key)) continue
        const distance = Math.hypot(
          positions[vertex * 3] - positions[candidate * 3],
          positions[vertex * 3 + 1] - positions[candidate * 3 + 1],
          positions[vertex * 3 + 2] - positions[candidate * 3 + 2],
        )
        if (distance < bestDistance) { best = candidate; bestDistance = distance }
      }
    }
    if (best !== -1) { partner[vertex] = best; partner[best] = vertex; pairs.push(vertex, best) }
  }
  return new Uint32Array(pairs)
}

function cellKey(positions: Float32Array, vertex: number, size: number): string {
  return `${Math.floor(positions[vertex * 3] / size)}:${Math.floor(positions[vertex * 3 + 1] / size)}:${Math.floor(positions[vertex * 3 + 2] / size)}`
}

/** Enclosed volume by the divergence identity: sum over faces of dot(a, cross(b-a, c-a)) / 6. */
export function meshVolume(positions: Float32Array, indices: Uint32Array): number {
  let volume = 0
  for (let face = 0; face < indices.length / 3; face++) {
    const a = indices[face * 3] * 3, b = indices[face * 3 + 1] * 3, c = indices[face * 3 + 2] * 3
    const bx = positions[b] - positions[a], by = positions[b + 1] - positions[a + 1], bz = positions[b + 2] - positions[a + 2]
    const cx = positions[c] - positions[a], cy = positions[c + 1] - positions[a + 1], cz = positions[c + 2] - positions[a + 2]
    volume += (positions[a] * (by * cz - bz * cy) + positions[a + 1] * (bz * cx - bx * cz) + positions[a + 2] * (bx * cy - by * cx)) / 6
  }
  return volume
}
