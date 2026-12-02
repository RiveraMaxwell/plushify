import { describe, expect, it, vi } from 'vitest'
import type { PatternPiece, ProjectModel, Vec2 } from '../types/project'
import { bringToFront, clearStrokes, createMarking, createMarkingFamily, createStroke, positionFromUv, removeMarking, removeStroke, updateMarking, updateStroke, withSymmetry } from './markingActions'

const paired: PatternPiece[] = [
  { id: 0, displayId: 1, name: 'Front', faceIds: [0], colorId: 'fabric-1', rotation: 0 },
  { id: 1, templateId: 0, displayId: 2, name: 'Front copy', faceIds: [1], colorId: 'fabric-1', rotation: 0 },
]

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

  it('creates, updates, clears and removes strokes without mutating the source', () => {
    vi.stubGlobal('crypto', { randomUUID: () => 'stroke-1' })
    const stroke = createStroke(0, [[.1, .2], [.3, .4]], '#ff0000', 30)
    const source = [stroke]
    const updated = updateStroke(source, stroke.id, { color: '#00ff00', size: 50 })

    expect(stroke).toMatchObject({ id: 'stroke-1', pieceId: 0, color: '#ff0000', size: 30, points: [[.1, .2], [.3, .4]] })
    expect(updated[0]).toMatchObject({ color: '#00ff00', size: 50 })
    expect(source[0].color).toBe('#ff0000')
    expect(removeStroke(updated, stroke.id)).toEqual([])
    expect(clearStrokes(updated)).toEqual([])
    expect(clearStrokes([])).toEqual([])
    vi.unstubAllGlobals()
  })

  it('stamps the edited element above its siblings', () => {
    const elements = [
      { ...createMarking('a', 0, [.1, .1]), id: 'a', zIndex: 4 },
      { ...createMarking('a', 0, [.2, .2]), id: 'b', zIndex: 9 },
    ]
    const front = bringToFront(elements, 'a')
    expect(front[0].zIndex).toBe(10)
    expect(front[1].zIndex).toBe(9)
    expect(elements[0].zIndex).toBe(4)
  })

  it('inserts into every member of a template family without duplicating other families', () => {
    let id = 0
    vi.stubGlobal('crypto', { randomUUID: () => `new-${id++}` })
    const family = createMarkingFamily('art', [
      ...paired,
      { id: 2, templateId: 1, displayId: 3, name: 'Front copy 2', faceIds: [2], colorId: 'fabric-1', rotation: 0, mirrored: true },
      { id: 7, displayId: 8, name: 'Back', faceIds: [3], colorId: 'fabric-1', rotation: 0 },
    ], 1)

    expect(family.map((marking) => marking.pieceId)).toEqual([0, 1, 2])
    expect(family.map((marking) => marking.mirrored)).toEqual([false, false, true])
    expect(family.every((marking) => marking.assetId === 'art' && marking.position[0] === .5 && marking.position[1] === .5)).toBe(true)
    vi.unstubAllGlobals()
  })

  it('propagates a transform delta and visibility flags to template twins', () => {
    vi.stubGlobal('crypto', { randomUUID: () => 'x' })
    const before = [
      { id: 'a', assetId: 'art', pieceId: 0, position: [.2, .3] as Vec2, scale: 1, rotation: 0, mirrored: false },
      { id: 'b', assetId: 'art', pieceId: 1, position: [.6, .7] as Vec2, scale: 1, rotation: 0, mirrored: false, showIn3D: false },
      { id: 'c', assetId: 'art', pieceId: 5, position: [.4, .4] as Vec2, scale: 1, rotation: 0, mirrored: false },
    ]
    const after = updateMarking(before, 'a', { position: [.3, .5], scale: 2, rotation: 15, mirrored: true, showInPattern: false })
    const synced = withSymmetry(before, after, paired, 'a')

    expect(synced[0]).toMatchObject({ position: [.3, .5], scale: 2, rotation: 15, mirrored: true, showInPattern: false })
    expect(synced[1]).toMatchObject({ scale: 2, rotation: 15, mirrored: true, showInPattern: false, showIn3D: false })
    expect(synced[1].position[0]).toBeCloseTo(.7)
    expect(synced[1].position[1]).toBeCloseTo(.9)
    expect(synced[2]).toEqual(before[2])
    expect(before[1].position).toEqual([.6, .7])
    vi.unstubAllGlobals()
  })

})