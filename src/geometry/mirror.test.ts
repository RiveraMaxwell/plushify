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
  it('pairs edges on a symmetric mesh (X-axis)', () => {
    const result = buildMirrorEdgeMap(model(
      [[-1, 0, 0], [-1, 1, 0], [0, 0, 0], [1, 0, 0], [1, 1, 0]],
      [[0, 1, 2], [3, 2, 4]],
    ), { axis: 0 })
    expect(result.edgePartners.get('0:1')).toBe('3:4')
    expect(result.edgePartners.get('0:2')).toBe('2:3')
    expect(result.unmatchedEdgeCount).toBe(0)
  })

  it('pairs edges on a Y-axis symmetric mesh', () => {
    // Vertices only symmetric across Y (y → -y). x and z values vary so no other axis works.
    const result = buildMirrorEdgeMap(model(
      [[1, -1, 2], [3, -1, 4], [1, 0, 2], [1, 1, 2], [3, 1, 4]],
      [[0, 1, 2], [2, 3, 4]],
    ), { axis: 1 })
    expect(result.unmatchedEdgeCount).toBe(0)
    expect(result.edgePartners.get('0:1')).toBe('3:4')
  })

  it('pairs edges on a Z-axis symmetric mesh', () => {
    // Vertices only symmetric across Z (z → -z). x and y values vary so no other axis works.
    const result = buildMirrorEdgeMap(model(
      [[1, 2, -1], [3, 4, -1], [1, 2, 0], [1, 2, 1], [3, 4, 1]],
      [[0, 1, 2], [2, 3, 4]],
    ), { axis: 2 })
    expect(result.unmatchedEdgeCount).toBe(0)
    expect(result.edgePartners.get('0:1')).toBe('3:4')
  })

  it('auto-detects the best axis', () => {
    // Symmetric on Z only (all x,y vary; z values are negated pairs)
    const result = buildMirrorEdgeMap(model(
      [[1, 2, -1], [3, 4, -1], [1, 2, 0], [1, 2, 1], [3, 4, 1]],
      [[0, 1, 2], [2, 3, 4]],
    ))
    expect(result.axis).toBe(2)
    expect(result.unmatchedEdgeCount).toBe(0)
  })

  it('auto-detects Y-axis over X when Y has more pairs', () => {
    // Asymmetric on X and Z (x and z vary independently), symmetric on Y
    // Vertex pairs: 0↔6, 1↔7, 2↔4, 3↔5
    const vertices: Vec3[] = [
      [5, -2, 1], [7, -2, 3],  // vertices 0,1 (negative Y)
      [5, -1, 2], [7, -1, 4],  // vertices 2,3 (negative Y)
      [5,  1, 2], [7,  1, 4],  // vertices 4,5 (positive Y, mirror of 2,3)
      [5,  2, 1], [7,  2, 3],  // vertices 6,7 (positive Y, mirror of 0,1)
    ]
    // Face [0,1,2] mirrors to [6,7,4]; face [2,1,3] mirrors to [4,7,5]
    const faces: Array<[number, number, number]> = [[0, 1, 2], [2, 1, 3], [6, 7, 4], [4, 7, 5]]
    const result = buildMirrorEdgeMap(model(vertices, faces))
    expect(result.axis).toBe(1)
    expect(result.unmatchedEdgeCount).toBe(0)
  })

  it('uses explicit axis when provided', () => {
    const m = model(
      [[-1, 0, 0], [-1, 1, 0], [0, 0, 0], [1, 0, 0], [1, 1, 0]],
      [[0, 1, 2], [3, 2, 4]],
    )
    const result = buildMirrorEdgeMap(m, { axis: 0 })
    expect(result.axis).toBe(0)
    expect(result.unmatchedEdgeCount).toBe(0)
  })

  it('maps center-line edges to themselves', () => {
    const result = buildMirrorEdgeMap(model([[0, 0, 0], [0, 1, 0], [1, 0, 0]], [[0, 1, 2]]), { axis: 0 })
    expect(result.edgePartners.get('0:1')).toBe('0:1')
  })

  it('leaves asymmetric edges unmatched', () => {
    const result = buildMirrorEdgeMap(model([[0, 0, 0], [1, 0, 0], [1, 1, 0]], [[0, 1, 2]]), { axis: 0 })
    expect(result.edgePartners.has('1:2')).toBe(false)
    expect(result.unmatchedEdgeCount).toBeGreaterThan(0)
  })

  it('accepts matches at tolerance and rejects matches beyond it', () => {
    const vertices: Vec3[] = [[-1, 0, 0], [-1, 1, 0], [1.00001, 0, 0], [1.00001, 1, 0]]
    const atBoundary = buildMirrorEdgeMap(model(vertices, [[0, 1, 2], [2, 1, 3]]), { axis: 0, toleranceFactor: 1e-4 })
    const outside = buildMirrorEdgeMap(model(vertices, [[0, 1, 2], [2, 1, 3]]), { axis: 0, toleranceFactor: 1e-7 })
    expect(atBoundary.vertexPartners[0]).toBe(2)
    expect(outside.vertexPartners[0]).toBeUndefined()
  })

  it('indexes large meshes without scanning every vertex pair', () => {
    const sideCount = 4_000
    const vertices: Vec3[] = Array.from({ length: sideCount }, (_, index) => [-1, index, 0] as Vec3)
      .concat(Array.from({ length: sideCount }, (_, index) => [1, index, 0] as Vec3))
    const faces = Array.from({ length: sideCount - 2 }, (_, index) => [index, index + 1, index + 2] as [number, number, number])
    const started = performance.now()
    const result = buildMirrorEdgeMap(model(vertices, faces), { axis: 0 })
    expect(result.vertexPartners[0]).toBe(sideCount)
    expect(performance.now() - started).toBeLessThan(2_000)
  })
})