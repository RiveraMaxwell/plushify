import { describe, expect, it } from 'vitest'
import { computePieceInfoLabels } from './pieceInfoLabels'
import type { PatternPiece, ProjectModel, Vec2, Vec3 } from '../types/project'

function model(uvs: Vec2[]): ProjectModel {
  const triangles: number[][] = []
  for (let f = 0; f < uvs.length / 3; f++) triangles.push([f * 3, f * 3 + 1, f * 3 + 2])
  const vertices: Vec3[] = uvs.map(([u, v]) => [u * 2, v * 2, 0])
  return {
    vertices,
    uvs,
    faces: triangles.map((t) => ({ vertices: t as [number, number, number], uvs: t as [number, number, number], pieceId: 0, seamMask: 0 })),
    originalSize: [1, 1, 1],
  }
}

describe('computePieceInfoLabels', () => {
  it('sizes a label at 40% of the piece smaller UV side and centers it on the bbox', () => {
    // A single square piece spanning UV x:[0,0.6], y:[0,0.8] on a 2048 canvas.
    const uvs: Vec2[] = [[0, 0], [0.6, 0], [0, 0.8], [0.6, 0], [0, 0.8], [0.6, 0.8]]
    const pattern: PatternPiece[] = [{ id: 0, displayId: 3, name: 'Ear', faceIds: [0, 1], colorId: 'fabric-1', rotation: 0 }]
    const size = 2048
    const [label] = computePieceInfoLabels(model(uvs), pattern, 'id', size)
    expect(label.text).toBe('#3')
    expect(label.cx).toBeCloseTo(0.3 * size, 0)
    expect(label.cy).toBeCloseTo((1 - 0.4) * size, 0)
    expect(label.fontSize).toBeCloseTo(0.4 * 0.6 * size, 0)
  })

  it('omits pieces whose 40% font size is below the legibility floor', () => {
    const uvs: Vec2[] = [[0, 0], [0.001, 0], [0, 0.001], [0.001, 0], [0, 0.001], [0.001, 0.001]]
    const pattern: PatternPiece[] = [{ id: 0, displayId: 1, name: 'Tiny', faceIds: [0, 1], colorId: 'fabric-1', rotation: 0 }]
    expect(computePieceInfoLabels(model(uvs), pattern, 'name', 2048)).toEqual([])
  })

  it('produces one label per physical piece', () => {
    const uvs: Vec2[] = [[0, 0], [0.5, 0], [0, 0.5], [0.6, 0], [1, 0], [0.6, 0.5]]
    const pattern: PatternPiece[] = [
      { id: 0, displayId: 1, name: 'Ear', faceIds: [0], colorId: 'fabric-1', rotation: 0 },
      { id: 1, displayId: 2, name: 'Ear2', faceIds: [1], colorId: 'fabric-1', rotation: 0 },
    ]
    expect(computePieceInfoLabels(model(uvs), pattern, 'name', 2048)).toHaveLength(2)
  })

  it('uses the SMALLER side, not width, for the 40% sizing', () => {
    // Wide-short piece: 0.9 wide x 0.1 tall -> smaller side = 0.1 * size.
    const uvs: Vec2[] = [[0, 0], [0.9, 0], [0, 0.1], [0.9, 0], [0, 0.1], [0.9, 0.1]]
    const pattern: PatternPiece[] = [{ id: 0, displayId: 1, name: 'Wide', faceIds: [0, 1], colorId: 'fabric-1', rotation: 0 }]
    const [label] = computePieceInfoLabels(model(uvs), pattern, 'name', 2048)
    expect(label.fontSize).toBeCloseTo(0.4 * 0.1 * 2048, 0)
  })
})
