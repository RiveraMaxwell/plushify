import { describe, expect, it } from 'vitest'
import { applyKnifeStroke, nearestFaceToPoint, reflectSurfacePoint } from './knifeCut'
import { meshEdgeKey, type MeshFace, type ProjectModel } from '../types/project'

function quadModel(): ProjectModel {
  return {
    vertices: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
    faces: [
      { vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 0 },
      { vertices: [0, 2, 3], uvs: [0, 2, 3], pieceId: 0, seamMask: 0 },
    ],
    originalSize: [1, 1, 1],
  }
}

function triPatchModel(): ProjectModel {
  return {
    vertices: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [2, .5, 0]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1], [2, .5]],
    faces: [
      { vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 0 },
      { vertices: [0, 2, 3], uvs: [0, 2, 3], pieceId: 0, seamMask: 0 },
      { vertices: [2, 1, 4], uvs: [2, 1, 4], pieceId: 1, seamMask: 0 },
    ],
    originalSize: [2, 1, 1],
  }
}

function fanModel(): ProjectModel {
  return {
    vertices: [[0, 0, 0], [-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0]],
    uvs: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]],
    faces: [
      { vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 0 },
      { vertices: [0, 2, 3], uvs: [0, 2, 3], pieceId: 0, seamMask: 0 },
      { vertices: [0, 3, 4], uvs: [0, 3, 4], pieceId: 1, seamMask: 0 },
      { vertices: [0, 4, 1], uvs: [0, 4, 1], pieceId: 1, seamMask: 0 },
    ],
    originalSize: [3, 2, 1],
  }
}

function assertConforming(model: ProjectModel) {
  const uses = new Map<string, number>()
  model.faces.forEach((face) => face.vertices.forEach((vertexId, slot) => {
    const key = meshEdgeKey(vertexId, face.vertices[(slot + 1) % 3])
    uses.set(key, (uses.get(key) ?? 0) + 1)
  }))
  for (const [key, count] of uses) expect(count, `edge ${key}`).toBeLessThanOrEqual(2)
}

