// Standalone probe: meshoptimizer against the shipped sample, using the app's own rules
// (obj.ts UV-island grouping + findSeamMasks, types/project.ts meshEdgeKey, seams.ts boundary-as-seam).
// Validated by reproducing the app parser's numbers: 42 islands, 8 boundary edges, 1588 cut-graph edges.
import { readFileSync } from 'node:fs'
import { MeshoptEncoder, MeshoptSimplifier } from '../app/node_modules/meshoptimizer/index.js'

const text = readFileSync('app/public/samples/sample-plush.obj', 'utf8')
const vertices = []
const uvs = []
const faces = []
for (const raw of text.split(/\r?\n/)) {
  const fields = raw.replace(/#.*$/, '').trim().split(/\s+/)
  if (fields[0] === 'v') vertices.push(fields.slice(1, 4).map(Number))
  else if (fields[0] === 'vt') uvs.push(fields.slice(1, 3).map(Number))
  else if (fields[0] === 'f') {
    const corners = fields.slice(1).map((corner) => corner.split('/').map((value) => Number(value) - 1))
    const triangles = corners.length === 3
      ? [[corners[0], corners[1], corners[2]]]
      : [[corners[0], corners[1], corners[2]], [corners[0], corners[2], corners[3]]]
    for (const triangle of triangles) faces.push({ vertices: triangle.map((c) => c[0]), uvs: triangle.map((c) => c[1]) })
  }
}

const key = (a, b) => (a < b ? `${a}:${b}` : `${b}:${a}`)

function edgeUses(modelFaces) {
  const uses = new Map()
  modelFaces.forEach((face, faceId) => face.vertices.forEach((a, edge) => {
    const k = key(a, face.vertices[(edge + 1) % 3])
    uses.set(k, [...(uses.get(k) ?? []), faceId])
  }))
  return uses
}

const boundary = (modelFaces) => new Set([...edgeUses(modelFaces)].filter(([, ids]) => ids.length === 1).map(([k]) => k))

function components(modelFaces, seams) {
  const uses = edgeUses(modelFaces)
  const neighbors = modelFaces.map(() => [])
  uses.forEach((ids, k) => {
    if (seams.has(k) || ids.length !== 2) return
    neighbors[ids[0]].push(ids[1]); neighbors[ids[1]].push(ids[0])
  })
  const seen = new Set()
  let count = 0
  for (let start = 0; start < modelFaces.length; start++) {
    if (seen.has(start)) continue
    count++
    const queue = [start]; seen.add(start)
    while (queue.length) {
      const faceId = queue.pop()
      neighbors[faceId].forEach((n) => { if (!seen.has(n)) { seen.add(n); queue.push(n) } })
    }
  }
  return count
}

function uvIslands(modelFaces) {
  const owners = new Map()
  modelFaces.forEach((face, faceId) => face.uvs.forEach((uvId) => owners.set(uvId, [...(owners.get(uvId) ?? []), faceId])))
  const ids = Array(modelFaces.length).fill(-1)
  let island = 0
  for (let start = 0; start < modelFaces.length; start++) {
    if (ids[start] !== -1) continue
    const queue = [start]; ids[start] = island
    while (queue.length) {
      const faceId = queue.pop()
      for (const uvId of modelFaces[faceId].uvs) (owners.get(uvId) ?? []).forEach((n) => { if (ids[n] === -1) { ids[n] = island; queue.push(n) } })
    }
    island++
  }
  return island
}

function cutGraphEdges(modelFaces) {
  const counts = new Map()
  modelFaces.forEach((face) => face.uvs.forEach((uvId, edge) => {
    const k = key(uvId, face.uvs[(edge + 1) % 3])
    counts.set(k, (counts.get(k) ?? 0) + 1)
  }))
  const edges = new Set()
  modelFaces.forEach((face) => face.uvs.forEach((uvId, edge) => {
    if (counts.get(key(uvId, face.uvs[(edge + 1) % 3])) === 1) edges.add(key(face.vertices[edge], face.vertices[(edge + 1) % 3]))
  }))
  return edges
}

const out = {}
out['parse.vertices'] = vertices.length
out['parse.uvs'] = uvs.length
out['parse.faces'] = faces.length
out['parse.uvIslands'] = uvIslands(faces)
out['parse.edges'] = edgeUses(faces).size

const positionArray = new Float32Array(vertices.flat())
const uvArray = new Float32Array(uvs.flat())
const indices = new Uint32Array(faces.flatMap((face) => face.vertices))

await MeshoptEncoder.ready
await MeshoptSimplifier.ready
out['meshopt.encoderSupported'] = MeshoptEncoder.supported
out['meshopt.simplifierSupported'] = MeshoptSimplifier.supported

// 1) reorderMesh over the triangle soup the renderer actually builds (App.tsx basePositions)
const soup = new Uint32Array(faces.length * 3).map((_, index) => index)
const [reordered] = MeshoptEncoder.reorderMesh(soup, true, false)
out['reorder.indices'] = soup.length
out['reorder.indicesChanged'] = [...reordered].filter((value, index) => value !== soup[index]).length

// 2) position weld: the strongest dedupe meshoptimizer offers
const remap = MeshoptSimplifier.generatePositionRemap(positionArray, 3)
const weldedFaces = faces.map((face) => ({ ...face, vertices: face.vertices.map((id) => remap[id]) }))
out['weld.verticesBefore'] = vertices.length
out['weld.verticesAfter'] = new Set([...remap]).size
out['weld.boundaryEdgesBefore'] = boundary(faces).size
out['weld.boundaryEdgesAfter'] = boundary(weldedFaces).size
out['weld.piecesBefore'] = components(faces, boundary(faces))
out['weld.piecesAfter'] = components(weldedFaces, boundary(weldedFaces))

// 3) simplify to 60% of triangles, LockBorder, then ask what the document loses
const target = Math.floor(indices.length * 0.6 / 3) * 3
const [simplified, reportedError] = MeshoptSimplifier.simplify(indices, positionArray, 3, target, 1e-2, ['LockBorder'])
const simplifiedFaces = Array.from({ length: simplified.length / 3 }, (_, faceId) => ({
  vertices: [simplified[faceId * 3], simplified[faceId * 3 + 1], simplified[faceId * 3 + 2]],
  uvs: faces[Math.min(faceId, faces.length - 1)].uvs,
}))
const survivingEdges = edgeUses(simplifiedFaces)
const cutGraph = cutGraphEdges(faces)
out['simplify.sourceTriangles'] = faces.length
out['simplify.resultTriangles'] = simplifiedFaces.length
out['simplify.reportedError'] = reportedError
out['simplify.cutGraphEdges'] = cutGraph.size
out['simplify.cutGraphEdgesKept'] = [...cutGraph].filter((k) => survivingEdges.has(k)).length
out['simplify.cutGraphEdgesSilentlyDropped'] = [...cutGraph].filter((k) => !survivingEdges.has(k)).length
out['simplify.boundaryEdgesAfter'] = boundary(simplifiedFaces).size
out['simplify.piecesBefore'] = components(faces, boundary(faces))
out['simplify.piecesAfter'] = components(simplifiedFaces, boundary(simplifiedFaces))

// 4) 16-bit quantization error in the document's own physical units
const quantize = (values, bits) => {
  let min = Infinity, max = -Infinity
  for (const value of values) { min = Math.min(min, value); max = Math.max(max, value) }
  const steps = 2 ** bits - 1
  const result = new Float32Array(values.length)
  for (let i = 0; i < values.length; i++) result[i] = min + Math.round(((values[i] - min) / (max - min || 1)) * steps) / steps * (max - min)
  return result
}
const maxError = (a, b) => { let worst = 0; for (let i = 0; i < a.length; i++) worst = Math.max(worst, Math.abs(a[i] - b[i])); return worst }

let modelArea = 0, uvArea = 0
faces.forEach((face) => {
  const [a, b, c] = face.vertices.map((id) => vertices[id])
  modelArea += Math.hypot(
    (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]),
    (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]),
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2
  const [ua, ub, uc] = face.uvs.map((id) => uvs[id])
  uvArea += Math.abs((ub[0] - ua[0]) * (uc[1] - ua[1]) - (uc[0] - ua[0]) * (ub[1] - ua[1])) / 2
})
const size = [0, 1, 2].map((axis) => Math.max(...vertices.map((v) => v[axis])) - Math.min(...vertices.map((v) => v[axis])))
const cmPerUnit = 50 / Math.max(...size)
const uvScale = Math.sqrt(modelArea / uvArea)
out['quantize.cmPerModelUnit'] = +cmPerUnit.toFixed(3)
out['quantize.uvToModelScale'] = +uvScale.toFixed(4)
out['quantize.positionMaxErrorMm'] = +(maxError(positionArray, quantize(positionArray, 16)) * cmPerUnit * 10).toFixed(5)
out['quantize.uvMaxErrorMm'] = +(maxError(uvArray, quantize(uvArray, 16)) * uvScale * cmPerUnit * 10).toFixed(5)
out['context.productionAllowanceMm'] = 6
out['context.nestingGapCm'] = 0.5


