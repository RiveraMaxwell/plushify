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
  it('sizes a label at 20% of the piece smaller UV side and centers it on the bbox', () => {
    // A single square piece spanning UV x:[0,0.6], y:[0,0.8] on a 2048 canvas.
    const uvs: Vec2[] = [[0, 0], [0.6, 0], [0, 0.8], [0.6, 0], [0, 0.8], [0.6, 0.8]]
    const pattern: PatternPiece[] = [{ id: 0, displayId: 3, name: 'Ear', faceIds: [0, 1], colorId: 'fabric-1', rotation: 0 }]
    const size = 2048
    const [label] = computePieceInfoLabels(model(uvs), pattern, 'id', size)
    expect(label.text).toBe('#3')
    expect(label.fontSize).toBeCloseTo(0.2 * 0.6 * size, 0)
    // Font is 20% now, so the pill is smaller and fits entirely inside a square piece.
    expect(label.cx).toBeCloseTo(0.3 * size, 0)
    expect(label.cy).toBeCloseTo((1 - 0.4) * size, 0)
    expect(label.rotation).toBe(0)
  })

  it('omits pieces whose 20% font size is below the legibility floor', () => {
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

  it('uses the SMALLER side, not width, for the 20% sizing', () => {
    // Wide-short piece: 0.9 wide x 0.1 tall -> smaller side = 0.1 * size.
    const uvs: Vec2[] = [[0, 0], [0.9, 0], [0, 0.1], [0.9, 0], [0, 0.1], [0.9, 0.1]]
    const pattern: PatternPiece[] = [{ id: 0, displayId: 1, name: 'Wide', faceIds: [0, 1], colorId: 'fabric-1', rotation: 0 }]
    const [label] = computePieceInfoLabels(model(uvs), pattern, 'name', 2048)
    expect(label.fontSize).toBeCloseTo(0.2 * 0.1 * 2048, 0)
  })

  it('rotates a tall-narrow label 90° so it stays inside the piece', () => {
    // Tall-narrow piece: UV x:[0,0.2], y:[0,0.9] -> smaller side 0.2*size; at 0° the pill won't fit widthwise, so it should rotate.
    const uvs: Vec2[] = [[0, 0], [0.2, 0], [0, 0.9], [0.2, 0], [0, 0.9], [0.2, 0.9]]
    const pattern: PatternPiece[] = [{ id: 0, displayId: 1, name: 'LongName', faceIds: [0, 1], colorId: 'fabric-1', rotation: 0 }]
    const size = 2048
    const [label] = computePieceInfoLabels(model(uvs), pattern, 'name', size)
    expect(label.rotation).toBe(90)
    // After 90°, the effective pill is pillH wide × pillW tall and must fit the 0.2×0.9 canvas box
    // (which spans canvas x[0,0.2*size], y[(1-0.9)*size, size]).
    expect(label.cx - label.pillH / 2).toBeGreaterThanOrEqual(0)
    expect(label.cx + label.pillH / 2).toBeLessThanOrEqual(0.2 * size)
    expect(label.cy - label.pillW / 2).toBeGreaterThanOrEqual((1 - 0.9) * size)
    expect(label.cy + label.pillW / 2).toBeLessThanOrEqual(size)
  })

  it('moves the label fully inside the piece when the bbox center is in an empty notch', () => {
    // L-shaped piece: footprint is two rectangles (left column + bottom row), bbox center is in the empty top-right notch.
    // Canvas flip maps the L to the BOTTOM of the canvas:
    //   left column  x[0,     0.4S] y[0.2S, S]
    //   bottom row   x[0.4S,  S]    y[0.6S, S]   (notch = x[0.4S,S] × y[0.2S,0.6S])
    const uvs: Vec2[] = [
      // left column [0,0]-[0.4,0.8]
      [0, 0], [0.4, 0], [0, 0.8],
      [0.4, 0], [0, 0.8], [0.4, 0.8],
      // bottom row [0.4,0]-[1.0,0.4]
      [0.4, 0], [1.0, 0], [0.4, 0.4],
      [1.0, 0], [0.4, 0.4], [1.0, 0.4],
    ]
    const pattern: PatternPiece[] = [{ id: 0, displayId: 1, name: 'L', faceIds: [0, 1, 2, 3], colorId: 'fabric-1', rotation: 0 }]
    const size = 2048
    const [label] = computePieceInfoLabels(model(uvs), pattern, 'name', size)
    const { cx, cy, pillW, pillH } = label
    // The plume/bbox-center fallback would land the top-right corner in the notch (x>0.4S, y<0.6S).
    // Every placement the search returns must have ALL of its corners inside the L footprint.
    const inFootprint = (x: number, y: number) =>
      (x >= 0 && x <= 0.4 * size && y >= 0.2 * size && y <= size) ||
      (x >= 0.4 * size && x <= size && y >= 0.6 * size && y <= size)
    const corners: [number, number][] = [
      [cx - pillW / 2, cy - pillH / 2], [cx + pillW / 2, cy - pillH / 2],
      [cx - pillW / 2, cy + pillH / 2], [cx + pillW / 2, cy + pillH / 2],
    ]
    expect(corners.every(([x, y]) => inFootprint(x, y))).toBe(true)
  })
})