function assertWindingPreserved(source: ProjectModel, result: ProjectModel) {
  const area = (model: ProjectModel, face: MeshFace) => {
    const [a, b, c] = face.vertices.map((id) => model.vertices[id])
    return (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
  }
  const sourceTotal = source.faces.reduce((sum, face) => sum + area(source, face), 0)
  const resultTotal = result.faces.reduce((sum, face) => sum + area(result, face), 0)
  result.faces.forEach((face) => expect(area(result, face), 'triangle orientation').toBeGreaterThan(0))
  expect(resultTotal).toBeCloseTo(sourceTotal, 5)
}

function uvUsedForVertex(model: ProjectModel, vertexId: number): number[] {
  const face = model.faces.find((candidate) => candidate.vertices.includes(vertexId))
  expect(face, `vertex ${vertexId} used`).toBeDefined()
  return model.uvs[face!.uvs[face!.vertices.indexOf(vertexId)]]
}

describe('applyKnifeStroke', () => {
  it('cuts a straight stroke across two triangles, splitting every crossed edge', () => {
    const model = quadModel()
    const result = applyKnifeStroke(model, { position: [.5, 0, 0], faceId: 0 }, { position: [.5, 1, 0], faceId: 1 })
    // 4 original + bottom-mid + top-mid + diagonal-mid
    expect(result.model.vertices).toHaveLength(7)
    expect(result.newEdges).toEqual(['4:6', '5:6'])
    expect(result.model.faces).toHaveLength(6)
    assertConforming(result.model)
    assertWindingPreserved(model, result.model)
    expect(uvUsedForVertex(result.model, 4)[0]).toBeCloseTo(.5)
    expect(uvUsedForVertex(result.model, 4)[1]).toBeCloseTo(0)
    expect(uvUsedForVertex(result.model, 6)[1]).toBeCloseTo(.5)
    expect(uvUsedForVertex(result.model, 5)[0]).toBeCloseTo(.5)
  })

  it('heals the neighbour face when a shared edge is split', () => {
    const model = triPatchModel()
    const result = applyKnifeStroke(model, { position: [.45, .25, 0], faceId: 0 }, { position: [1.6, .5, 0], faceId: 2 })
    // 5 original + interior start + interior end + shared-edge split
    expect(result.model.vertices).toHaveLength(8)
    expect(result.newEdges).toEqual(['5:7', '6:7'])
    // f0 fans into 4 triangles, f2 fans into 4, untouched middle stays
    expect(result.model.faces).toHaveLength(9)
    assertConforming(result.model)
    assertWindingPreserved(model, result.model)
  })

  it('keeps one shared UV entry for a split point when neighbour UVs are continuous', () => {
    const model = triPatchModel()
    const result = applyKnifeStroke(model, { position: [.45, .25, 0], faceId: 0 }, { position: [1.6, .5, 0], faceId: 2 })
    const splitUvIndices = new Set<number>()
    result.model.faces.forEach((face) => face.uvs.forEach((uvId, corner) => {
      const vertexId = face.vertices[corner]
      if (Object.is(vertexId, 7) && Math.abs(result.model.uvs[uvId][0] - 1) < 1e-9) splitUvIndices.add(uvId)
    }))
    expect(splitUvIndices.size).toBe(1)
  })

  it('treats vertex-snapped endpoints as selecting an existing edge', () => {
    const model = quadModel()
    const result = applyKnifeStroke(model, { position: [0, 0, 0], faceId: 0 }, { position: [1, 1, 0], faceId: 0 })
    expect(result.model.vertices).toHaveLength(4)
    expect(result.model.faces).toHaveLength(2)
    expect(result.newEdges).toEqual(['0:2'])
    assertConforming(result.model)
  })

  it('passes through an existing shared vertex without duplicating it or failing', () => {
    const model = fanModel()
    // Exact 5-12-13-style ray through the center: (-0.25,-0.55) -> (0,0) -> (0.225,0.495).
    // Both points sit strictly inside their fan sectors, so the walk must cross
    // the center vertex and reuse it instead of duplicating it.
    const result = applyKnifeStroke(model, { position: [-.25, -.55, 0], faceId: 0 }, { position: [.225, .495, 0], faceId: 2 })
    expect(result.model.vertices).toHaveLength(7)
    expect(result.model.vertices.filter((vertex) => Math.hypot(...vertex) < 1e-9)).toHaveLength(1)
    expect(result.newEdges).toEqual(['0:5', '0:6'])
    expect(result.model.faces).toHaveLength(8)
    assertConforming(result.model)
    assertWindingPreserved(model, result.model)
  })

  it('selects existing sub-edges when the stroke runs along a shared edge', () => {
    const model = quadModel()
    const result = applyKnifeStroke(model, { position: [.5, .5, 0], faceId: 0 }, { position: [.9, .902, 0], faceId: 1 })
    expect(result.newEdges).toEqual(['2:4'])
    for (const key of result.newEdges) {
      const [a, b] = key.split(':').map(Number)
      expect(a, `no self-edge ${key}`).not.toBe(b)
    }
    expect(result.model.vertices).toHaveLength(5)
    expect(result.model.faces).toHaveLength(2)
    assertConforming(result.model)
    assertWindingPreserved(model, result.model)
  })

  it('cuts from a vertex start without touching direction before initialization', () => {
    const model = quadModel()
    // begin resolves to vertex 0 (kind 'vertex'), which runs the start-hop block
    // (faceForwardFromVertex) — the code path that used to throw a TDZ error.
    const result = applyKnifeStroke(model, { position: [0, 0, 0], faceId: 0 }, { position: [.3, .6, 0], faceId: 1 })
    expect(result.model.vertices).toHaveLength(5)
    expect(result.model.faces).toHaveLength(4)
    expect(result.newEdges).toEqual(['0:4'])
    assertConforming(result.model)
    assertWindingPreserved(model, result.model)
  })

  it('rejects degenerate strokes with helpful errors', () => {
    const model = quadModel()
    expect(() => applyKnifeStroke(model, { position: [.5, .2, 0], faceId: 0 }, { position: [.7, .35, 0], faceId: 0 }))
      .toThrow(/inside the same face/)
    expect(() => applyKnifeStroke(model, { position: [.5, 0, 0], faceId: 0 }, { position: [.5, 1e-9, 0], faceId: 0 }))
      .toThrow(/too close/)
    expect(() => applyKnifeStroke(model, { position: [.5, 0, 0], faceId: 0 }, { position: [.5, 1, 99], faceId: 99 }))
      .toThrow(/not on the mesh surface/)
  })

  it('does not mutate the input model when the stroke fails', () => {
    const model = quadModel()
    expect(() => applyKnifeStroke(model, { position: [.4, .4, 0], faceId: 0 }, { position: [.6, .6, 0], faceId: 0 })).toThrow()
    expect(model.vertices).toHaveLength(4)
    expect(model.faces).toHaveLength(2)
  })
})

describe('surface helpers', () => {
  it('finds the closest face to an arbitrary point', () => {
    const model = triPatchModel()
    expect(nearestFaceToPoint(model, [1.9, .5, 0])).toBe(2)
    expect(nearestFaceToPoint(model, [-.3, .5, 0])).toBe(1)
  })

  it('reflects a surface point across a mirror axis onto the nearest face', () => {
    const model = quadModel()
    const reflected = reflectSurfacePoint(model, { position: [.25, .25, 0], faceId: 0 }, 0)
    expect(reflected.position).toEqual([-.25, .25, 0])
    expect(reflected.faceId).toBe(1)
  })
})
