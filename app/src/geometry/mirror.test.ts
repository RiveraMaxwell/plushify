import { describe, expect, it } from 'vitest'
import { buildMirrorEdgeMap } from './mirror'
import type { ProjectModel, Vec3 } from '../types/project'

function model(vertices: Vec3[], faces: Array<[number, number, number]>): ProjectModel {
  return {
    vertices,
    uvs: vertices.map(() => [0, 0]),
    faces: faces.map((vertexIds) => ({ vertices: vertexIds, uvs: [0, 0, 0], pieceId: 0, seamMask: 0 })),
    originalSize: [1, 1, 1],
  }
}

describe('buildMirrorEdgeMap', () => {
  it('pairs edges on a symmetric mesh', () => {
    const result = buildMirrorEdgeMap(model(
      [[-1, 0, 0], [-1, 1, 0], [0, 0, 0], [1, 0, 0], [1, 1, 0]],
      [[0, 1, 2], [3, 2, 4]],
    ))
    expect(result.edgePartners.get('0:1')).toBe('3:4')
    expect(result.edgePartners.get('0:2')).toBe('2:3')
    expect(result.unmatchedEdgeCount).toBe(0)
  })

  it('maps center-line edges to themselves', () => {
    const result = buildMirrorEdgeMap(model([[0, 0, 0], [0, 1, 0], [1, 0, 0]], [[0, 1, 2]]))
    expect(result.edgePartners.get('0:1')).toBe('0:1')
  })

  it('leaves asymmetric edges unmatched', () => {
    const result = buildMirrorEdgeMap(model([[0, 0, 0], [1, 0, 0], [1, 1, 0]], [[0, 1, 2]]))
    expect(result.edgePartners.has('1:2')).toBe(false)
    expect(result.unmatchedEdgeCount).toBeGreaterThan(0)
  })

  it('accepts matches at tolerance and rejects matches beyond it', () => {
    const vertices: Vec3[] = [[-1, 0, 0], [-1, 1, 0], [1.00001, 0, 0], [1.00001, 1, 0]]
    const atBoundary = buildMirrorEdgeMap(model(vertices, [[0, 1, 2], [2, 1, 3]]), 1e-4)
    const outside = buildMirrorEdgeMap(model(vertices, [[0, 1, 2], [2, 1, 3]]), 1e-7)
    expect(atBoundary.vertexPartners[0]).toBe(2)
    expect(outside.vertexPartners[0]).toBeUndefined()
  })

  it('indexes large meshes without scanning every vertex pair', () => {
    const sideCount = 4_000
    const vertices: Vec3[] = Array.from({ length: sideCount }, (_, index) => [-1, index, 0] as Vec3)
      .concat(Array.from({ length: sideCount }, (_, index) => [1, index, 0] as Vec3))
    const faces = Array.from({ length: sideCount - 2 }, (_, index) => [index, index + 1, index + 2] as [number, number, number])
    const started = performance.now()
    const result = buildMirrorEdgeMap(model(vertices, faces))
    expect(result.vertexPartners[0]).toBe(sideCount)
    expect(performance.now() - started).toBeLessThan(2_000)
  })
})