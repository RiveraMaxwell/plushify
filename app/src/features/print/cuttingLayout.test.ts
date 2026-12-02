import { afterEach, describe, expect, it, vi } from 'vitest'
import { fabricEstimatesFromScale, YARD_CM } from '../size/sizeMath'
import { createFullPatternLayout, createYardLayout, fitYardLayout, nestYardSheet, type ProductionDocument } from './printLayout'

const runSparrow = vi.hoisted(() => vi.fn())
vi.mock('../sparrow/sparrowClient', () => ({ runSparrow }))
vi.mock('../sparrow/persist', () => ({
  readSparrowCache: async () => null,
  sparrowCacheKey: () => 'test',
  writeSparrowCache: async () => {},
}))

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

/**
 * One piece far taller than a yard, plus three small copies. The tall piece cannot fit for the
 * first six yards, so the unplaced count sits flat at 1 for five consecutive attempts before
 * draining at 7 — exactly the shape that made `fitYardLayout` give up on a 1-yard sheet.
 * Vertex scale is chosen so the UV-to-cm factor is ~1 (it is sqrt(modelArea / uvArea)).
 */
function plateauProject(): ProductionDocument {
  const side = 55
  const model = {
    vertices: [
      [0, 0, 0], [side, 0, 0], [side, side, 1], [0, side, 1],
      [0, 0, 0], [side, 0, 0], [side, side, 1], [0, side, 1],
    ] as [number, number, number][],
    uvs: [
      [0, 0], [10, 0], [10, 600], [0, 600],
      [0, 0], [10, 0], [10, 10], [0, 10],
    ] as [number, number][],
    faces: [
      { vertices: [0, 1, 2] as [number, number, number], uvs: [0, 1, 2] as [number, number, number], pieceId: 0, seamMask: 7 },
      { vertices: [0, 2, 3] as [number, number, number], uvs: [0, 2, 3] as [number, number, number], pieceId: 0, seamMask: 7 },
      { vertices: [4, 5, 6] as [number, number, number], uvs: [4, 5, 6] as [number, number, number], pieceId: 1, seamMask: 7 },
      { vertices: [4, 6, 7] as [number, number, number], uvs: [4, 6, 7] as [number, number, number], pieceId: 1, seamMask: 7 },
    ],
    originalSize: [1, 1, 1] as [number, number, number],
  }
  return {
    name: 'Plateau test',
    sourceMesh: { model, coordinateFrame: { right: [1, 0, 0], up: [0, 1, 0], front: [0, 0, 1] }, modelToPhysicalScale: 1 },
    pieceSet: { pieces: [
      { id: 0, displayId: 1, name: 'Tall', faceIds: [0, 1], colorId: 'main', rotation: 0 },
      { id: 1, displayId: 2, name: 'Small', faceIds: [2, 3], colorId: 'main', rotation: 0, copyCount: 3 },
    ] },
    materialPlan: { fabrics: [{ id: 'main', name: 'Main', value: '#c55' }] },
    productionProfile: { allowanceMm: 6, paper: 'A4' },
  }
}

