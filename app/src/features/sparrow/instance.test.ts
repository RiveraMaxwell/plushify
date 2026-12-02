import { describe, expect, it } from 'vitest'
import { fromSparrowSolution, initialStripWidth, rejectsInstance, toSparrowInstance, type Piece2D } from './instance'
import type { SparrowSolution } from './sparrowClient'

describe('Sparrow geometry mapping', () => {
  it('preserves keys and coordinates while carrying a 90-degree rotation into geometry', () => {
    const pieces: Piece2D[] = [{ key: '7:0', points: [[0, 0], [4, 0], [4, 2], [0, 2]], loops: [[[0, 0], [4, 0], [4, 2], [0, 2]]] }]
    const solution: SparrowSolution = {
      strip_width: 20,
      layout: { container_id: 0, density: 1, placed_items: [{ item_id: 0, transformation: { rotation: 90, translation: [3, 5] } }] },
      run_time_sec: 0,
    }
    const result = fromSparrowSolution(solution, pieces)
    expect(result.placements).toEqual([{ key: '7:0', x: 5, y: 3, bin: 0 }])
    expect(result.missing).toEqual([])
    result.pieces[0].points.forEach((point, index) => point.forEach((coordinate, axis) => {
      // θ = 90°: [x·cosθ + y·sinθ, y·cosθ − x·sinθ] = [y, −x], the sheet point being the
      // transpose of the engine's. The opposite sign ([−y, x]) is the bug `_scratch/pp-compare.mts`
      // catches: it agrees at 0°/180° and mirrors the footprint at 90°/270°, which produced 18
      // overlapping pairs on miltank. `toSparrowInstance` (below) still sends [y, x].
      expect(coordinate).toBeCloseTo([[0, 0], [0, -4], [2, -4], [2, 0]][index][axis], 10)
    }))
    const input = JSON.parse(toSparrowInstance(pieces, 20))
    expect(input.items[0].shape.data).toEqual([[0, 0], [0, 4], [2, 4], [2, 0]])
  })

  // Regression for the wasm trap in checklist item 2, "Offset resulted in an empty polygon". The
  // engine builds its own initial strip at `total_area / strip_height` and deflates it by
  // `separation / 2` per side; two small pieces on a tall strip leave nothing to deflate. Captured
  // from grovyle's fourth fabric: 2 × 26.6 cm² on a 148 cm strip.
  describe('rejects the geometry jagua-rs would panic on', () => {
    const square = (areaCm2: number): Piece2D => {
      const side = Math.sqrt(areaCm2)
      return { key: 'p', points: [[0, 0], [side, 0], [side, side], [0, side]] }
    }

    it('computes the strip width the engine will derive', () => {
      // 2 × 26.596 cm² over 148 cm = 0.3595 cm. jagua-rs 0.8.3 `spp/io/import.rs:49`.
      expect(initialStripWidth([square(26.5962225), square(26.5962225)], 148)).toBeCloseTo(0.3594, 4)
    })

    it('rejects the captured grovyle yard instance and accepts a dense one', () => {
      const grovyleFabric4 = [square(26.5962225), square(26.5962225)]
      // 0.3595 cm initial width against a 0.5 cm separation: the deflate erases the container.
      expect(rejectsInstance(grovyleFabric4, 148, 0.5)).toBe(true)
      // The same area on a short strip survives, and so does a dense sheet on a tall one.
      expect(rejectsInstance(grovyleFabric4, 4, 0.5)).toBe(false)
      expect(rejectsInstance(Array.from({ length: 20 }, () => square(400)), 148, 0.5)).toBe(false)
    })

    it('treats a non-positive strip height as unusable rather than dividing by it', () => {
      expect(initialStripWidth([square(10)], 0)).toBe(0)
      expect(rejectsInstance([square(10)], 0, 0.5)).toBe(true)
    })
  })
})
