import { describe, expect, it } from 'vitest'
import type { MeshFace, ProjectModel, Vec2, Vec3 } from '../../types/project'
import { calculateLab3Stretch } from './lab3Stretch'
import { defaultRange, lab3Color } from './lab3Color'

function quad(vertices: Vec3[], uvs: Vec2[]): ProjectModel {
  const faces: MeshFace[] = [
    { vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 0 },
    { vertices: [0, 2, 3], uvs: [0, 2, 3], pieceId: 0, seamMask: 0 },
  ]
  return { vertices, uvs, faces, originalSize: [1, 1, 0] }
}

describe('calculateLab3Stretch', () => {
  it('reads a perfect quad as stretch 1, not 1.618', () => {
    const model = quad(
      [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]],
      [[0, 0], [1, 0], [1, 1], [0, 1]],
    )
    const result = calculateLab3Stretch(model)
    result.perFace.forEach((value) => expect(value).toBeCloseTo(1, 10))
    expect(result.score).toBeCloseTo(0, 10)
  })

  it('reads a uniformly scaled island as undistorted', () => {
    const model = quad(
      [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]],
      [[2, 3], [2.25, 3], [2.25, 3.25], [2, 3.25]],
    )
    const result = calculateLab3Stretch(model)
    result.perFace.forEach((value) => expect(value).toBeCloseTo(1, 10))
    expect(result.score).toBeCloseTo(0, 10)
  })

  it('flags area-preserving anisotropic stretch', () => {
    const model = quad(
      [[0, 0, 0], [2, 0, 0], [2, 0.5, 0], [0, 0.5, 0]],
      [[0, 0], [1, 0], [1, 1], [0, 1]],
    )
    const result = calculateLab3Stretch(model)
    result.perFace.forEach((value) => expect(value).toBeCloseTo(2, 10))
  })

  it('uses a fixed color range instead of autoscaling to the mesh', () => {
    expect(defaultRange([1, 1, 1])).toEqual({ min: 1, max: 1.42 })
    expect(defaultRange([5, 9, 20])).toEqual({ min: 1, max: 1.42 })
    const perfect = lab3Color(1, defaultRange())
    const worst = lab3Color(1.42, defaultRange())
    expect(perfect.getHexString()).toBe('287f68')
    expect(worst.getHexString()).toBe('d9363e')
  })
})
