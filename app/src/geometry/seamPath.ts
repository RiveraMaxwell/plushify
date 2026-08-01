import { meshEdgeKey, type ProjectModel, type Vec3 } from '../types/project'

type Neighbor = { vertexId: number; edge: string; length: number }
const graphCache = new WeakMap<ProjectModel, Map<number, Neighbor[]>>()

export function nearestFaceVertex(model: ProjectModel, face: ProjectModel['faces'][number], point: Vec3): number {
  return face.vertices.reduce((nearest, vertexId) =>
    distance(model.vertices[vertexId], point) < distance(model.vertices[nearest], point) ? vertexId : nearest, face.vertices[0])
}

export function shortestMeshEdgePath(model: ProjectModel, start: number, end: number): string[] | undefined {
  if (start === end) return []
  if (!model.vertices[start] || !model.vertices[end]) return
  let graph = graphCache.get(model)
  if (!graph) {
    graph = buildGraph(model)
    graphCache.set(model, graph)
  }
  const distances = new Map<number, number>([[start, 0]])
  const previous = new Map<number, { vertexId: number; edge: string }>()
  const pending: Array<{ vertexId: number; distance: number }> = [{ vertexId: start, distance: 0 }]

  while (pending.length) {
    const currentStep = popNearest(pending)
    const current = currentStep.vertexId, currentDistance = currentStep.distance
    if (currentDistance !== distances.get(current)) continue
    if (current === end) break
    for (const neighbor of graph.get(current) ?? []) {
      const candidate = currentDistance + neighbor.length
      if (candidate >= (distances.get(neighbor.vertexId) ?? Number.POSITIVE_INFINITY)) continue
      distances.set(neighbor.vertexId, candidate)
      previous.set(neighbor.vertexId, { vertexId: current, edge: neighbor.edge })
      pushPending(pending, { vertexId: neighbor.vertexId, distance: candidate })
    }
  }

  if (!previous.has(end)) return
  const result: string[] = []
  for (let vertexId = end; vertexId !== start;) {
    const step = previous.get(vertexId)
    if (!step) return
    result.push(step.edge)
    vertexId = step.vertexId
  }
  return result.reverse()
}

function pushPending(heap: Array<{ vertexId: number; distance: number }>, step: { vertexId: number; distance: number }) {
  heap.push(step)
  for (let index = heap.length - 1; index > 0;) {
    const parent = Math.floor((index - 1) / 2)
    if (heap[parent].distance <= step.distance) break
    heap[index] = heap[parent]
    index = parent
    heap[index] = step
  }
}

function popNearest(heap: Array<{ vertexId: number; distance: number }>) {
  const nearest = heap[0], tail = heap.pop()!
  if (!heap.length) return nearest
  heap[0] = tail
  for (let index = 0;;) {
    const left = index * 2 + 1, right = left + 1
    if (left >= heap.length) break
    const child = right < heap.length && heap[right].distance < heap[left].distance ? right : left
    if (heap[index].distance <= heap[child].distance) break
    ;[heap[index], heap[child]] = [heap[child], heap[index]]
    index = child
  }
  return nearest
}

function buildGraph(model: ProjectModel): Map<number, Neighbor[]> {
  const graph = new Map<number, Neighbor[]>(), seen = new Set<string>()
  model.faces.forEach((face) => face.vertices.forEach((a, edge) => {
    const b = face.vertices[(edge + 1) % 3], key = meshEdgeKey(a, b)
    if (seen.has(key)) return
    seen.add(key)
    const length = distance(model.vertices[a], model.vertices[b])
    graph.set(a, [...(graph.get(a) ?? []), { vertexId: b, edge: key, length }])
    graph.set(b, [...(graph.get(b) ?? []), { vertexId: a, edge: key, length }])
  }))
  return graph
}

function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}