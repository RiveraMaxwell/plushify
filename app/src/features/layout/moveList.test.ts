import { describe, expect, it } from 'vitest'
import { moveItem, movePieceBlocks } from './moveList'

describe('moveItem', () => {
  it('moves an item forward and backward', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a'])
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b'])
  })
  it('is a no-op for equal or out-of-range indices and never mutates', () => {
    const list = ['a', 'b', 'c']
    expect(moveItem(list, 1, 1)).toEqual(list)
    expect(moveItem(list, -1, 0)).toEqual(list)
    expect(moveItem(list, 0, 99)).toEqual(list)
    expect(list).toEqual(['a', 'b', 'c'])
  })
})

describe('movePieceBlocks', () => {
  const pieces = [
    { id: 1, name: 'head' },               // template 1
    { id: 2, name: 'ear', templateId: 1 },  // copy of 1
    { id: 3, name: 'arm' },                 // template 3
    { id: 4, name: 'leg' },                 // template 4
  ]
  it('moves a template with its copies as one block', () => {
    const moved = movePieceBlocks(pieces, 1, 4)
    expect(moved.map((piece) => piece.id)).toEqual([3, 4, 1, 2])
  })
  it('moves downward past later templates', () => {
    const moved = movePieceBlocks(pieces, 4, 1)
    expect(moved.map((piece) => piece.id)).toEqual([4, 1, 2, 3])
  })
  it('is a no-op moving onto itself', () => {
    expect(movePieceBlocks(pieces, 1, 1).map((piece) => piece.id)).toEqual([1, 2, 3, 4])
  })
  it('keeps copies attached even when they are not adjacent to the template', () => {
    const scattered = [
      { id: 1, name: 'head' },
      { id: 3, name: 'arm' },
      { id: 2, name: 'ear', templateId: 1 },
    ]
    expect(movePieceBlocks(scattered, 3, 1).map((piece) => piece.id)).toEqual([3, 1, 2])
  })
})
