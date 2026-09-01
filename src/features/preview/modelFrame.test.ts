import { describe, expect, it } from 'vitest'
import type { PatternPiece, ProjectModel } from '../../types/project'
import { getModelFrame, getPieceFrame } from './modelFrame'

describe('getModelFrame', () => {
  it('places the lowest model point on the floor and targets its shifted center', () => {
    const model = { vertices: [[-2, -3, -1], [4, 5, 3]] } as ProjectModel

    expect(getModelFrame(model)).toMatchObject({
      center: [0, 4, 0],
      floorSize: 28,
      offset: [-1, 3, -1],
    })
  })
})

describe('getPieceFrame', () => {
  it('frames all linked faces represented by the selected pattern piece', () => {
    const model = {
      vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [2, 0, 0], [3, 0, 0], [2, 1, 0]],
      faces: [
        { vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 },
        { vertices: [3, 4, 5], uvs: [3, 4, 5], pieceId: 1, seamMask: 7 },
      ],
    } as ProjectModel
    const pattern = [{ id: 0 }, { id: 1, templateId: 0 }] as PatternPiece[]

    expect(getPieceFrame(model, pattern, 0)).toMatchObject({ center: [1.5, .5, 0], direction: [0, 0, 1] })
  })
})