import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProductionDocument } from './printLayout'
import { DEFAULT_ADVANCED_PRINT_SETTINGS } from '../../types/project'

const { runSparrow } = vi.hoisted(() => ({ runSparrow: vi.fn() }))
vi.mock('../sparrow/sparrowClient', () => ({ runSparrow }))
vi.mock('../sparrow/persist', () => ({ readSparrowCache: vi.fn(async () => undefined), sparrowCacheKey: vi.fn(() => 'test'), writeSparrowCache: vi.fn(async () => {}) }))

import { createFullPatternLayout, createPrePrintLayout, createSparrowPrintLayout } from './printLayout'

function project(): ProductionDocument {
  return {
    name: 'Pre-print test',
    sourceMesh: {
      model: {
        vertices: [[0, 0, 0], [1, 0, 0], [1, 1, 1], [0, 1, 1]],
        uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
        faces: [
          { vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 3 },
          { vertices: [0, 2, 3], uvs: [0, 2, 3], pieceId: 0, seamMask: 6 },
        ],
        originalSize: [1, 1, 1],
      },
      coordinateFrame: { right: [1, 0, 0], up: [0, 1, 0], front: [0, 0, 1] },
      modelToPhysicalScale: 10,
    },
    pieceSet: { pieces: [{ id: 0, displayId: 1, name: 'Body', faceIds: [0, 1], colorId: 'main', rotation: 0 }] },
    materialPlan: { fabrics: [{ id: 'main', name: 'Main', value: '#c55' }] },
    productionProfile: { allowanceMm: 10, paper: 'A4' },
  }
}

