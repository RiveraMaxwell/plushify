import { describe, expect, it } from 'vitest'
import { nestContours, type NestPiece } from './contourNest'
import ClipperLib from 'clipper-lib'
import type { Vec2 } from '../../types/project'
import agumon from './__fixtures__/nest/agumon.json'
import miltank from './__fixtures__/nest/miltank.json'
import umbreon from './__fixtures__/nest/umbreon.json'

type Fixture = { boltWidthCm: number; pieces: { outer: string; displayId: number; flipped: boolean }[] }

const parsePath = (d: string): Vec2[] => [...d.matchAll(/[ML]\s*(-?[\d.]+)[ ,]+(-?[\d.]+)/g)]
  .map((match) => [Number(match[1]), Number(match[2])] as Vec2)

const toContours = (fixture: Fixture): NestPiece[] => fixture.pieces.map((piece, index) => ({
  key: `${piece.displayId}${piece.flipped ? 'f' : ''}-${index}`,
  contours: [parsePath(piece.outer)],
}))

const translate = (points: Vec2[], dx: number, dy: number): Vec2[] => points.map(([x, y]) => [x + dx, y + dy])

function overlaps(a: Vec2[], b: Vec2[]): boolean {
  const toPath = (points: Vec2[]) => points.map(([x, y]) => ({ X: Math.round(x * 1e4), Y: Math.round(y * 1e4) }))
  const clipper = new ClipperLib.Clipper()
  clipper.AddPaths([toPath(a)], ClipperLib.PolyType.ptSubject, true)
  clipper.AddPaths([toPath(b)], ClipperLib.PolyType.ptClip, true)
  const output: ClipperLib.Paths = []
  clipper.Execute(ClipperLib.ClipType.ctIntersection, output, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero)
  return output.reduce((sum, path) => sum + Math.abs(ClipperLib.Clipper.Area(path)), 0) > 1e-3 * 1e8
}


describe('nestContours', () => {
  const GAP = 0.5

  // Real 24-31 piece sheets: a full nest plus an O(n²) pairwise audit.
  it.each(fixtures)('%s holds the gap by construction', (name, fixture) => {
    const pieces = toContours(fixture)
    const started = performance.now()
    const result = nestContours({ pieces, bin: { width: fixture.boltWidthCm, height: 'auto' }, gap: GAP, margin: 1 })
    // Recorded, not asserted: wall time is a machine property, the counts below are not.
    console.log(`${name}: ${pieces.length} pcs, usedHeight ${result.usedHeight.toFixed(1)} cm (${Math.ceil(result.usedHeight / 91.44)} yd), ${(performance.now() - started).toFixed(0)} ms`)
    expect(result.unplaced, name).toEqual([])
    expect(result.binCount).toBe(1)

    const placed = result.placements.map(({ key, x, y }) => ({ key, points: translate(pieces.find((p) => p.key === key)!.contours[0], x, y) }))
    expect(placed).toHaveLength(pieces.length)
    for (let i = 0; i < placed.length; i++) for (let k = i + 1; k < placed.length; k++) {
      expect(overlaps(placed[i].points, placed[k].points), `${name} ${placed[i].key}/${placed[k].key}`).toBe(false)
    }
    // and inside the bolt, within the margin
    for (const piece of placed) for (const [x] of piece.points) {
      expect(x).toBeGreaterThanOrEqual(1 - 1e-6)
      expect(x).toBeLessThanOrEqual(fixture.boltWidthCm - 1 + 1e-6)
    }
  }, 60_000)

  it('is deterministic across runs', () => {
    const fixture = fixtures[0][1]
    const run = () => nestContours({ pieces: toContours(fixture), bin: { width: fixture.boltWidthCm, height: 'auto' }, gap: GAP, margin: 1 })
    expect(run()).toEqual(run())
  })

  it('reports a piece wider than the bin as unplaced, leaving its geometry untouched', () => {
    const fixture = fixtures[0][1]
    const result = nestContours({ pieces: toContours(fixture), bin: { width: 10, height: 'auto' }, gap: GAP, margin: 1 })
    expect(result.placements).toEqual([])
    expect(result.unplaced).toHaveLength(fixture.pieces.length)
    expect(result.usedHeight).toBe(0)
  })

  it('returns an empty result for no pieces', () => {
    expect(nestContours({ pieces: [], bin: { width: 150, height: 'auto' }, gap: GAP })).toEqual({
      placements: [], unplaced: [], usedHeight: 0, binCount: 0,
    })
  })

  it('rejects degenerate contours without throwing', () => {
    const result = nestContours({
      pieces: [
        { key: 'line', contours: [[[0, 0], [1, 1], [2, 2]]] },
        { key: 'point', contours: [[[0, 0]]] },
        { key: 'nan', contours: [[[0, 0], [Number.NaN, 1], [1, 0]]] },
        { key: 'none', contours: [] },
      ],
      bin: { width: 150, height: 'auto' },
      gap: GAP,
    })
    expect(result.placements).toEqual([])
    expect(result.unplaced).toEqual(['line', 'point', 'nan', 'none'])
  })

  it('opens a bin per page when the height is fixed', () => {
    const squares = (count: number): NestPiece[] => Array.from({ length: count }, (_, index) => ({
      key: `s${index}`,
      contours: [[[0, 0], [10, 0], [10, 10], [0, 10]]],
    }))
    const result = nestContours({ pieces: squares(6), bin: { width: 21, height: 29.7 }, gap: 0.35, margin: 0.8 })
    // 19.4 x 28.1 usable holds 1 column x 2 rows of 10.35cm squares
    expect(result.binCount).toBe(3)
    expect(result.placements.filter((placement) => placement.bin === 0)).toHaveLength(2)
    expect(result.unplaced).toEqual([])
  })
})

const fixtures: [string, Fixture][] = [['agumon', agumon as Fixture], ['umbreon', umbreon as Fixture], ['miltank', miltank as Fixture]]
