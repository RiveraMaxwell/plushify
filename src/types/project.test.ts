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

  it('uses a non-negative family override for regular and mirrored output', () => {
    const family = [{ ...piece(0), copyCount: 4 }, piece(1, 0), piece(2, 0, true), piece(3, 0, true)]
    expect(pieceCopyPlan(family, 0)).toEqual({ copies: 4, flippedCopies: 4, label: 'copy 4, flip-copy 4' })
    expect(pieceCopyPlan([{ ...piece(0), copyCount: 0 }, piece(1, 0)], 0)).toEqual({ copies: 0, flippedCopies: 0, label: '' })
  })

  it('ignores invalid overrides and falls back to derived family counts', () => {
    expect(pieceCopyPlan([{ ...piece(0), copyCount: -1 }, piece(1, 0), piece(2, 0)], 0)).toEqual({ copies: 3, flippedCopies: 0, label: 'copy 3' })
  })
})