import { meshEdgeKey, type MeshFace, type ProjectModel, type Vec2, type Vec3 } from '../types/project'

/** A picked point on the mesh surface: exact model-space position plus the raycast face. */
export interface SurfacePoint { position: Vec3; faceId: number }

export interface KnifeStrokeResult { model: ProjectModel; newEdges: string[] }

type ResolvedEndpoint = { kind: 'vertex' | 'edge' | 'interior'; point: Vec3; nodeId: number; originKey?: string }

/**
 * Cuts a straight segment between two surface points into real mesh geometry:
 * crossed edges are split (all adjacent faces heal together, so the mesh stays
 * conforming with no T-junctions) and every traversed face is re-triangulated
 * around the new cut edge. Returns the spliced model plus created edge keys
 * ready for the cut graph. ponytail: strokes grazing exactly through a vertex
 * rely on epsilon tie-breaking and are rejected rather than producing slivers;
 * upgrade path is a symbolic vertex-hit branch in the walk.
 */
export function applyKnifeStroke(model: ProjectModel, start: SurfacePoint, end: SurfacePoint): KnifeStrokeResult {
  if (!model.faces[start.faceId] || !model.faces[end.faceId]) throw new Error('The cut points are not on the mesh surface.')
  const eps = boundingDiagonal(model.vertices) * 1e-6
  if (distance(start.position, end.position) < eps) throw new Error('The two cut points are too close together.')

  // Working copies; nothing below mutates the input model so a failed stroke discards cleanly.
  const vertices = model.vertices.map((vertex) => [...vertex] as Vec3)
  const uvs = model.uvs.map((uv) => [...uv] as Vec2)
  const facesOut: Array<MeshFace | undefined> = model.faces.map((face) => ({ ...face, vertices: [...face.vertices], uvs: [...face.uvs] }))
  const replaced = new Set<number>()
  const edgeSplits = new Map<string, { nodeId: number; point: Vec3 }>()
  const uvSplits = new Map<string, number>()
  const newEdges = new Set<string>()
  const adjacency = new Map<string, number[]>()
  model.faces.forEach((face, faceId) => face.vertices.forEach((vertexId, slot) => {
    const key = meshEdgeKey(vertexId, face.vertices[(slot + 1) % 3])
    adjacency.set(key, [...(adjacency.get(key) ?? []), faceId])
  }))

  function ensureEdgeSplit(key: string, point: Vec3, candidates: number[], tolerance = eps): { nodeId: number; created: boolean } {
    // Crossing exactly on an existing vertex must reuse it — a fresh coincident
    // vertex would crack the topology and corrupt piece grouping later.
    for (const vertexId of candidates) if (distance(vertices[vertexId], point) < tolerance) return { nodeId: vertexId, created: false }
    const existing = edgeSplits.get(key)
    if (existing) return { nodeId: existing.nodeId, created: false }
    const nodeId = vertices.push([...point] as Vec3) - 1
    edgeSplits.set(key, { nodeId, point: [...point] as Vec3 })
    return { nodeId, created: true }
  }

  /** Face around `vertexId` that the walk direction enters next (vertex pass-throughs cross sectors, not edges). */
  function faceForwardFromVertex(vertexId: number, avoidFaceId: number): number | undefined {
    const probe = add(vertices[vertexId], scale(direction, eps * 50))
    for (let faceId = 0; faceId < model.faces.length; faceId++) {
      if (faceId === avoidFaceId || !model.faces[faceId].vertices.includes(vertexId)) continue
      const weights = barycentric(vertices[model.faces[faceId].vertices[0]], vertices[model.faces[faceId].vertices[1]], vertices[model.faces[faceId].vertices[2]], probe)
      if (weights.every((weight) => weight >= -1e-6)) return faceId
    }
    return undefined
  }

  /** Whether stepping from `point` along the walk direction lands inside `faceId`. */
  function rayEnters(faceId: number, point: Vec3): boolean {
    const probe = add(point, scale(direction, eps * 50))
    const weights = barycentric(vertices[model.faces[faceId].vertices[0]], vertices[model.faces[faceId].vertices[1]], vertices[model.faces[faceId].vertices[2]], probe)
    return weights.every((weight) => weight >= -1e-6)
  }

  /** Both chord endpoints sit on one original edge: select its sub-segments instead of re-triangulating. */
  function runsAlongOriginalEdge(n1: ResolvedEndpoint, n2: ResolvedEndpoint): boolean {
    const key = n1.originKey ?? n2.originKey
    if (!key || n1.kind === 'interior' || n2.kind === 'interior') return false
    const ends = key.split(':').map(Number)
    const belongs = (node: ResolvedEndpoint) => node.originKey === key || ends.includes(node.nodeId)
    if (!belongs(n1) || !belongs(n2)) return false
    const axis = subtract(vertices[ends[1]], vertices[ends[0]])
    const spanSquared = dot(axis, axis) || 1
    // Only the span the stroke actually covered gets selected, not the whole edge.
    const bound = (node: ResolvedEndpoint) => Math.min(1, Math.max(0, dot(subtract(node.point, vertices[ends[0]]), axis) / spanSquared))
    const lo = Math.min(bound(n1), bound(n2)), hi = Math.max(bound(n1), bound(n2))
    const nodes = [ends[0], ...[...edgeSplits.entries()].filter(([splitKey]) => splitKey === key).map(([, split]) => split.nodeId), ends[1]]
      .map((id) => ({ id, t: dot(subtract(vertices[id], vertices[ends[0]]), axis) / spanSquared }))
      .filter((node) => node.t >= lo - 1e-9 && node.t <= hi + 1e-9)
      .sort((a, b) => a.t - b.t)
    for (let index = 1; index < nodes.length; index++) newEdges.add(meshEdgeKey(nodes[index - 1].id, nodes[index].id))
    return true
  }

  const resolve = (picked: SurfacePoint): ResolvedEndpoint => {
    const face = model.faces[picked.faceId]
    const minEdge = Math.min(...face.vertices.map((vertexId, slot) => distance(vertices[vertexId], vertices[face.vertices[(slot + 1) % 3]])))
    for (const vertexId of face.vertices) if (distance(vertices[vertexId], picked.position) < minEdge * .18) return { kind: 'vertex', point: [...vertices[vertexId]] as Vec3, nodeId: vertexId }
    for (let slot = 0; slot < 3; slot++) {
      const projected = closestPointOnSegment(picked.position, vertices[face.vertices[slot]], vertices[face.vertices[(slot + 1) % 3]])
      if (distance(projected, picked.position) < minEdge * .12) {
        const key = meshEdgeKey(face.vertices[slot], face.vertices[(slot + 1) % 3])
        return { kind: 'edge', point: projected, nodeId: ensureEdgeSplit(key, projected, [face.vertices[slot], face.vertices[(slot + 1) % 3]]).nodeId, originKey: key }
      }
    }
    const weights = barycentric(vertices[face.vertices[0]], vertices[face.vertices[1]], vertices[face.vertices[2]], picked.position)
    if (!weights.every((weight) => weight >= -1e-6)) throw new Error('The cut point is not on the clicked surface. Try again.')
    return { kind: 'interior', point: [...picked.position] as Vec3, nodeId: vertices.push([...picked.position] as Vec3) - 1 }
  }

  /** Re-triangulates one original face around the stroke chord between two endpoint nodes. */
  const subdivideFace = (faceId: number, n1: ResolvedEndpoint, n2: ResolvedEndpoint) => {
    if (n1.nodeId === n2.nodeId || runsAlongOriginalEdge(n1, n2)) return
    const face = model.faces[faceId]
    if (replaced.has(faceId)) throw new Error('Internal knife error: face processed twice.')
    facesOut[faceId] = undefined
    // Split vertices are shared for geometry but get per-face UV entries so authored UV seams survive.
    const uvForNode = new Map<number, number>()
    const uvFor = (nodeId: number): number => {
      const cached = uvForNode.get(nodeId)
      if (cached !== undefined) return cached
      let created: number
      const cornerSlot = face.vertices.indexOf(nodeId)
      if (cornerSlot >= 0) {
        created = face.uvs[cornerSlot]
      } else {
        const splitEntry = [...edgeSplits.entries()].find(([, split]) => split.nodeId === nodeId)
        if (!splitEntry) {
          // Interior stroke endpoint: barycentric mix of this face's corner UVs.
          const weights = barycentric(vertices[face.vertices[0]], vertices[face.vertices[1]], vertices[face.vertices[2]], vertices[nodeId])
          created = uvs.push([0, 1].map((axis) => weights.reduce((sum, weight, corner) => sum + weight * uvs[face.uvs[corner]][axis], 0)) as Vec2) - 1
        } else {
          const slot = face.vertices.findIndex((vertexId, index) => meshEdgeKey(vertexId, face.vertices[(index + 1) % 3]) === splitEntry[0])
          const next = (slot + 1) % 3
          // Cached per edge + unordered uv-pair so any UV-continuous neighbour reuses the same UV entry.
          const uvPair = [face.uvs[slot], face.uvs[next]].sort((a, b) => a - b).join(':')
          const cacheKey = `${splitEntry[0]}:${uvPair}`
          const cachedSplit = uvSplits.get(cacheKey)
          if (cachedSplit !== undefined) created = cachedSplit
          else {
            const a = vertices[face.vertices[slot]], b = vertices[face.vertices[next]], p = vertices[nodeId]
            const span = distance(a, b)
            const t = span > 0 ? Math.min(1, Math.max(0, dot(subtract(p, a), subtract(b, a)) / (span * span))) : 0
            created = uvs.push([uvs[face.uvs[slot]][0] + (uvs[face.uvs[next]][0] - uvs[face.uvs[slot]][0]) * t, uvs[face.uvs[slot]][1] + (uvs[face.uvs[next]][1] - uvs[face.uvs[slot]][1]) * t]) - 1
            uvSplits.set(cacheKey, created)
          }
        }
      }
      uvForNode.set(nodeId, created)
      return created
    }
    // Boundary ring in winding order: corners plus split points after their edge's start corner.
    const ring: Array<{ id: number }> = []
    face.vertices.forEach((vertexId, slot) => {
      ring.push({ id: vertexId })
      const key = meshEdgeKey(vertexId, face.vertices[(slot + 1) % 3])
      if (edgeSplits.has(key)) ring.push({ id: edgeSplits.get(key)!.nodeId })
    })
    // seamMask reset is safe: rebuilds recompute masks from cut-graph keys and pre-apply rendering uses edge keys directly.
    const emit = (triangle: number[]) => {
      const emitted: MeshFace = { vertices: [triangle[0], triangle[1], triangle[2]], uvs: triangle.map((id) => uvFor(id)) as [number, number, number], pieceId: face.pieceId, seamMask: 0 }
      if (!replaced.has(faceId)) { facesOut[faceId] = emitted; replaced.add(faceId) } else facesOut.push(emitted)
    }
    const fanCycle = (cycle: number[]) => { for (let index = 1; index + 1 < cycle.length; index++) emit([cycle[0], cycle[index], cycle[index + 1]]) }
    const fanCenter = (center: number, ring: number[]) => { ring.forEach((id, index) => emit([center, id, ring[(index + 1) % ring.length]])) }
    const ids = ring.map((node) => node.id)
    const ia = ids.indexOf(n1.nodeId), ib = ids.indexOf(n2.nodeId)
    if (ia >= 0 && ib >= 0) {
      newEdges.add(meshEdgeKey(n1.nodeId, n2.nodeId))
      fanCycle(ids.slice(Math.min(ia, ib), Math.max(ia, ib) + 1))
      fanCycle([...ids.slice(Math.max(ia, ib)), ...ids.slice(0, Math.min(ia, ib) + 1)])
    } else if (ia < 0 && ib < 0) {
      throw new Error('Both cut points are inside the same face. Move one point closer to an edge or a corner.')
    } else {
      const interior = ia < 0 ? n1 : n2
      newEdges.add(meshEdgeKey(interior.nodeId, ia < 0 ? n2.nodeId : n1.nodeId))
      fanCenter(interior.nodeId, ids)
    }
  }

  /**
   * First boundary crossing of the forward ray through a face, via an exact
   * per-edge line clip in the face's own 2D frame. The exit point lands exactly
   * on the shared edge (the intersection line of the two face planes), so the
   * cut stays planar across curved regions without barycentric-noise slop.
   */
  const walkExit = (face: MeshFace, point: Vec3, direction: Vec3): { edgeKey: string; point: Vec3 } | { rideEdgeKey: string } => {
    const a = vertices[face.vertices[0]], b = vertices[face.vertices[1]], c = vertices[face.vertices[2]]
    const ab = subtract(b, a), ac = subtract(c, a)
    const normal = normalized([ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]])
    // 2D frame: drop the dominant normal axis so the clip is not perspective-degenerate.
    const drop = [Math.abs(normal[0]), Math.abs(normal[1]), Math.abs(normal[2])].indexOf(Math.max(Math.abs(normal[0]), Math.abs(normal[1]), Math.abs(normal[2])))
    const axes = [0, 1, 2].filter((axis) => axis !== drop)
    const to2 = (v: Vec3): [number, number] => [v[axes[0]], v[axes[1]]]
    const p2 = to2(point)
    let d2 = to2(direction)
    const d2Len = Math.hypot(d2[0], d2[1])
    if (d2Len < 1e-12) {
      // Chord nearly perpendicular to this face: it punches straight through,
      // so the exit is whichever edge the (near-zero) in-face drift exits first.
      d2 = [d2[0] || 1e-12, d2[1] || 1e-12]
    }
    const corners = [to2(a), to2(b), to2(c)]
    let bestT = Number.POSITIVE_INFINITY, bestSlot = -1, bestU = 0
    let rideSlot = -1
    for (let slot = 0; slot < 3; slot++) {
      const q = corners[slot], r = corners[(slot + 1) % 3]
      const ev = [r[0] - q[0], r[1] - q[1]]
      const denom = d2[0] * ev[1] - d2[1] * ev[0]
      const qp = [q[0] - p2[0], q[1] - p2[1]]
      const evLen2 = ev[0] * ev[0] + ev[1] * ev[1]
      if (Math.abs(denom) < 1e-14) {
        // Parallel: only a "ride" along this edge matters.
        const crossP = d2[0] * qp[1] - d2[1] * qp[0]
        if (Math.abs(crossP) < 1e-9) {
          const along = evLen2 > 0 ? (qp[0] * ev[0] + qp[1] * ev[1]) / evLen2 : .5
          if (along >= -1e-6 && along <= 1 + 1e-6) rideSlot = slot
        }
        continue
      }
      const t = (qp[0] * ev[1] - qp[1] * ev[0]) / denom
      const u = (qp[0] * d2[1] - qp[1] * d2[0]) / denom
      if (t > 1e-9 && u >= -1e-6 && u <= 1 + 1e-6 && t < bestT) { bestT = t; bestSlot = slot; bestU = u }
    }
    if (bestSlot >= 0) {
      // Crossings must lie exactly ON the shared edge, not on the 3D chord, so the
      // cut vertices stay in both adjacent face planes (no surface deformation).
      const edgeA = vertices[face.vertices[bestSlot]], edgeB = vertices[face.vertices[(bestSlot + 1) % 3]]
      const crossed: Vec3 = [edgeA[0] + (edgeB[0] - edgeA[0]) * bestU, edgeA[1] + (edgeB[1] - edgeA[1]) * bestU, edgeA[2] + (edgeB[2] - edgeA[2]) * bestU]
      return { point: crossed, edgeKey: meshEdgeKey(face.vertices[bestSlot], face.vertices[(bestSlot + 1) % 3]) }
    }
    if (rideSlot >= 0) return { rideEdgeKey: meshEdgeKey(face.vertices[rideSlot], face.vertices[(rideSlot + 1) % 3]) }
    throw new Error('The knife line grazes the surface without crossing it. Adjust the points slightly.')
  }

  const finish = (): KnifeStrokeResult => ({ model: { vertices, uvs, faces: facesOut.filter((face): face is MeshFace => face !== undefined), originalSize: model.originalSize }, newEdges: [...newEdges].sort() })

  const begin = resolve(start)
  const finishPoint = resolve(end)
  if (begin.nodeId === finishPoint.nodeId && begin.kind !== 'interior') throw new Error('The two cut points landed on the same spot. Pick two different points.')
  // Declared before any helper that reads it runs (the hop block below calls
  // rayEnters/faceForwardFromVertex); declaring it later is a TDZ error.
  const direction = normalized(subtract(end.position, begin.point))

  /** Both endpoints lie on one original mesh edge: the stroke runs along an existing seam. */
  function sameOriginalEdge(a: ResolvedEndpoint, b: ResolvedEndpoint): boolean {
    if (a.kind === 'interior' || b.kind === 'interior') return false
    const key = a.originKey ?? b.originKey
    if (!key) return false
    const ends = key.split(':').map(Number)
    const belongs = (node: ResolvedEndpoint) => node.originKey === key || ends.includes(node.nodeId)
    return belongs(a) && belongs(b)
  }

  if (start.faceId === end.faceId) {
    subdivideFace(start.faceId, begin, finishPoint)
    return finish()
  }
  if (sameOriginalEdge(begin, finishPoint)) {
    // The cut rides an existing mesh edge: select its sub-edge and leave faces intact.
    subdivideFace(start.faceId, begin, finishPoint)
    return finish()
  }

  // The beginning may sit on a shared edge between two faces; hop into the one the ray enters.
  let current = start.faceId
  if (begin.kind !== 'interior') {
    const hopNeighbor = begin.originKey
      ? adjacency.get(begin.originKey)?.find((faceId) => faceId !== current && rayEnters(faceId, begin.point))
      : faceForwardFromVertex(begin.nodeId, current)
    // Even when the target face itself is entered directly, hop so the walk
    // subdivides it from the entry point instead of walking an empty face.
    if (hopNeighbor !== undefined) current = hopNeighbor
  }

  let cursor = begin.point
  let entry = begin
  const visited = new Set<number>([current])
  for (let steps = 0; steps <= model.faces.length; steps++) {
    if (current === end.faceId) {
      if (entry.nodeId !== finishPoint.nodeId) subdivideFace(current, entry, finishPoint)
      return finish()
    }
    const exit = walkExit(model.faces[current], cursor, direction)
    if ('rideEdgeKey' in exit) {
      // The stroke travels along this edge: hop faces without cutting here.
      const rideNeighbor = adjacency.get(exit.rideEdgeKey)?.find((faceId) => faceId !== current)
      if (rideNeighbor === undefined) throw new Error('The knife line left the mesh before reaching the second point. Try again.')
      if (visited.has(rideNeighbor)) throw new Error('The knife line crossed itself. Try a different pair of points.')
      visited.add(rideNeighbor)
      current = rideNeighbor
      continue
    }
    const [ea, eb] = exit.edgeKey.split(':').map(Number)
    const edgeLen = distance(vertices[ea], vertices[eb])
    // Crossings within ~12% of a corner snap to it (matches endpoint picking) so the
    // cut cannot kink into a sliver right next to an existing vertex.
    const split = ensureEdgeSplit(exit.edgeKey, exit.point, model.faces[current].vertices, Math.max(eps, edgeLen * .12))
    subdivideFace(current, entry, { kind: 'edge', point: exit.point, nodeId: split.nodeId })
    if (distance(exit.point, end.position) < eps) return finish()
    let neighbor = adjacency.get(exit.edgeKey)?.find((faceId) => faceId !== current)
    // A snapped exit sits on a shared vertex: the edge's far side may be behind
    // the ray, so fall back to the incident face the direction actually enters.
    if (neighbor === undefined || !split.created && !rayEnters(neighbor, exit.point)) neighbor = faceForwardFromVertex(split.nodeId, current)
    if (neighbor === undefined || visited.has(neighbor)) throw new Error(neighbor === undefined ? 'The knife line left the mesh before reaching the second point. Try again.' : 'The knife line crossed itself. Try a different pair of points.')
    visited.add(neighbor)
    current = neighbor
    cursor = exit.point
    entry = { kind: 'edge', point: exit.point, nodeId: split.nodeId, originKey: exit.edgeKey }
  }
  throw new Error('The knife line could not reach the second point. Click closer to it.')
}

