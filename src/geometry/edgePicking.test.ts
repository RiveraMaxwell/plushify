import { describe, expect, it } from 'vitest'
import { Object3D, Vector3 } from 'three'
import { modelIntersectionPoint, nearestFaceEdge } from './edgePicking'
import type { ProjectModel } from '../types/project'

describe('seam edge picking', () => {
  it('converts the raycast hit from world space into model space', () => {
    const modelGroup = new Object3D()
    const mesh = new Object3D()
    modelGroup.position.set(10, -4, 2)
    modelGroup.add(mesh)
    modelGroup.updateMatrixWorld(true)

    const point = modelIntersectionPoint(mesh, new Vector3(10.5, -3.95, 2))
    expect(point[0]).toBeCloseTo(0.5)
    expect(point[1]).toBeCloseTo(0.05)
    expect(point[2]).toBeCloseTo(0)
  })

  it('selects the edge nearest to the local hit point', () => {
    const model = {
      vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
      faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 0 }],
    } as ProjectModel

    expect(nearestFaceEdge(model, model.faces[0], [0.5, 0.05, 0])).toBe('0:1')
  })
})