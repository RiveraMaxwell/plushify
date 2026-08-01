import { describe, expect, it } from 'vitest'
import { calculateStretch } from './obj'
import { rebuildFromSeams } from './seams'
import type { SeamRebuildInput } from './seams'

const project = {
  model: {
    vertices: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
    faces: [
      { vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 3 },
      { vertices: [0, 2, 3], uvs: [0, 2, 3], pieceId: 0, seamMask: 6 },
    ],
    originalSize: [1, 1, 0],
  },
  pattern: [{ id: 0, displayId: 0 + 1, name: 'Body', faceIds: [0, 1], colorId: 'red', rotation: 0 }],
  markings: [{ id: 'mark', assetId: 'asset', pieceId: 0, position: [.25, .25], scale: 1, rotation: 0, mirrored: false }],
} satisfies SeamRebuildInput

describe('seam rebuild', () => {
  it('splits connected faces and preserves metadata and marking surface positions', () => {
    const result = rebuildFromSeams(project, ['0:1', '0:3', '1:2', '2:3', '0:2'])
    expect(result.pattern).toHaveLength(2)
    expect(result.pattern.map((piece) => piece.colorId)).toEqual(['red', 'red'])
    expect(result.markings).toHaveLength(1)
    expect(result.model.faces.map((face) => face.pieceId)).toEqual([0, 1])
    expect(result.seamEdges).toContain('0:2')
  })

  it('keeps outer boundaries even when the requested seam list is empty', () => {
    const result = rebuildFromSeams(project, [])
    expect(result.pattern).toHaveLength(1)
    expect(result.seamEdges).toEqual(['0:1', '0:3', '1:2', '2:3'])
  })

  it('preserves valid UV stretch when a seam splits an existing UV island', () => {
    const curved = {
      ...project,
      model: {
        ...project.model,
        vertices: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 0, 1]],
        uvs: [[0, 0], [1, 0], [1, 1], [-.3660254, 1.3660254]],
      },
    } satisfies SeamRebuildInput
    const before = calculateStretch(curved.model.vertices, curved.model.uvs, curved.model.faces)
    const rebuilt = rebuildFromSeams(curved, ['0:1', '0:3', '1:2', '2:3', '0:2'])
    const after = calculateStretch(rebuilt.model.vertices, rebuilt.model.uvs, rebuilt.model.faces)

    expect(after.score).toBeCloseTo(before.score)
    expect(after.perFace).toEqual(expect.arrayContaining(before.perFace.map((value) => expect.closeTo(value))))
  })
})