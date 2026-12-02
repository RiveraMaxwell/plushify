import { describe, expect, it } from 'vitest'
import type { ProductionDocument } from './printLayout'
import { createFullPatternLayout, createPrintLayout, DIRECTION_ARROW, labelContentRadius, labelTransform, largestInscribedCircle, offsetPolygon, resolvedPrintSettings, sheetTileGrid, tileSheetToPages, type PrintPiece } from './printLayout'
import { DEFAULT_ADVANCED_PRINT_SETTINGS } from '../../types/project'
import type { Vec2 } from '../../types/project'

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
    expect(layout.pieces[0]).toMatchObject({ copies: 1, flippedCopies: 1 })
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

  it('uses saved orientation, margins, overlap, and scale correction', () => {
    const baseline = createPrintLayout(squareProject(), 'A4')
    const project = squareProject()
    project.productionProfile.advanced = { ...resolvedPrintSettings(project.productionProfile), orientation: 'landscape', marginMm: 12, tileOverlapMm: 10, scaleCorrectionPercent: 102 }
    const corrected = createPrintLayout(project, 'A4')
    expect(corrected.paper).toEqual({ width: 29.7, height: 21 })
    expect(corrected.pieces[0].width).toBeCloseTo(baseline.pieces[0].width * 1.02, 5)
    expect(corrected.pages[0].placements[0].x).toBe(1.2)
  })

  it('supplies advanced defaults to existing profiles', () => {
    const settings = resolvedPrintSettings({ allowanceMm: 6, paper: 'Letter' })
    expect(settings).toMatchObject({ orientation: 'portrait', marginMm: 8, tileOverlapMm: 6, scaleCorrectionPercent: 100, showPageNumbers: true })
  })

  it('carries a piece direction through as a print angle, dropped when absent', () => {
    const withDirection = squareProject()
    withDirection.pieceSet.pieces[0].direction = [[0, 0], [1, 1]]
    expect(createPrintLayout(withDirection, 'A4').pieces[0].directionAngle).toBeTypeOf('number')
    expect(createPrintLayout(squareProject(), 'A4').pieces[0].directionAngle).toBeUndefined()
  })

  it('omits templates excluded from printing from every generated layout', () => {

    const project = squareProject()
    project.pieceSet.pieces[0].includeInPrint = false

    expect(createPrintLayout(project, 'A4').pieces).toEqual([])
    expect(createFullPatternLayout(project).placements).toEqual([])
  })

  it('pieces carry seamMarks', () => {
    const layout = createPrintLayout(squareProject(), 'A4')
    layout.pieces.forEach((piece) => {
      expect(Array.isArray(piece.seamMarks)).toBe(true)
    })
  })

  it('tiles a free sheet onto paper with the same margin/overlap step', () => {
    const project = squareProject(10)
    const settings = resolvedPrintSettings(project.productionProfile)
    const sheet = createFullPatternLayout(project)
    const tiled = tileSheetToPages(sheet, 'A4', settings)
    expect(tiled.pages).toHaveLength(1)
    expect(tiled.pages[0].tile).toBeUndefined()
    const wide = { width: 60, height: sheet.height, placements: sheet.placements }
    const multi = tileSheetToPages(wide, 'A4', settings)
    expect(multi.pages.length).toBeGreaterThan(1)
    expect(multi.pages[0].tile).toMatchObject({ column: 1, row: 1 })
    expect(multi.pages.map((page) => page.index)).toEqual(multi.pages.map((_, index) => index + 1))
  })

  it('shares one tile grid between sheets and pages', () => {
    const project = squareProject(10)
    const settings = resolvedPrintSettings(project.productionProfile)
    const sheet = createFullPatternLayout(project)
    const grid = sheetTileGrid(sheet.width, sheet.height, 'A4', settings)
    const tiled = tileSheetToPages(sheet, 'A4', settings)
    expect(grid.columns * grid.rows).toBe(tiled.pages.length)
    expect(grid.stepX).toBeCloseTo(grid.usableWidth - settings.tileOverlapMm / 10, 8)
  })
})

function pointInPolygon([px, py]: Vec2, polygon: Vec2[]): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i], [xj, yj] = polygon[j]
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

function labelPiece(overrides: Partial<PrintPiece>): PrintPiece {
  return { id: 0, displayId: 1, name: 'X', copyPlan: '', copies: 0, flippedCopies: 0, color: '#ccc', fabricNumber: 1, fabricName: 'Main', seamPaths: [], cutPaths: [], width: 10, height: 10, labelAnchor: [5, 5], labelRadius: 5, seamMarks: [], ...overrides }
}

describe('piece label placement', () => {
  it('anchors inside a concave (L-shaped) polygon whose bbox center is outside it', () => {
    // L-shape: bounding-box center (3,3) lies in the missing quadrant, outside the polygon.
    const lShape: Vec2[] = [[0, 0], [6, 0], [6, 2], [2, 2], [2, 6], [0, 6]]
    expect(pointInPolygon([3, 3], lShape)).toBe(false)
    const { anchor, radius } = largestInscribedCircle(lShape, 6, 6)
    expect(pointInPolygon(anchor, lShape)).toBe(true)
    expect(radius).toBeGreaterThan(0)
  })

  it('shrinks the label when the piece is only a little larger than the label', () => {
    const settings = { ...DEFAULT_ADVANCED_PRINT_SETTINGS, copyPlan: false }
    const smallPiece = labelPiece({ name: 'A very long piece name here', labelRadius: 1.2 })
    const natural = labelContentRadius(smallPiece, settings)
    expect(natural).toBeGreaterThan(0.8 * smallPiece.labelRadius) // triggers shrink
    const scaleMatch = labelTransform(smallPiece, settings).match(/scale\(([\d.]+)\)/)
    expect(Number(scaleMatch![1])).toBeLessThan(1)
  })

  it('never enlarges the label on a big piece', () => {
    const settings = { ...DEFAULT_ADVANCED_PRINT_SETTINGS, copyPlan: false }
    const bigPiece = labelPiece({ name: 'S', labelRadius: 50 })
    const scaleMatch = labelTransform(bigPiece, settings).match(/scale\(([\d.]+)\)/)
    expect(Number(scaleMatch![1])).toBe(1)
  })

  it('renders the direction arrow text and heads at half of the 2.5x scale', () => {
    expect(DIRECTION_ARROW.fontSize).toBe(.35)
    expect(DIRECTION_ARROW.length).toBe(2.5)
    expect(DIRECTION_ARROW.head).toBe(.35)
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