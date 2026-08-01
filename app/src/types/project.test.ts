import { describe, expect, it } from 'vitest'
import { pieceCopyPlan, type PatternPiece } from './project'

const piece = (id: number, templateId = id, mirrored?: boolean): PatternPiece => ({
  id,
  templateId,
  displayId: 1,
  name: `Piece ${id + 1}`,
  faceIds: [],
  colorId: 'fabric-1',
  ...(mirrored === undefined ? {} : { mirrored }),
  rotation: 0,
})

describe('pieceCopyPlan', () => {
  it('groups identical copies without flip instructions', () => {
    expect(pieceCopyPlan([piece(0), piece(1, 0), piece(2, 0), piece(3, 0)], 0)).toEqual({ copies: 4, flippedCopies: 0, label: 'copy 4' })
  })

  it('separates regular and mirrored copies', () => {
    expect(pieceCopyPlan([piece(0), piece(1, 0), piece(2, 0, true), piece(3, 0, true)], 0)).toEqual({ copies: 2, flippedCopies: 2, label: 'copy 2, flip-copy 2' })
  })
})