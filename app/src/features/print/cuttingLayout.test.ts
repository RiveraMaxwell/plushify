import { describe, expect, it } from 'vitest'
import { fabricEstimatesFromScale, YARD_CM } from '../size/sizeMath'
import { createFullPatternLayout, createYardLayout, fitYardLayout, type ProductionDocument } from './printLayout'

function twoFabricProject(): ProductionDocument {
  const model = {
    vertices: [[0, 0, 0], [1, 0, 0], [1, 1, 1], [0, 1, 1]] as [number, number, number][],
    uvs: [[0, 0], [10, 0], [10, 10], [0, 10]] as [number, number][],
    faces: [
      { vertices: [0, 1, 2] as [number, number, number], uvs: [0, 1, 2] as [number, number, number], pieceId: 0, seamMask: 7 },
      { vertices: [0, 2, 3] as [number, number, number], uvs: [0, 2, 3] as [number, number, number], pieceId: 1, seamMask: 7 },
    ],
    originalSize: [1, 1, 1] as [number, number, number],
  }
  return {
    name: 'Cutting test',
    sourceMesh: { model, coordinateFrame: { right: [1, 0, 0], up: [0, 1, 0], front: [0, 0, 1] }, modelToPhysicalScale: 1 },
    pieceSet: { pieces: [
      { id: 0, displayId: 1, name: 'Body', faceIds: [0], colorId: 'main', rotation: 0 },
      { id: 1, displayId: 2, name: 'Ear', faceIds: [1], colorId: 'accent', rotation: 0 },
    ] },
    materialPlan: { fabrics: [{ id: 'main', name: 'Main', value: '#c55' }, { id: 'accent', name: 'Accent', value: '#5c5' }] },
    productionProfile: { allowanceMm: 6, paper: 'A4' },
  }
}

describe('per-fabric cutting layout', () => {
  it('filters full-pattern placements by fabric without touching the combined sheet', () => {
    const project = twoFabricProject()
    expect(createFullPatternLayout(project).placements).toHaveLength(2)
    const main = createFullPatternLayout(project, 'main')
    expect(main.placements).toHaveLength(1)
    expect(main.placements[0].piece.name).toBe('Body')
    expect(createFullPatternLayout(project, 'missing')).toEqual(expect.objectContaining({ placements: [] }))
  })
})

describe('yard sheet layout', () => {
  it('sizes the fixed sheet as bolt width × yards and keeps placements inside', () => {
    const sheet = createYardLayout(twoFabricProject(), 'main', 150, 2)
    expect(sheet.yards).toBe(2)
    expect(sheet.width).toBe(150)
    expect(sheet.height).toBeCloseTo(2 * YARD_CM, 5)
    expect(sheet.placements).toHaveLength(1)
    expect(sheet.unplaced).toEqual([])
    sheet.placements.forEach(({ piece, x, y }) => {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(x + piece.width).toBeLessThanOrEqual(sheet.width)
      expect(y + piece.height).toBeLessThanOrEqual(sheet.height)
    })
  })

  it('parks oversized pieces in unplaced instead of clipping', () => {
    const sheet = createYardLayout(twoFabricProject(), 'main', 1, 1)
    expect(sheet.unplaced.length).toBeGreaterThan(0)
    expect(sheet.placements).toEqual([])
  })

  it('returns an empty sheet for unknown fabrics', () => {
    const sheet = createYardLayout(twoFabricProject(), 'missing', 150, 1)
    expect(sheet.placements).toEqual([])
    expect(sheet.unplaced).toEqual([])
    expect(sheet.width).toBe(150)
    expect(sheet.height).toBeCloseTo(YARD_CM, 5)
  })

  it('expands copy + flip-copy families into one footprint per cut', () => {
    const project = twoFabricProject()
    project.pieceSet.pieces.push(
      { id: 2, displayId: 1, name: 'Body copy', faceIds: [], colorId: 'main', templateId: 0, rotation: 0 },
      { id: 3, displayId: 1, name: 'Body flip', faceIds: [0], colorId: 'main', templateId: 0, mirrored: true, rotation: 0 },
      { id: 4, displayId: 1, name: 'Body flip 2', faceIds: [0], colorId: 'main', templateId: 0, mirrored: true, rotation: 0 },
    )
    const sheet = createYardLayout(project, 'main', 150, 4)
    const body = sheet.placements.filter(({ piece }) => piece.templateId === 0)
    expect(body).toHaveLength(4)
    expect(body.filter(({ piece }) => piece.flipped)).toHaveLength(2)
    expect(body.filter(({ piece }) => !piece.flipped)).toHaveLength(2)
    expect(new Set(body.map(({ piece }) => piece.id)).size).toBe(4)
    // Flipped instances build from the mirrored copy's own faces: same count, own paths.
    expect(body.every(({ piece }) => piece.cutPaths.length > 0)).toBe(true)
  })

  it('honors copyCount overrides and skips zero-count templates', () => {
    const project = twoFabricProject()
    project.pieceSet.pieces[0].copyCount = 3
    expect(createYardLayout(project, 'main', 150, 4).placements.filter(({ piece }) => piece.templateId === 0)).toHaveLength(3)
    project.pieceSet.pieces[0].copyCount = 0
    const sheet = createYardLayout(project, 'main', 150, 1)
    expect(sheet.placements).toEqual([])
    expect(sheet.unplaced).toEqual([])
  })

  it('keeps full-pattern and paper layouts at one placement per template', () => {
    const project = twoFabricProject()
    project.pieceSet.pieces.push(
      { id: 2, displayId: 1, name: 'Body copy', faceIds: [], colorId: 'main', templateId: 0, rotation: 0 },
      { id: 3, displayId: 1, name: 'Body flip', faceIds: [0], colorId: 'main', templateId: 0, mirrored: true, rotation: 0 },
    )
    expect(createFullPatternLayout(project, 'main').placements).toHaveLength(1)
  })

  it('fits the fewest yards that actually pack, so forecast row and dialog agree', () => {
    const project = twoFabricProject()
    project.pieceSet.pieces[0].copyCount = 100
    const [estimate] = fabricEstimatesFromScale(
      project.sourceMesh.model, project.pieceSet.pieces, project.materialPlan.fabrics,
      { modelToPhysicalScale: 1 }, 6, 10,
    )
    const fitted = fitYardLayout(project, 'main', 10, estimate.yards)
    expect(fitted.unplaced).toEqual([])
    expect(fitted.yards).toBeGreaterThanOrEqual(estimate.yards)
    // Idempotent: feeding the fitted count back in returns the same sheet.
    expect(fitYardLayout(project, 'main', 10, fitted.yards).yards).toBe(fitted.yards)
  })

  it('bails on width-overflow instead of growing taller forever', () => {
    const fitted = fitYardLayout(twoFabricProject(), 'main', 1, 1)
    expect(fitted.yards).toBe(1)
    expect(fitted.unplaced.length).toBeGreaterThan(0)
  })
})