describe('pre-print layout', () => {
  beforeEach(() => runSparrow.mockReset())
  
  it('uses temporary settings for Sparrow and never changes the source project', async () => {
    const source = project()
    const original = structuredClone(source.productionProfile)
    runSparrow.mockResolvedValue({ strip_width: 10, layout: { container_id: 0, density: 1, placed_items: [{ item_id: 0, transformation: { rotation: 0, translation: [0, 0] } }] }, run_time_sec: 0 })
    const layout = await createPrePrintLayout(source, { paper: 'A3', allowanceMm: 20, marginMm: 12, tileOverlapMm: 9 })
    expect(runSparrow).toHaveBeenCalledOnce()
    expect(source.productionProfile).toEqual(original)
    expect(layout.pages).toHaveLength(1)
    const instance = JSON.parse(runSparrow.mock.calls[0][0] as string)
    // Narrowest legal block: wide enough for the widest piece (one page here), not the old fixed
    // 10 pages. A wider strip is empty paper the engine still reasons about, and it pays for it in
    // rows — grovyle 40 pages at 10 wide vs 30 at its 3 (see `sparrow-adoption-plan.md` §3.4).
    expect(instance.strip_height).toBeCloseTo(27.3)
    expect(instance.strip_height).toBeLessThan(10 * (29.7 - 2.4))
    expect(runSparrow.mock.calls[0][1]).toMatchObject({ clearance: 0.35, preset: 'standard' })
  })
  
  it('retries a failed narrow construction at the proven 10-page block width', async () => {
    runSparrow
      .mockRejectedValueOnce(new Error('No valid initial placement could be constructed for item 2. Review the part size, allowed rotations, material width, and clearance.'))
      .mockResolvedValueOnce({ strip_width: 10, layout: { container_id: 0, density: 1, placed_items: [{ item_id: 0, transformation: { rotation: 0, translation: [0, 0] } }] }, run_time_sec: 0 })

    const layout = await createPrePrintLayout(project(), { paper: 'A4', allowanceMm: 10, marginMm: 8, tileOverlapMm: 6 })

    expect(runSparrow).toHaveBeenCalledTimes(2)
    expect(JSON.parse(runSparrow.mock.calls[0][0] as string).strip_height).toBeCloseTo(19.4)
    expect(JSON.parse(runSparrow.mock.calls[1][0] as string).strip_height).toBeCloseTo(194)
    expect(layout.blockColumns).toBe(10)
    expect(layout.pages).toHaveLength(1)
  })

  it('does not retry unrelated Sparrow errors at a wider block', async () => {
    runSparrow.mockRejectedValueOnce(new Error('worker crashed'))
    await expect(createPrePrintLayout(project(), { paper: 'A4', allowanceMm: 10, marginMm: 8, tileOverlapMm: 6 }))
      .rejects.toThrow('worker crashed')
    expect(runSparrow).toHaveBeenCalledOnce()
  })

  it('rejects invalid temporary page margins before invoking Sparrow', async () => {
    await expect(createPrePrintLayout(project(), { paper: 'A4', allowanceMm: 10, marginMm: 110, tileOverlapMm: 6 }))
      .rejects.toThrow('Page margin leaves no usable paper width.')
    expect(runSparrow).not.toHaveBeenCalled()
  })
  
  it('production adapter forwards the project settings instead of hardcoding them', async () => {
    const source = project()
    // Margin travels from the profile into the strip, so a project-wide page margin can never be
    // silently overridden by the adapter's own defaults (the bug this would otherwise be).
    source.productionProfile = { ...source.productionProfile, advanced: { ...DEFAULT_ADVANCED_PRINT_SETTINGS, marginMm: 20 } }
    runSparrow.mockResolvedValue({ strip_width: 10, layout: { container_id: 0, density: 1, placed_items: [{ item_id: 0, transformation: { rotation: 0, translation: [0, 0] } }] }, run_time_sec: 0 })
    await createSparrowPrintLayout(source, 'A4')
    const instance = JSON.parse(runSparrow.mock.calls[0][0] as string)
    expect(instance.strip_height).toBeCloseTo(21 - 4)
  })

  it('widens the Sparrow strip so oversized patterns can be nested then tiled across pages', async () => {
    const source = project()
    source.sourceMesh.modelToPhysicalScale = 30
    runSparrow.mockResolvedValue({ strip_width: 10, layout: { container_id: 0, density: 1, placed_items: [{ item_id: 0, transformation: { rotation: 0, translation: [0, 0] } }] }, run_time_sec: 0 })
    await createPrePrintLayout(source, { paper: 'A4', allowanceMm: 10, marginMm: 8, tileOverlapMm: 6 })
    const instance = JSON.parse(runSparrow.mock.calls[0][0] as string)
    // At modelToPhysicalScale=30 the piece is wider than A4's usable width (~19.4 cm), so the
    // strip height must accommodate the piece width so Sparrow can nest it before the page tiles it.
    expect(instance.strip_height).toBeGreaterThan(19.4)
  })
  
  it('rotates seam marks by Sparrow placement rotation so they stay at the seam junctions', async () => {
    // Two 10 cm square pieces (each made of two right-triangle faces) sharing the
    // edge (1,0)-(1,1) in UV space. Piece 0 is on the left, piece 1 on the right.
    // The shared edge is a seam for both pieces, so each piece's seam loop has one
    // junction vertex there and each gets one seam mark. Piece 0 is placed by Sparrow
    // unrotated; piece 1 is placed at 90 degrees. Without the fix, piece 1's seam mark
    // stays at its unrotated local position relative to the cut outline instead of
    // following the outline's rotation around the piece origin.
    const source: ProductionDocument = {
      name: 'Seam mark rotation test',
      sourceMesh: {
        model: {
          vertices: [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[2,0,0],[2,1,0]],
          uvs: [[0,0],[1,0],[1,1],[0,1],[2,0],[2,1]],
          faces: [
            // Piece 0: square (0,0)-(1,1), seams on all 4 edges (clockwise loop)
            { vertices: [0,1,2] as [number,number,number], uvs: [0,1,2] as [number,number,number], pieceId: 0, seamMask: 3 },
            { vertices: [0,2,3] as [number,number,number], uvs: [0,2,3] as [number,number,number], pieceId: 0, seamMask: 6 },
            // Piece 1: square (1,0)-(2,1), seams on all 4 edges (clockwise loop)
            { vertices: [1,4,5] as [number,number,number], uvs: [1,4,5] as [number,number,number], pieceId: 1, seamMask: 3 },
            { vertices: [1,5,2] as [number,number,number], uvs: [1,5,2] as [number,number,number], pieceId: 1, seamMask: 6 },
          ],
          originalSize: [1,1,1] as [number,number,number],
        },
        coordinateFrame: { right: [1,0,0] as [number,number,number], up: [0,1,0] as [number,number,number], front: [0,0,1] as [number,number,number] },
        modelToPhysicalScale: 10,
      },
      pieceSet: { pieces: [{ id: 0, displayId: 1, name: 'Left', faceIds: [0,1], colorId: 'main', rotation: 0 }, { id: 1, displayId: 2, name: 'Right', faceIds: [2,3], colorId: 'main', rotation: 0 }] },
      materialPlan: { fabrics: [{ id: 'main', name: 'Main', value: '#c55' }] },
      productionProfile: { allowanceMm: 10, paper: 'A4' },
    }
    runSparrow.mockResolvedValue({
      strip_width: 10,
      layout: {
        container_id: 0, density: 1,
        placed_items: [
          { item_id: 0, transformation: { rotation: 0, reflection_axes: [], reflected: false, translation: [0,0] } },
          { item_id: 1, transformation: { rotation: 90, reflection_axes: [], reflected: false, translation: [0,12] } },
        ],
      },
      run_time_sec: 0,
    })
    const layout = await createPrePrintLayout(source, { paper: 'A4', allowanceMm: 10, marginMm: 8, tileOverlapMm: 6 })
    // One page: the block is now the narrowest legal width (19.4 cm here) instead of 10 pages, so
    // there is no second column for the rotated piece to straddle into. The seam-mark assertions
    // below are what this test exists for, and they are page-count independent.
    expect(layout.pages).toHaveLength(1)
    expect(layout.blockColumns).toBe(1)
    const byDisplayId = new Map(layout.pieces.map((p) => [p.displayId, p]))
    const p0 = byDisplayId.get(1)!
    const p1 = byDisplayId.get(2)!
    // Piece 0 (displayId 1): unrotated (rotation 0). Its allowance-built 12 cm square bounds span
    // [0,12]×[0,12], and seam marks stay in that local frame — no rotation, no min-corner shift.
    expect(p0.seamMarks).toHaveLength(3)
    expect(p0.seamMarks[1]).toMatchObject({ x: 11, y: 1 })
    expect(p0.seamMarks[1].tickX1).toBeCloseTo(10.2929, 2)
    expect(p0.seamMarks[1].tickY1).toBeCloseTo(1.7071, 2)
    // Piece 1 (displayId 2): rotated 90° counterclockwise by Sparrow around its local origin (0,0).
    // The cut outline swings to [0,12]×[-12,0], so the layout shifts outline + seam paths by the
    // rotated min corner (0, -(-12)). Seam marks must take the same rotation AND the same shift or
    // they drift off their seam junctions (regression: marks kept the unshifted turn, x ≤ 0).
    expect(p1.seamMarks).toHaveLength(3)
    expect(p1.seamMarks[0].x).toBeCloseTo(11, 2)
    expect(p1.seamMarks[0].y).toBeCloseTo(11, 2)
    expect(p1.seamMarks[0].tickX1).toBeCloseTo(10.2929, 2)
    expect(p1.seamMarks[0].tickY1).toBeCloseTo(10.2929, 2)
    expect(p1.seamMarks[1].x).toBeCloseTo(1, 2)
    expect(p1.seamMarks[1].y).toBeCloseTo(11, 2)
    expect(p1.seamMarks[1].tickX1).toBeCloseTo(1.7071, 2)
    expect(p1.seamMarks[1].tickY1).toBeCloseTo(10.2929, 2)
    // The property the coordinates are only a snapshot of: every mark lands exactly ON its piece's
    // seam path (a seam junction), and inside the shifted [0,12]×[0,12] frame — never off the outline.
    const distanceToPolyline = (px: number, py: number, path: string) => {
      const points = [...path.matchAll(/[ML]\s*(-?[\d.]+)[ ,]+(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])])
      let best = Infinity
      for (let i = 0; i < points.length; i++) {
        const [ax, ay] = points[i], [bx, by] = points[(i + 1) % points.length]
        const dx = bx - ax, dy = by - ay, length = dx * dx + dy * dy
        const t = length ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length)) : 0
        best = Math.min(best, Math.hypot(px - (ax + t * dx), py - (ay + t * dy)))
      }
      return best
    }
    for (const mark of p1.seamMarks) {
      expect(Math.min(...p1.seamPaths.map((seam) => distanceToPolyline(mark.x, mark.y, seam)))).toBeCloseTo(0, 3)
    }
    expect(p1.seamMarks.every((m) => m.x >= 0 && m.y >= 0 && m.x <= p1.width && m.y <= p1.height)).toBe(true)
  })

  it('keeps the label anchor inside an asymmetric piece after Sparrow rotates it', async () => {
    // A right triangle, so the inscribed-circle anchor is nowhere near the bounding-box centre: an
    // unrotated anchor is far enough outside the rotated outline that the test cannot pass by luck.
    const source = project()
    source.sourceMesh.model.uvs = [[0, 0], [2, 0], [0, 1]]
    source.sourceMesh.model.vertices = [[0, 0, 0], [2, 0, 0], [0, 1, 0]]
    source.sourceMesh.model.faces = [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 }]
    source.pieceSet.pieces[0] = { ...source.pieceSet.pieces[0], faceIds: [0] }
    runSparrow.mockResolvedValue({
      strip_width: 10,
      layout: { container_id: 0, density: 1, placed_items: [{ item_id: 0, transformation: { rotation: 90, reflection_axes: [], reflected: false, translation: [0, 0] } }] },
      run_time_sec: 0,
    })

    const layout = await createPrePrintLayout(source, { paper: 'A4', allowanceMm: 10, marginMm: 8, tileOverlapMm: 6 })
    const piece = layout.pieces[0]
    // The unrotated anchor, in the frame the piece is built in (allowance 10 matches the call above).
    const originalAnchor = createFullPatternLayout({ ...source, productionProfile: { ...source.productionProfile, allowanceMm: 10 } }).placements[0].piece.labelAnchor
    // The anchor must travel with the piece: leaving it unrotated parks the label on a spot the
    // rotated outline no longer covers, which is what put labels outside their pieces.
    expect(piece.labelAnchor).not.toEqual(originalAnchor)
    const polygon = [...piece.cutPaths[0].matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((match) => [Number(match[1]), Number(match[2])])
    const [x, y] = piece.labelAnchor
    // Ray cast against the drawn cut outline — the same frame `labelTransform` renders into.
    let inside = false
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [xi, yi] = polygon[i], [xj, yj] = polygon[j]
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
    }
    expect(inside).toBe(true)
  })
})