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
  const names = ['Body', 'Ear']

  it('marks vertices where the connected set changes', () => {
    const marks = computeSeamMarks(loops, getR, 0.6, 0, 0, 'Body', names)
    expect(marks.length).toBeGreaterThanOrEqual(2)
    marks.forEach((m) => { expect(m.x).toBeGreaterThan(0); expect(m.y).toBeGreaterThan(0) })
  })

  it('emits no marks when the set never changes (uniform loop)', () => {
    const marks = computeSeamMarks(loops, () => [0, 1], 0.6, 0, 0, 'Body', names)
    expect(marks.length).toBe(0)
  })
})

describe('seamMarkSvg', () => {
  it('creates a dot, tick and label elements', () => {
    const marks = [{
      x: 1, y: 2, tickX1: 0.8, tickY1: 1.8, tickX2: 1.2, tickY2: 2.2,
      label: 'Ear', seamPathFwd: 'M 1 2 L 2 2', seamPathBwd: 'M 2 2 L 1 2',
    }]
    const elements = seamMarkSvg(marks, 'http://www.w3.org/2000/svg')
    expect(elements[0].tagName).toBe('circle')
    expect(elements[0].getAttribute('cx')).toBe('1')
    const tags = elements.map((el) => el.tagName)
    expect(tags).toContain('line')
    expect(tags).toContain('text')
  })
})