describe('per-fabric cutting layout', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks() })

  // The two tests below drive sparrow (mocked) and the fallback, so the instance has to clear
  // `rejectsInstance` or the guard refuses it before the worker is ever spawned. `buildPiece` derives
  // scale from m2ps × √(modelArea/uvArea) and the √ cancels any UV enlargement, so modelToPhysicalScale
  // is the only lever on real cut area: at 10 the one triangle lands at ~115 cm² → a 0.78 cm initial
  // strip width, clear of the 0.5 cm separation. The other 11 tests use the plain shared fixture.
  const denseProject = (): ProductionDocument => {
    const project = twoFabricProject()
    project.sourceMesh.modelToPhysicalScale = 10
    return project
  }

  it('keeps the exact shelf layout when Web Workers are unavailable', async () => {
    const project = twoFabricProject()
    const expected = fitYardLayout(project, 'main', 150, 1)
    expect(await nestYardSheet(project, 'main', 150, 1)).toEqual(expected)
  })

  it('falls back to contour nesting when Sparrow rejects a yard solve', async () => {
    vi.stubGlobal('Worker', class {})
    runSparrow.mockRejectedValueOnce(new Error('WASM panic'))
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})

    const result = await nestYardSheet(denseProject(), 'main', 150, 1)

    expect(runSparrow).toHaveBeenCalledOnce()
    expect(result.placements).toHaveLength(1)
    expect(result.unplaced).toEqual([])
    expect(result.yards).toBeGreaterThanOrEqual(1)
    expect(error).toHaveBeenCalledWith('Sparrow yard solve failed; using fallback.', expect.objectContaining({ error: expect.any(Error), stripHeight: 148, clearance: 0.5 }))
    error.mockRestore()
  })

  it('maps a successful Sparrow solution onto the yard sheet with its margins', async () => {
    vi.stubGlobal('Worker', class {})
    runSparrow.mockResolvedValueOnce({
      strip_width: 20,
      layout: { container_id: 0, density: 0.5, placed_items: [{ item_id: 0, transformation: { rotation: 0, translation: [0, 0] } }] },
      run_time_sec: 1,
    })

    const result = await nestYardSheet(denseProject(), 'main', 150, 1)

    expect(runSparrow).toHaveBeenCalledOnce()
    const [input, options] = runSparrow.mock.calls[0]
    expect(JSON.parse(input)).toMatchObject({ strip_height: 148, items: [{ id: 0, demand: 1 }] })
    expect(options).toMatchObject({ clearance: 0.5, preset: 'standard' })
    expect(result.yards).toBe(1)
    expect(result.placements).toHaveLength(1)
    expect(result.unplaced).toEqual([])
    expect(result.placements[0]).toMatchObject({ x: 1, y: 1 })
  })

  it('rotates seam paths with the cut outline for a Sparrow-turned Size piece', async () => {
    vi.stubGlobal('Worker', class {})
    runSparrow.mockResolvedValueOnce({
      strip_width: 20,
      layout: { container_id: 0, density: 0.5, placed_items: [{ item_id: 0, transformation: { rotation: 90, translation: [0, 0] } }] },
      run_time_sec: 1,
    })
    const project = denseProject()
    const sourcePiece = fitYardLayout(project, 'main', 150, 1).placements[0].piece
    const points = (path: string) => [...path.matchAll(/[ML]([0-9.-]+)[ ,]+([0-9.-]+)/g)].map((match) => [Number(match[1]), Number(match[2])] as [number, number])
    const turned = ([x, y]: [number, number]): [number, number] => [y, -x]
    const rotatedCut = sourcePiece.cutPaths.flatMap(points).map(turned)
    const minX = Math.min(...rotatedCut.map(([x]) => x)), minY = Math.min(...rotatedCut.map(([, y]) => y))
    const pathString = (pathPoints: [number, number][]) => `${pathPoints.map(([x, y], index) => `${index ? 'L' : 'M'}${(x - minX).toFixed(3)} ${(y - minY).toFixed(3)}`).join(' ')} Z`
    const expectedSeams = sourcePiece.seamPaths.map((path) => pathString(points(path).map(turned)))

    const result = await nestYardSheet(project, 'main', 150, 1)

    expect(result.placements).toHaveLength(1)
    expect(result.placements[0].piece.seamPaths).toEqual(expectedSeams)
  })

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

  it('keeps climbing through a flat stretch instead of giving up on it', () => {
    const project = plateauProject()
    const fitted = fitYardLayout(project, 'main', 30, 1)
    // The guard is only exercised while the count is flat, so assert the fixture still has a plateau.
    const flat = [1, 2, 3, 4].map((yards) => createYardLayout(project, 'main', 30, yards).unplaced.length)
    expect(flat).toEqual([1, 1, 1, 1])
    // Independent answer: the smallest yard count whose own sheet has nothing unplaced.
    const brute = Array.from({ length: 12 }, (_, index) => index + 1)
      .find((yards) => createYardLayout(project, 'main', 30, yards).unplaced.length === 0)
    expect(brute).toBeDefined()
    expect(fitted.unplaced).toEqual([])
    expect(fitted.yards).toBe(brute)
  })

  it('bails on width-overflow instead of growing taller forever', () => {
    const fitted = fitYardLayout(twoFabricProject(), 'main', 1, 1)
    expect(fitted.yards).toBe(1)
    expect(fitted.unplaced.length).toBeGreaterThan(0)
  })
})