/** Finds the face closest to an arbitrary model-space point (places mirrored knife endpoints). */
export function nearestFaceToPoint(model: ProjectModel, point: Vec3): number {
  let bestFaceId = 0
  let bestDistance = Number.POSITIVE_INFINITY
  model.faces.forEach((face, faceId) => {
    const closest = closestPointOnTriangle(point, model.vertices[face.vertices[0]], model.vertices[face.vertices[1]], model.vertices[face.vertices[2]])
    const measured = distance(closest, point)
    if (measured < bestDistance) { bestDistance = measured; bestFaceId = faceId }
  })
  return bestFaceId
}

/** Reflects a surface point across a coordinate-plane mirror axis. */
export function reflectSurfacePoint(model: ProjectModel, point: SurfacePoint, axis: 0 | 1 | 2): SurfacePoint {
  const position = [...point.position] as Vec3
  position[axis] = -position[axis]
  return { position, faceId: nearestFaceToPoint(model, position) }
}

function barycentric(a: Vec3, b: Vec3, c: Vec3, p: Vec3): Vec3 {
  const v0 = subtract(b, a), v1 = subtract(c, a), v2 = subtract(p, a)
  const d00 = dot(v0, v0), d01 = dot(v0, v1), d11 = dot(v1, v1), d20 = dot(v2, v0), d21 = dot(v2, v1)
  const denominator = d00 * d11 - d01 * d01
  if (Math.abs(denominator) < 1e-18) return [1, 0, 0]
  const v = (d11 * d20 - d01 * d21) / denominator
  const w = (d00 * d21 - d01 * d20) / denominator
  return [1 - v - w, v, w]
}

