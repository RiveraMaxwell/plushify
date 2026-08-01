import { describe, expect, it } from 'vitest'
import type { ProductionDocument } from './printLayout'
import { createFullPatternLayout, createPrintLayout, offsetPolygon } from './printLayout'

function squareProject(sizeCm = 10, seamAllowanceMm = 10): ProductionDocument {
  const model = {
    vertices: [[0, 0, 0], [1, 0, 0], [1, 1, 1], [0, 1, 1]] as [number, number, number][],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]] as [number, number][],
    faces: [
      { vertices: [0, 1, 2] as [number, number, number], uvs: [0, 1, 2] as [number, number, number], pieceId: 0, seamMask: 3 },
      { vertices: [0, 2, 3] as [number, number, number], uvs: [0, 2, 3] as [number, number, number], pieceId: 0, seamMask: 6 },
    ],
    originalSize: [1, 1, 1] as [number, number, number],
  }
  return {
    name: 'Print test',
    sourceMesh: { model, coordinateFrame: { right: [1, 0, 0], up: [0, 1, 0], front: [0, 0, 1] }, modelToPhysicalScale: sizeCm },
    pieceSet: { pieces: [
      { id: 0, displayId: 0 + 1, name: 'Body', faceIds: [0, 1], colorId: 'main', rotation: 0 },
      { id: 1, displayId: 1, name: 'Body mirror', faceIds: [], colorId: 'main', templateId: 0, mirrored: true, rotation: 0 },
    ] },
    materialPlan: { fabrics: [{ id: 'main', name: 'Main', value: '#c55' }] },
    productionProfile: { allowanceMm: seamAllowanceMm, paper: 'A4' },
  }
}

describe('print layout', () => {
  it('offsets a cut boundary geometrically and includes the full cut count', () => {
    const layout = createPrintLayout(squareProject(), 'A4')
    expect(layout.pieces).toHaveLength(1)
    expect(layout.pieces[0].copyPlan).toBe('copy 1, flip-copy 1')
    expect(layout.pieces[0].cutPaths[0]).not.toBe(layout.pieces[0].seamPaths[0])
    expect(layout.pieces[0].width).toBeGreaterThan(10)
  })

  it('tiles oversized pieces with contiguous page indexes and neighbor coordinates', () => {
    const layout = createPrintLayout(squareProject(60), 'A4')
    expect(layout.pages.length).toBeGreaterThan(1)
    expect(layout.pages.map((page) => page.index)).toEqual(layout.pages.map((_, index) => index + 1))
    expect(layout.pages.every((page) => page.tile)).toBe(true)
    expect(layout.pages[0].tile).toMatchObject({ column: 1, row: 1 })
  })

  it('keeps oversized pieces whole on an unrestricted full-pattern canvas', () => {
    const printLayout = createPrintLayout(squareProject(60), 'A4')
    const svgLayout = createFullPatternLayout(squareProject(60))
    expect(printLayout.pages.length).toBeGreaterThan(1)
    expect(svgLayout.placements).toHaveLength(1)
    expect(svgLayout.placements[0].piece.width).toBeGreaterThan(21)
    expect(svgLayout.placements.every(({ piece, x, y }) => x >= 0 && y >= 0 && x + piece.width <= svgLayout.width && y + piece.height <= svgLayout.height)).toBe(true)
  })
})

describe('polygon offset', () => {
  it('expands clockwise and counter-clockwise polygons equally', () => {
    const clockwise = offsetPolygon([[0, 0], [0, 2], [2, 2], [2, 0]], 1)
    const counterClockwise = offsetPolygon([[0, 0], [2, 0], [2, 2], [0, 2]], 1)
    const bounds = (points: [number, number][]) => [Math.min(...points.map((point) => point[0])), Math.max(...points.map((point) => point[0]))]
    expect(bounds(clockwise)).toEqual([-1, 3])
    expect(bounds(counterClockwise)).toEqual([-1, 3])
  })
})