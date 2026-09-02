import { describe, expect, it } from 'vitest'
import { unfoldTargets } from './unfold'
import type { ProjectModel } from '../types/project'

describe('unfoldTargets', () => {
  it('places a flat face on the XY plane at the mesh center with area-preserving scale', () => {
    // A single triangle already lying flat: 3D and (scaled) UV agree, so targets equal positions.
    const model: ProjectModel = {
      vertices: [[0, 0, 0], [2, 0, 0], [0, 2, 0]],
      uvs: [[0, 0], [2, 0], [0, 2]],
      faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 0 }],
      originalSize: [2, 2, 0],
    }
    const targets = unfoldTargets(model)
    const expected = [0, 0, 0, 2, 0, 0, 0, 2, 0]
    expected.forEach((value, index) => expect(targets[index]).toBeCloseTo(value))
  })

  it('rescales a small UV layout so the flattened area matches the 3D surface area', () => {
    // 3D triangle area = 2 (legs 2 and 2); UV area = 0.5 (legs 1 and 1) -> scale = sqrt(4) = 2.
    const model: ProjectModel = {
      vertices: [[0, 0, 0], [2, 0, 0], [0, 2, 0]],
      uvs: [[0, 0], [1, 0], [0, 1]],
      faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 0 }],
      originalSize: [2, 2, 0],
    }
    const targets = unfoldTargets(model)
    // UV center (0.5,0.5) maps to mesh bbox center (1,1); each UV unit scales by 2.
    const centerX = 1, centerY = 1
    expect(targets[0]).toBeCloseTo((0 - 0.5) * 2 + centerX)
    expect(targets[1]).toBeCloseTo((0 - 0.5) * 2 + centerY)
    expect(targets[3]).toBeCloseTo((1 - 0.5) * 2 + centerX)
    expect(targets[7]).toBeCloseTo((1 - 0.5) * 2 + centerY)
    // Every corner is flattened onto a single Z plane (the mesh center Z).
    expect(targets[2]).toBeCloseTo(0)
    expect(targets[5]).toBeCloseTo(0)
    expect(targets[8]).toBeCloseTo(0)
  })
})
