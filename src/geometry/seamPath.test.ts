import { describe, expect, it } from 'vitest'
import { nearestFaceVertex, shortestMeshEdgePath } from './seamPath'
import type { ProjectModel } from '../types/project'

const model = {
  vertices: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [5, 5, 0], [6, 5, 0], [5, 6, 0]],
  faces: [
    { vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 0 },
    { vertices: [0, 2, 3], uvs: [0, 2, 3], pieceId: 0, seamMask: 0 },
    { vertices: [4, 5, 6], uvs: [4, 5, 6], pieceId: 1, seamMask: 0 },
  ],
} as ProjectModel

describe('seam paths', () => {
  it('snaps a face hit to its nearest vertex', () => {
    expect(nearestFaceVertex(model, model.faces[0], [.92, .08, 0])).toBe(1)
  })

  it('finds the shortest route weighted by mesh-edge length', () => {
    expect(shortestMeshEdgePath(model, 1, 3)).toEqual(['0:1', '0:3'])
  })

  it('returns no route for disconnected vertices', () => {
    expect(shortestMeshEdgePath(model, 0, 4)).toBeUndefined()
  })

  it('reuses a model graph across interactive path previews', () => {
    expect(shortestMeshEdgePath(model, 1, 2)).toEqual(['1:2'])
    expect(shortestMeshEdgePath(model, 1, 3)).toEqual(['0:1', '0:3'])
    expect(shortestMeshEdgePath(model, 2, 3)).toEqual(['2:3'])
  })
})