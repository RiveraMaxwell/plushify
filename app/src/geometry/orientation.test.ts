import { describe, expect, it } from 'vitest'
import { orientModel, type OrientationOperation } from './orientation'
import type { ProjectModel } from '../types/project'

const model: ProjectModel = { vertices: [[1, 2, 3]], uvs: [[0, 0]], faces: [], originalSize: [1, 2, 3] }

describe('orientModel', () => {
  it('applies quarter turns without changing UV data', () => {
    expect(orientModel(model, 'rotateLeft').vertices[0]).toEqual([3, 2, -1])
    expect(orientModel(model, 'rotateLeft').originalSize).toEqual([3, 2, 1])
    expect(orientModel(model, 'flipForward').vertices[0]).toEqual([1, -3, 2])
    expect(orientModel(model, 'rollRight').uvs).toBe(model.uvs)
  })

  it('returns to the starting orientation after four equal turns', () => {
    const operations: OrientationOperation[] = ['rotateLeft', 'flipForward', 'rollLeft']
    operations.forEach((operation) => {
      let current = model
      for (let turn = 0; turn < 4; turn++) current = orientModel(current, operation)
      expect(current.vertices[0]).toEqual(model.vertices[0])
    })
  })
})