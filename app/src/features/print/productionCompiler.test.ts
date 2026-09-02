import { describe, expect, it } from 'vitest'
import type { Vec2 } from '../../types/project'
import { compileProduction, isUsableContour } from './productionCompiler'
import { offsetPolygon, type ProductionDocument } from './printLayout'

function project(): ProductionDocument {
  const model = { vertices: [[0,0,0],[1,0,0],[1,1,0],[0,1,0]] as [number, number, number][], uvs: [[0,0],[1,0],[1,1],[0,1]] as [number, number][], faces: [{ vertices: [0,1,2] as [number, number, number], uvs: [0,1,2] as [number, number, number], pieceId: 0, seamMask: 3 }, { vertices: [0,2,3] as [number, number, number], uvs: [0,2,3] as [number, number, number], pieceId: 0, seamMask: 6 }], originalSize: [1,1,1] as [number, number, number] }
  return {
    name: 'Compiler fixture', sourceMesh: { model, coordinateFrame: { right: [1,0,0], up: [0,1,0], front: [0,0,1] }, modelToPhysicalScale: 20 }, pieceSet: { pieces: [{ id: 0, displayId: 1, name: 'Square', faceIds: [0,1], colorId: 'main', rotation: 0 }] }, materialPlan: { fabrics: [{ id: 'main', name: 'Main', value: '#123456' }] }, productionProfile: { allowanceMm: 5, paper: 'A4' },
  }
}

describe('production compiler strategies', () => {
  it('is deterministic, finite, and does not mutate its document', () => {
    const input = project()
    const before = JSON.stringify(input), first = compileProduction(input, 'A4'), second = compileProduction(input, 'A4')
    expect(first).toEqual(second); expect(JSON.stringify(input)).toBe(before)
    expect(first.allowedContours.flat(3).every((value) => Number.isFinite(value))).toBe(true)
  })

  it('reports invalid allowance output supplied by a strategy', () => {
    const input = project()
    const result = compileProduction(input, 'A4', { allowance: { offset: () => [[0,0],[1,1],[0,1],[1,0]] }, nesting: { nest: () => ({ width: 1, height: 1, placements: [] }) }, tiling: { tile: () => [] } })
    expect(result.issues).toContainEqual(expect.objectContaining({ stage: 'allowance' }))
  })

  it('does not validate templates excluded from printing', () => {
    const input = project()
    input.pieceSet.pieces[0] = { ...input.pieceSet.pieces[0], includeInPrint: false, faceIds: [] }

    const result = compileProduction(input, 'A4')

    expect(result.contours).toEqual([])
    expect(result.issues).toEqual([])
  })

  it.each<[string, Vec2[], boolean]>([['triangle', [[0,0],[1,0],[0,1]], true], ['bow tie', [[0,0],[1,1],[0,1],[1,0]], false], ['non-finite', [[0,0],[Infinity,0],[0,1]], false]])('validates %s contours', (_name, contour, expected) => expect(isUsableContour(contour)).toBe(expected))

  it.each<[string, Vec2[]]>([
    ['concave', [[0, 0], [4, 0], [4, 1], [1, 1], [1, 4], [0, 4]]],
    ['narrow', [[0, 0], [10, 0], [10, .02], [0, .02]]],
    ['near-collinear', [[0, 0], [3, 0], [3, .000001], [3, 2], [0, 2]]],
  ])('keeps %s offset deterministic, finite, and immutable', (_name, contour) => {
    const before = structuredClone(contour)
    const first = offsetPolygon(contour, .01), second = offsetPolygon(contour, .01)
    expect(first).toEqual(second)
    expect(first.flat().every(Number.isFinite)).toBe(true)
    expect(contour).toEqual(before)
  })

  it('is scale invariant within numerical tolerance', () => {
    const contour: Vec2[] = [[0, 0], [2, 0], [2, 1], [0, 1]]
    const factor = 1000
    const base = offsetPolygon(contour, .1)
    const scaled = offsetPolygon(contour.map(([x, y]) => [x * factor, y * factor]), .1 * factor)
    expect(scaled.map(([x, y]) => [x / factor, y / factor])).toEqual(base)
  })

  it('keeps deterministic seeded convex contours finite and immutable', () => {
    const random = seededRandom(0x5eed)
    for (let sample = 0; sample < 50; sample++) {
      const count = 3 + Math.floor(random() * 9)
      const contour = Array.from({ length: count }, (_, index) => {
        const angle = index / count * Math.PI * 2
        const radius = .2 + random() * 5
        return [Math.cos(angle) * radius, Math.sin(angle) * radius] as Vec2
      })
      const before = structuredClone(contour)
      const first = offsetPolygon(contour, .01 + random()), second = offsetPolygon(contour, .01 + random())
      expect(first.flat().every(Number.isFinite)).toBe(true)
      expect(contour).toEqual(before)
      expect(offsetPolygon(contour, .2)).toEqual(offsetPolygon(contour, .2))
      expect(second.flat().every(Number.isFinite)).toBe(true)
    }
  })

  it('offsets outer and hole loops in opposing directions without mutating either', () => {
    const outer: Vec2[] = [[0, 0], [6, 0], [6, 6], [0, 6]]
    const hole: Vec2[] = [[2, 2], [2, 4], [4, 4], [4, 2]]
    const before = structuredClone([outer, hole])
    const result = [offsetPolygon(outer, .2), offsetPolygon(hole, -.2)]
    expect(result.flat(2).every(Number.isFinite)).toBe(true)
    expect([outer, hole]).toEqual(before)
    expect(result.every(isUsableContour)).toBe(true)
  })
})

function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 2 ** 32 }
}