// 5) does 16-bit quantization survive the app's own equivalence tolerance?
// obj.ts normalizeVertices, then pieceEquivalence.ts tolerance = bbox diagonal * 1e-6
const min = [0, 1, 2].map((axis) => Math.min(...vertices.map((v) => v[axis])))
const max = [0, 1, 2].map((axis) => Math.max(...vertices.map((v) => v[axis])))
const size2 = [0, 1, 2].map((axis) => max[axis] - min[axis])
const scale2 = Math.max(...size2) || 1
const center = [0, 1, 2].map((axis) => (min[axis] + max[axis]) / 2)
const normalized = new Float32Array(vertices.flatMap((v) => [0, 1, 2].map((axis) => (v[axis] - center[axis]) / scale2)))
const tolerance = Math.max(Math.hypot(...size2) * 1e-6, 1e-9)

function signatures(flat) {
  const neighbors = new Map()
  faces.forEach((face) => face.vertices.forEach((a, edge) => {
    const b = face.vertices[(edge + 1) % 3]
    const length = Math.hypot(flat[a * 3] - flat[b * 3], flat[a * 3 + 1] - flat[b * 3 + 1], flat[a * 3 + 2] - flat[b * 3 + 2])
    neighbors.set(a, [...(neighbors.get(a) ?? []), length])
  }))
  return new Map([...neighbors].map(([vertexId, lengths]) => [
    vertexId,
    [...new Set(lengths)].map((length) => Math.round(length / tolerance)).sort((a, b) => a - b).join(','),
  ]))
}

const asFloat32 = new Float32Array(normalized)
const quantizedNorm = quantize(normalized, 16)
const before = signatures(asFloat32)
const afterFloat32 = signatures(new Float32Array(asFloat32))
const afterQuantized = signatures(quantizedNorm)
const changed = (a, b) => [...a].filter(([vertexId, value]) => b.get(vertexId) !== value).length
out['equivalence.tolerance'] = tolerance
out['equivalence.quantizationStep'] = 1 / 65535
out['equivalence.stepOverTolerance'] = +((1 / 65535) / tolerance).toFixed(1)
out['equivalence.vertices'] = before.size
out['equivalence.signatureChangesFromFloat32RoundTrip'] = changed(before, afterFloat32)
out['equivalence.signatureChangesFrom16BitQuantization'] = changed(before, afterQuantized)

console.log(JSON.stringify(out, null, 1))

out['equivalence.signatureChangesFromFloat32RoundTrip'] = changed(before, afterFloat32)
out['equivalence.signatureChangesFrom16BitQuantization'] = changed(before, afterQuantized)
