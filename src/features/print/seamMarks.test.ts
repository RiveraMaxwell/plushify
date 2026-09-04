// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { getConnectedPatterns, computeSeamMarks, seamMarkSvg } from './seamMarks'
import type { MeshFace, PatternPiece, Vec2 } from '../../types/project'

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

describe('computeSeamMarks', () => {
  const loops = [[
    { idx: 0, point: [0, 0] as Vec2 },
    { idx: 1, point: [1, 0] as Vec2 },
    { idx: 2, point: [1, 1] as Vec2 },
    { idx: 3, point: [0, 1] as Vec2 },
  ]]
  const getR = (uvIdx: number): number[] => (uvIdx === 0 ? [0] : [0, 1])
  const displayIds = ['1', '2']

  it('marks vertices where the connected set changes', () => {
    const marks = computeSeamMarks(loops, getR, 0.6, 0, 0, 'Body', displayIds)
    expect(marks.length).toBeGreaterThanOrEqual(2)
    marks.forEach((m) => { expect(m.x).toBeGreaterThanOrEqual(0); expect(m.y).toBeGreaterThanOrEqual(0) })
  })

  it('emits no marks when the set never changes (uniform loop)', () => {
    const marks = computeSeamMarks(loops, () => [0, 1], 0.6, 0, 0, 'Body', displayIds)
    expect(marks.length).toBe(0)
  })
})

describe('seamMarkSvg', () => {
  it('creates a g per mark with dot, tick and centered rotated label text', () => {
    const marks = [{
      x: 1, y: 2, tickX1: 1.1, tickY1: 2.1, tickX2: 0.9, tickY2: 1.9,
      label: '2',
    }]
    const elements = seamMarkSvg(marks, 'http://www.w3.org/2000/svg')
    expect(elements.length).toBe(1)
    expect(elements[0].tagName).toBe('g')
    const children = [...elements[0].children]
    const tags = children.map((el) => el.tagName)
    expect(tags).toContain('circle')
    expect(tags).toContain('line')
    expect(tags).toContain('text')
    const text = children.find((el) => el.tagName === 'text')!
    expect(text.getAttribute('x')).toBe('1')
    expect(text.getAttribute('y')).toBe('2')
    expect(text.getAttribute('text-anchor')).toBe('middle')
    expect(text.getAttribute('transform')).toMatch(/^rotate\(/)
    expect(text.textContent).toBe('2')
  })
})