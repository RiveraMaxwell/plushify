import { describe, expect, it, vi } from 'vitest'
import type { PatternPiece, ProjectModel } from '../../types/project'
import { createMarking, positionFromUv, removeMarking, updateMarking } from './markingActions'

const pattern: PatternPiece[] = [{ id: 0, displayId: 0 + 1, name: 'Front', faceIds: [0], colorId: 'fabric-1', rotation: 0 }]
const model: ProjectModel = {
  vertices: [[0, 0, 0], [2, 0, 0], [0, 4, 0]],
  uvs: [[0, 0], [1, 0], [0, 1]],
  faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 }],
  originalSize: [2, 4, 0],
}

describe('marking actions', () => {
  it('creates, updates, and removes markings without mutating the source', () => {
    vi.stubGlobal('crypto', { randomUUID: () => 'marking-1' })
    const marking = createMarking('asset-1', 0, [0.25, 0.25])
    const source = [marking]
    const updated = updateMarking(source, marking.id, { scale: 2, id: 'replacement' })

    expect(marking).toMatchObject({ id: 'marking-1', assetId: 'asset-1', scale: 1 })
    expect(updated).not.toBe(source)
    expect(updated[0]).toMatchObject({ id: 'marking-1', scale: 2 })
    expect(source[0].scale).toBe(1)
    expect(removeMarking(updated, marking.id)).toEqual([])
    vi.unstubAllGlobals()
  })

  it('interpolates a 3D model position from a UV point', () => {
    expect(positionFromUv(model, pattern, 0, [0.25, 0.25])).toEqual([0.5, 1, 0])
    expect(positionFromUv(model, pattern, 0, [2, 2])).toBeUndefined()
  })
})