import { describe, expect, it } from 'vitest'
import { getConnectedPatterns } from './seamMarks'
import type { MeshFace, PatternPiece } from '../../types/project'

describe('getConnectedPatterns', () => {
  const faces: MeshFace[] = [
    { vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 },
    { vertices: [1, 3, 2], uvs: [1, 3, 4], pieceId: 1, seamMask: 5 },
  ]
  const pieces: PatternPiece[] = [
    { id: 0, displayId: 1, name: 'Body', faceIds: [0], colorId: 'fabric-1', rotation: 0 },
    { id: 1, displayId: 2, name: 'Ear', faceIds: [1], colorId: 'fabric-1', rotation: 0 },
  ]

  it('returns the piece indices sharing a UV vertex', () => {
    const r = getConnectedPatterns(faces, pieces)
    expect(r(0)).toEqual([0])
    expect(r(1)).toEqual([0, 1])
    expect(r(2)).toEqual([0, 1])
  })

  it('resolves templateId (linkedWith) to the canonical piece', () => {
    const mirrored: PatternPiece[] = [
      { id: 0, displayId: 1, name: 'Body', faceIds: [0], colorId: 'fabric-1', rotation: 0 },
      { id: 1, displayId: 2, name: 'Mirrored body', faceIds: [1], colorId: 'fabric-1', templateId: 0, rotation: 0 },
    ]
    const r = getConnectedPatterns(faces, mirrored)
    expect(r(1)).toEqual([0])
  })
})