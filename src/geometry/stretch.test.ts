import { describe, expect, it } from 'vitest'
import type { MeshFace, ProjectModel, Vec2, Vec3 } from '../types/project'
import { analyzeStretch, faceStretch } from './stretch'

function quadModel(
  transform3d: (point: Vec2) => Vec3,
  transformUv: (point: Vec2) => Vec2 = (point) => point,
  pieceId = 0,
): ProjectModel {
  const corners: Vec2[] = [[0, 0], [1, 0], [1, 1], [0, 1]]
  const faces: MeshFace[] = [
    { vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId, seamMask: 0 },
    { vertices: [0, 2, 3], uvs: [0, 2, 3], pieceId, seamMask: 0 },
  ]
  return {
    vertices: corners.map(transform3d),
    uvs: corners.map(transformUv),
    faces,
    originalSize: [1, 1, 1],
  }
}

const byPiece = (model: ProjectModel) => (faceId: number) => model.faces[faceId].pieceId

describe('faceStretch', () => {
  it('reports s1 = s2 = 1 when the 3D triangle is identical to its UV triangle', () => {
    // Regression test for the transposed-inverse bug: this used to report
    // s1 ~= 1.618, s2 ~= 0.618 for a perfect triangle.
    const stretch = faceStretch(
      [0, 0, 0], [1, 0, 0], [1, 1, 0],
      [0, 0], [1, 0], [1, 1],
    )
    expect(stretch?.s1).toBeCloseTo(1, 12)
    expect(stretch?.s2).toBeCloseTo(1, 12)
    expect(stretch?.areaRatio).toBeCloseTo(1, 12)
  })

  it('is invariant under rotation, translation, and uniform UV scale', () => {
    const angle = Math.PI / 5
    const rotate = ([x, y]: Vec2): Vec2 => [
      x * Math.cos(angle) - y * Math.sin(angle) + 3,
      x * Math.sin(angle) + y * Math.cos(angle) - 2,
    ]
    const model = quadModel(
      ([x, y]) => [x, y, 0],
      (point) => {
        const [x, y] = rotate(point)
        return [x * 0.25, y * 0.25]
      },
    )
    const result = analyzeStretch(model, byPiece(model))
    expect(result.score).toBeCloseTo(0, 12)
    result.perFace.forEach((value) => expect(value).toBeCloseTo(0, 12))
  })
})

describe('analyzeStretch', () => {
  it('scores a perfect flat quad 0', () => {
    const model = quadModel(([x, y]) => [x, y, 0])
    const result = analyzeStretch(model, byPiece(model))
    expect(result.score).toBeCloseTo(0, 12)
    expect(result.maxScaleMismatch).toBeCloseTo(0, 12)
  })

  it('does not call a uniformly scaled island distorted, but reports its scale mismatch', () => {
    const perfect = quadModel(([x, y]) => [x, y, 0])
    const scaled = quadModel(([x, y]) => [x + 2, y, 0], ([x, y]) => [x * 0.5, y * 0.5], 1)
    const model: ProjectModel = {
      vertices: [...perfect.vertices, ...scaled.vertices],
      uvs: [...perfect.uvs, ...scaled.uvs],
      faces: [
        ...perfect.faces,
        ...scaled.faces.map((face) => ({
          ...face,
          vertices: face.vertices.map((id) => id + 4) as [number, number, number],
          uvs: face.uvs.map((id) => id + 4) as [number, number, number],
        })),
      ],
      originalSize: [1, 1, 1],
    }
    const result = analyzeStretch(model, byPiece(model))
    // Both islands have perfect shape; only their relative scale differs.
    expect(result.score).toBeCloseTo(0, 12)
    expect(result.maxScaleMismatch).toBeGreaterThan(0.1)
  })

  it('flags anisotropic stretch even when the area is preserved', () => {
    // 2x in one direction, 0.5x in the other: area ratio is still 1, so an
    // area-only heatmap reads this as perfect. Shape distortion must not.
    const model = quadModel(([x, y]) => [x * 2, y * 0.5, 0])
    const result = analyzeStretch(model, byPiece(model))
    expect(result.score).toBeCloseTo(Math.log(2), 12)
    result.perFace.forEach((value) => expect(value).toBeCloseTo(Math.log(2), 12))
  })

  it('keeps one distorted face local instead of reddening its neighbours', () => {
    const model = quadModel(([x, y]) => [x, y, 0])
    // Collapse the second triangle's UVs toward its base.
    model.uvs[3] = [0, 0.05]
    const result = analyzeStretch(model, byPiece(model))
    expect(result.perFace[0]).toBeLessThan(result.perFace[1])
    expect(Number.isFinite(result.score)).toBe(true)
  })

  it('marks degenerate faces Infinity without poisoning the score', () => {
    const model = quadModel(([x, y]) => [x, y, 0])
    model.uvs[3] = [0, 1]
    model.uvs[2] = [0, 1]
    const result = analyzeStretch(model, byPiece(model))
    expect(result.perFace[1]).toBe(Number.POSITIVE_INFINITY)
    expect(Number.isFinite(result.score)).toBe(true)
  })
})