/** Closest point on a triangle to `p` (Ericson, Real-Time Collision Detection). */
function closestPointOnTriangle(p: Vec3, a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const ab = subtract(b, a), ac = subtract(c, a), ap = subtract(p, a)
  const d1 = dot(ab, ap), d2 = dot(ac, ap)
  if (d1 <= 0 && d2 <= 0) return a
  const bp = subtract(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp)
  if (d3 >= 0 && d4 <= d3) return b
  const vc = d1 * d4 - d3 * d2
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(a, scale(ab, d1 / (d1 - d3)))
  const cp = subtract(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp)
  if (d6 >= 0 && d5 <= d6) return c
  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(a, scale(ac, d2 / (d2 - d6)))
  const va = d3 * d6 - d5 * d4
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const bc = subtract(c, b)
    return add(b, scale(bc, Math.min(1, Math.max(0, dot(bc, subtract(p, b)) / dot(bc, bc)))))
  }
  const denominator = 1 / (va + vb + vc)
  return add(a, add(scale(ab, vb * denominator), scale(ac, vc * denominator)))
}

function closestPointOnSegment(p: Vec3, a: Vec3, b: Vec3): Vec3 {
  const ab = subtract(b, a)
  const spanSquared = dot(ab, ab)
  const t = spanSquared > 0 ? Math.min(1, Math.max(0, dot(subtract(p, a), ab) / spanSquared)) : 0
  return add(a, scale(ab, t))
}

function boundingDiagonal(vertices: Vec3[]): number {
  if (!vertices.length) return 1
  const min: Vec3 = [...vertices[0]], max: Vec3 = [...vertices[0]]
  vertices.forEach((vertex) => vertex.forEach((value, axis) => { min[axis] = Math.min(min[axis], value); max[axis] = Math.max(max[axis], value) }))
  return Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) || 1
}

function subtract(a: Vec3, b: Vec3): Vec3 { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
function add(a: Vec3, b: Vec3): Vec3 { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]] }
function scale(a: Vec3, factor: number): Vec3 { return [a[0] * factor, a[1] * factor, a[2] * factor] }
function dot(a: Vec3, b: Vec3): number { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
function normalized(a: Vec3): Vec3 { const length = Math.hypot(a[0], a[1], a[2]); return length > 0 ? scale(a, 1 / length) : a }
function distance(a: Vec3, b: Vec3): number { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) }
