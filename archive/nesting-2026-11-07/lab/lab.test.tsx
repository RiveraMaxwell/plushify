/**
 * The lab's load-bearing pieces: the page-slicing seam math, the vendored SVGnest core, one
 * end-to-end pass over a real (tiny) document, and the Run button that drives it.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { sliceBlock, printContext, PRINT_GAP_CM } from './arms'
import { auditLayout } from './audit'
import { LabWorkspace, mmss } from './LabWorkspace'
import { toPiece2D } from './pieces'
import { boltSvg, labelSize, pagesSvg } from './render'
import { BASELINE_TUNING, runLab, runSvgNestStackPrint, toProductionDocument, toSparrowInstance, fromSparrowSolution } from './runLab'
import type { SparrowSolution } from '../print/sparrowClient'
import { fixtureNames, fixtureSource, type LabSource } from './sources'
import { nestWithSvgNest } from './svgnest/engine'
import type { Piece2D } from './types'
import type { ProductionDocument } from '../print/printLayout'
import type { PrintPiece } from '../print/printLayout'
import type { StudioDocument } from '../../types/project'

// The workspace nests with SVGnest by default and jsdom has no `Worker`, so the page is driven
// through the engine the worker would run. `nestWithSvgNest` itself is not touched by the mock.
vi.mock('./svgnestClient', async () => {
  const engine = await import('./svgnest/engine')
  type Options = Parameters<typeof engine.nestWithSvgNest>[1]
  return {
    // jsdom has no `Worker`, so the real client's fallback is the serial pass; the mock mirrors it.
    nestSvgNestPooled: async (pieces: Piece2D[], options: Options) => ({
      result: engine.nestWithSvgNest(pieces, options),
      pool: { workers: 0, pairs: 0, fromDisk: 0, computed: 0, failed: 0, ms: 0 },
    }),
    stopSvgNest: () => {},
  }
})

// The button's own effect, so the test can see it fire: jsdom has no IndexedDB, so the real
// `clearPairCache` is a no-op there and could not be observed.
const cleared = vi.fn()
vi.mock('./svgnest/persist', () => ({ clearPairCache: () => { cleared(); return Promise.resolve() } }))

// jsdom has no WebAssembly, so the sparrow arm is driven through a stand-in solver: it reads the
// instance JSON the arm built and row-packs it along the strip's growth axis, `clearance` apart —
// enough for the arm's mapping, its audit and its page slicing to be judged end to end. The engine
// itself is what the bridge crate's Rust tests cover; the comparison protocol measures the real one.
vi.mock('../print/sparrowClient', () => ({
  runSparrow: async (input: string, options: { clearance: number }) => {
    const instance = JSON.parse(input) as { items: { id: number; demand: number; shape: { data: [number, number][] } }[] }
    const placed_items: { item_id: number; transformation: { rotation: number; translation: [number, number] } }[] = []
    let along = 0
    for (const item of instance.items) {
      const xs = item.shape.data.map(([x]) => x)
      const width = Math.max(...xs) - Math.min(...xs)
      for (let copy = 0; copy < item.demand; copy++) {
        placed_items.push({ item_id: item.id, transformation: { rotation: 0, translation: [along, 0] } })
        along += width + options.clearance
      }
    }
    return { strip_width: along, layout: { container_id: 0, density: 0.5, placed_items }, run_time_sec: 0 }
  },
  stopSparrow: () => {},
}))

// L2: an in-memory stand-in for the IndexedDB store, so the hit path is exercised without a browser.
// jsdom has no IndexedDB, so the real `sparrow/persist.ts` could only ever miss. The key is the
// inputs verbatim rather than hashed — this test is about the hit, not about the hash.
const sparrowStore = vi.hoisted(() => new Map<string, SparrowSolution>())
vi.mock('../print/sparrow/persist', () => ({
  SPARROW_CACHE_VERSION: 1,
  sparrowCacheKey: (instance: string, options: { seconds: number; seed: string; clearance: number; preset: string }) =>
    `${instance}|${options.seconds}|${options.seed}|${options.clearance}|${options.preset}`,
  readSparrowCache: async (key: string) => sparrowStore.get(key) ?? null,
  writeSparrowCache: async (key: string, solution: SparrowSolution) => { sparrowStore.set(key, solution) },
  clearSparrowCache: async () => { sparrowStore.clear() },
}))

const square = (key: string, size: number, at = 0): Piece2D => ({
  key,
  points: [[at, at], [at + size, at], [at + size, at + size], [at, at + size]],
})

/** Same shape as the print tests' fixture: one 10 cm piece, printed once plus its mirror. */
function project(): ProductionDocument {
  return {
    name: 'Lab test',
    sourceMesh: {
      model: {
        vertices: [[0, 0, 0], [1, 0, 0], [1, 1, 1], [0, 1, 1]] as [number, number, number][],
        uvs: [[0, 0], [1, 0], [1, 1], [0, 1]] as [number, number][],
        faces: [
          { vertices: [0, 1, 2] as [number, number, number], uvs: [0, 1, 2] as [number, number, number], pieceId: 0, seamMask: 3 },
          { vertices: [0, 2, 3] as [number, number, number], uvs: [0, 2, 3] as [number, number, number], pieceId: 0, seamMask: 6 },
        ],
        originalSize: [1, 1, 1] as [number, number, number],
      },
      coordinateFrame: { right: [1, 0, 0], up: [0, 1, 0], front: [0, 0, 1] },
      modelToPhysicalScale: 10,
    },
    pieceSet: { pieces: [
      { id: 0, displayId: 1, name: 'Body', faceIds: [0, 1], colorId: 'main', rotation: 0 },
      { id: 1, displayId: 2, name: 'Body mirror', faceIds: [], colorId: 'main', templateId: 0, mirrored: true, rotation: 0 },
    ] },
    materialPlan: { fabrics: [{ id: 'main', name: 'Main', value: '#c55' }] },
    productionProfile: { allowanceMm: 10, paper: 'A4' },
  }
}

describe('nesting lab', () => {
  /** Two fabrics — what `primarina` really looks like (3 fabrics, 14 templates): the yard arms pack one. */
  function twoFabrics(): ProductionDocument {
    return { ...project(),
      pieceSet: { pieces: [...project().pieceSet.pieces,
        { id: 2, displayId: 3, name: 'Trim', faceIds: [0, 1], colorId: 'trim', rotation: 0 }] },
      materialPlan: { fabrics: [{ id: 'main', name: 'Main', value: '#c55' }, { id: 'trim', name: 'Trim', value: '#5cc' }] } }
  }
  // L2's store is a module-level Map, so a sparrow run in one test would otherwise serve the next.
  beforeEach(() => sparrowStore.clear())
  it('slices a block placement into one copy per page it touches, and counts the seam', () => {
    const sheet = { columns: 2, usableWidth: 10, usableHeight: 10, margin: 1, overlap: 0, usedHeight: 10 }
    const sliced = sliceBlock([{ key: 'a', x: 8, y: 1 }], [square('a', 4)], sheet)
    expect(sliced.cells).toBe(2)
    expect(sliced.cut).toBe(1)
    expect(sliced.placements.map((placement) => placement.bin).sort()).toEqual([0, 1])
    // Page-local: sheet x 8 + margin 1, on the second page that is one page-step (10 cm) back.
    expect(sliced.placements.find((placement) => placement.bin === 1)!.x).toBeCloseTo(-1, 5)
  })

  it('packs two squares with the vendored SVGnest core', () => {
    const result = nestWithSvgNest([square('a', 20), square('b', 20)], { binWidth: 50, binHeight: 50, gap: 0.5 })
    expect(result.unplaced).toEqual([])
    expect(result.binCount).toBe(1)
    expect(result.placements.map((placement) => placement.key).sort()).toEqual(['a', 'b'])
  })

  // A bolt is 148 cm of usable width whatever happens and the length is what gets paid for, so the
  // size arm asks the packer to compress the length. Upstream's default weighs width 2×: on grovyle's
  // 2-yard bin it uses 50 % of that width and 87 % of the length, leaving the right of the bolt empty.
  it('compresses the bolt length instead of its width under gravity: length', () => {
    const pieces = ['a', 'b', 'c', 'd'].map((key) => square(key, 20))
    const bin = { binWidth: 148, binHeight: 2 * 91.44 - 2, gap: 0.5 }
    const extents = (gravity?: 'length') => {
      const { placements } = nestWithSvgNest(pieces, { ...bin, gravity })
      const xs = placements.map((placement) => placement.x), ys = placements.map((placement) => placement.y)
      return { width: Math.max(...xs) - Math.min(...xs) + 20, height: Math.max(...ys) - Math.min(...ys) + 20 }
    }
    const upstream = extents()
    expect(upstream.width).toBeLessThan(30)
    expect(upstream.height).toBeGreaterThan(70)
    const vertical = extents('length')
    expect(vertical.width).toBeGreaterThan(70)
    expect(vertical.height).toBeLessThan(30)
  })

  // There is one SVGnest implementation now (`app/docs/svgnest-speed-report.md` §3.3/§3.4): the pool
  // always runs, so a run holds one SVGnest row per table and no serial twin. jsdom has no `Worker`,
  // so the mock's transport is the serial pass — `pool.test.ts` checks the pool.
  it('runs the pooled SVGnest as the only SVGnest, with the same nest either way', async () => {
    const run = await runLab(project(), { fabricId: 'main', paper: 'A4', columns: 4, svgNest: true, sparrow: true }, () => {}, () => {})
    expect(run.size.map((arm) => arm.arm)).toEqual(['original', 'contour', 'svgnest-pool', 'sparrow'])
    expect(run.print.map((arm) => arm.arm)).toEqual(['original', 'contour', 'svgnest-stack-4', 'sparrow'])
    // The pool is a cache warmer, so the arm's numbers are the serial pass's, and its note says so.
    const pooled = run.size[2]
    expect(pooled.yards).toBeGreaterThan(0)
    expect(pooled.note).toContain('pool 0w ×')
    expect(pooled.note).not.toContain('serial')
    // The block arm reports the block it built and what the pool paid for it.
    const block = run.print[2]
    expect(block.note).toContain('block 78 ×')
    expect(block.note).toContain('pool 0w ×')
    expect(block.missing).toBe(0)
    expect(block.tiled).toBe(0)
    // §6/§7's `height: 'auto'` is the arm's growth — the height is an output, searched from the area
    // floor one row at a time — and it may not drop a piece to buy its page count.
    expect(block.note).toContain('auto height')
    expect(block.pages).toBeGreaterThan(0)
  })

  // The Run selector: yards, pages, or both. There is no "none" — the selector's three values each
  // name at least one half, and a skipped half leaves its table (and its panels) out entirely.
  it('runs only the half the scope names, and both by default', async () => {
    const both = await runLab(project(), { fabricId: 'main', paper: 'A4', columns: 4, svgNest: false }, () => {}, () => {})
    expect(both.size.map((arm) => arm.arm)).toEqual(['original', 'contour'])
    expect(both.print.map((arm) => arm.arm)).toEqual(['original', 'contour'])

    const yards = await runLab(project(), { fabricId: 'main', paper: 'A4', columns: 4, svgNest: false, scope: 'size' }, () => {}, () => {})
    expect(yards.size.map((arm) => arm.arm)).toEqual(['original', 'contour'])
    expect(yards.print).toEqual([])

    const pages = await runLab(project(), { fabricId: 'main', paper: 'A4', columns: 4, svgNest: false, scope: 'print' }, () => {}, () => {})
    expect(pages.size).toEqual([])
    expect(pages.print.map((arm) => arm.arm)).toEqual(['original', 'contour'])
  })

  // "Clean cache & re-run" is how a cold SVGnest pass is seen without a reload: it drops both halves
  // of the cache (IndexedDB and the engine's in-process line) and then runs the same comparison.
  it('clears both caches and re-runs when Clean cache is pressed', async () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    cleanup()
    render(<LabWorkspace sources={[{ id: 'lab-test', name: 'Lab test', load: async () => project() }]} />)
    // The run is a real async pipeline over jsdom, and under a loaded suite it lands anywhere from
    // ~0.3 s to ~4.5 s — a fixed sleep either races it or wastes the budget. Poll for the Run button
    // coming back instead: that is the run being over, which is what the assertions below need.
    const settle = async () => {
      for (let spent = 0; screen.queryByRole('button', { name: 'Running…' }) && spent < 8000; spent += 50) {
        await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)) })
      }
      expect(screen.getByRole('button', { name: 'Run comparison' })).toBeTruthy()
    }
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Run comparison' }))
    })
    await settle()
    const before = screen.getAllByRole('rowheader').map((node) => node.textContent)
    expect(before).toEqual(expect.arrayContaining(['original', 'contour']))

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Clean cache/ }))
    })
    await settle()
    expect(cleared).toHaveBeenCalledTimes(1)
    // The engine's own line is gone too, so the second pass recomputed rather than read it back,
    // and the same comparison is on screen again.
    expect(screen.getAllByRole('rowheader').map((node) => node.textContent)).toEqual(before)
    // Leave the DOM as it was found: the next test renders its own workspace.
    cleanup()
  }, 20_000)

  // L2 (`sparrow-speed-plan.md` §4): a re-run of an unchanged document reads the layout back instead
  // of paying for it again, and the rows it produces are the ones the cold run produced. The second
  // half is the plan's quality gate — a cache that serves a different layout is a bug, not a win.
  it('reads a solved layout back on a re-run, with the same yards, pages and cut', async () => {
    const settings = { fabricId: 'main', paper: 'A4', columns: 4, svgNest: false, sparrow: true } as const
    const cold = await runLab(project(), settings, () => {}, () => {})
    expect(cold.size[2].note).not.toMatch(/cached/)
    expect(cold.print[2].note).not.toMatch(/cached/)

    const warm = await runLab(project(), settings, () => {}, () => {})
    // Both arms hit, and the cell says so while still reporting the engine's own cost.
    expect(warm.size[2].note).toMatch(/\(cached\)/)
    expect(warm.print[2].note).toMatch(/\(cached\)/)
    expect(warm.size[2].note).toMatch(/solved in 0 s/)
    // The rows are the cold rows: same yards, same pages, same seams, same audit, same placements.
    expect(warm.size[2].yards).toBe(cold.size[2].yards)
    expect(warm.size[2].placements).toEqual(cold.size[2].placements)
    expect(warm.size[2].audit).toEqual(cold.size[2].audit)
    expect(warm.print[2].pages).toBe(cold.print[2].pages)
    expect(warm.print[2].cut).toBe(cold.print[2].cut)
    expect(warm.print[2].pageRows).toEqual(cold.print[2].pageRows)
    // `(cached)` + `solved in 0 s` above are the cheapness proof. The stand-in solver is instant, so
    // comparing warm/cold wall clock here measures timer noise, not the cache (flaked at 0.45 vs 1.26 ms).
  })

  // What the cache must not do: a changed input is a different solve, so it has to miss. The fabric
  // label is not in the key — only the instance is — so picking the other fabric of one document
  // misses (different geometry) and coming back to the first hits.
  it('keys by the geometry, not by the fabric label', async () => {
    const base = { paper: 'A4', columns: 4, svgNest: false, sparrow: true } as const
    const doc = twoFabrics()
    await runLab(doc, { ...base, fabricId: 'main' }, () => {}, () => {})
    const trim = await runLab(doc, { ...base, fabricId: 'trim' }, () => {}, () => {})
    expect(trim.size[2].note).not.toMatch(/cached/)
    const again = await runLab(doc, { ...base, fabricId: 'main' }, () => {}, () => {})
    expect(again.size[2].note).toMatch(/\(cached\)/)
  })

  // The paper moves the block's strip height, so the print instance changes and the print arm has to
  // pay again even though the yard arm's instance is untouched.
  it('misses the print arm when the columns move the block, and still hits the yard arm', async () => {
    const base = { fabricId: 'main', paper: 'A4', svgNest: false, sparrow: true } as const
    await runLab(project(), { ...base, columns: 4 }, () => {}, () => {})
    const wider = await runLab(project(), { ...base, columns: 8 }, () => {}, () => {})
    expect(wider.print[2].note).not.toMatch(/cached/)
    expect(wider.size[2].note).toMatch(/\(cached\)/)
  })

  // Sparrow's instance JSON is the contract with the pinned bridge (jagua-rs 0.8.3's
  // `ExtSPInstance`): free 90° steps (§16 measured that against nap-locked at −21 pages / −1 yard
  // with zero audit regressions, so the A/B is over and rotation is always on), one item per piece,
  // and separation carried by the bridge's `clearance` argument rather than the JSON.
  it('asks sparrow for a 90°-step strip at the lab policy', () => {
    const instance = JSON.parse(toSparrowInstance([square('a', 20), square('b', 10)], 148))
    expect(instance.strip_height).toBe(148)
    expect(instance.items.map((item: { id: number; demand: number; allowed_orientations: number[]; min_quality: null }) =>
      [item.id, item.demand, item.allowed_orientations, item.min_quality])).toEqual([[0, 1, [0, 90, 180, 270], null], [1, 1, [0, 90, 180, 270], null]])
    expect(instance.items[0].shape).toEqual({ type: 'simple_polygon', data: square('a', 20).points.map(([x, y]) => [y, x]) })
  })

  // §18: the A/B is over, so there is one sparrow arm and it rotates. The arm list is the guard —
  // if a second arm ever comes back, this is the test that says so.
  it('runs one sparrow arm, with rotation allowed', async () => {
    const run = await runLab(project(), { fabricId: 'main', paper: 'A4', columns: 4, svgNest: false, sparrow: true }, () => {}, () => {})
    expect(run.size.map((arm) => arm.arm)).toEqual(['original', 'contour', 'sparrow'])
    expect(run.print.map((arm) => arm.arm)).toEqual(['original', 'contour', 'sparrow'])
    // A rotated layout answers to the same audit as every other arm.
    const sparrow = run.size[2]
    expect(sparrow.audit.overlaps).toBe(0)
    expect(sparrow.audit.missing).toEqual([])
    expect(sparrow.audit.gapViolations).toBe(0)
  })

  // The rotation bake is the correctness core of the A/B. `Placement` carries no rotation, so the
  // rotation has to live in the geometry — but the *translation* must stay in the placement, because
  // `auditLayout`, `sliceBlock` and the lab's previews all compute `polygon.points + placement` and
  // the previews take their polygons from the document. The instance swaps every point to `(y, x)`,
  // so the sheet point is the transpose of the engine point: `sx = y·sinθ + x·cosθ`,
  // `sy = y·cosθ − x·sinθ`.
  it('bakes the solved rotation into the piece points and keeps the translation in the placement', () => {
    const rectangle: Piece2D = { key: 'a', points: [[0, 0], [20, 0], [20, 10], [0, 10]] }
    const solution = (rotation: number, translation: [number, number]): SparrowSolution => ({
      strip_width: 40,
      layout: { container_id: 0, density: 0.5, placed_items: [{ item_id: 0, transformation: { rotation, translation } }] },
      run_time_sec: 0,
    })
    // 0°: the identity on the points, and the translation in the placement exactly as before — which
    // is what keeps the nap-locked arm arithmetically unchanged. `cos(0)`/`sin(0)` are exact.
    const flat = fromSparrowSolution(solution(0, [5, 3]), [rectangle])
    expect(flat.placements).toEqual([{ key: 'a', x: 3, y: 5, bin: 0 }])
    expect(flat.pieces[0].points).toEqual([[0, 0], [20, 0], [20, 10], [0, 10]])
    // 90°: the points transpose (20 across becomes 20 along) and the placement is untouched, so
    // `points + placement` lands the piece in the same place either way. `cos(π/2)` is 6.1e-17, not
    // 0, so this case is compared to 9 decimal places.
    const turned = fromSparrowSolution(solution(90, [5, 3]), [rectangle])
    expect(turned.placements).toEqual([{ key: 'a', x: 3, y: 5, bin: 0 }])
    const expected = [[0, 0], [0, -20], [10, -20], [10, 0]]
    expect(turned.pieces[0].points).toHaveLength(4)
    turned.pieces[0].points.forEach(([x, y], index) => {
      expect(x).toBeCloseTo(expected[index][0], 9)
      expect(y).toBeCloseTo(expected[index][1], 9)
    })
    const xs = turned.pieces[0].points.map(([x]) => x)
    const ys = turned.pieces[0].points.map(([, y]) => y)
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(10, 9)
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(20, 9)
    expect(turned.missing).toEqual([])
    // A piece the engine never placed stays in the set, so the audit's own `missing` is the real one.
    const dropped = fromSparrowSolution({ ...solution(0, [0, 0]), layout: { container_id: 0, density: 0.5, placed_items: [] } }, [rectangle])
    expect(dropped.missing).toEqual(['a'])
    expect(dropped.pieces).toHaveLength(1)
  })

  // `toPiece2D` sets `points = loops[0]` — literally the same array — and the previews draw
  // `piece.loops ?? [piece.points]`. So a bake that turns only `points` leaves the panel showing the
  // unrotated outline while `auditLayout` (which reads `points`) stays clean: the same
  // self-consistent-check failure as the translation bug, one layer down.
  it('rotates every loop, not just the outer one', () => {
    const holed: Piece2D = {
      key: 'a',
      points: [[0, 0], [20, 0], [20, 20], [0, 20]],
      loops: [[[0, 0], [20, 0], [20, 20], [0, 20]], [[5, 5], [5, 10], [10, 10], [10, 5]]],
    }
    const { pieces } = fromSparrowSolution({
      strip_width: 40,
      layout: { container_id: 0, density: 0.5, placed_items: [{ item_id: 0, transformation: { rotation: 90, translation: [0, 0] } }] },
      run_time_sec: 0,
    }, [holed])
    expect(pieces[0].loops).toHaveLength(2)
    const expected = [[[0, 0], [0, -20], [20, -20], [20, 0]], [[5, -5], [10, -5], [10, -10], [5, -10]]]
    pieces[0].loops!.forEach((loop, index) => loop.forEach(([x, y], point) => {
      expect(x).toBeCloseTo(expected[index][point][0], 9)
      expect(y).toBeCloseTo(expected[index][point][1], 9)
    }))
    // The outer loop and the hole keep their relative placement, so the hole is still inside.
    const outer = pieces[0].loops![0]
    const hole = pieces[0].loops![1]
    const inside = (point: [number, number]) =>
      point[0] >= Math.min(...outer.map(([x]) => x)) && point[0] <= Math.max(...outer.map(([x]) => x))
      && point[1] >= Math.min(...outer.map(([, y]) => y)) && point[1] <= Math.max(...outer.map(([, y]) => y))
    expect(hole.every(inside)).toBe(true)
  })

  // The regression this pins: a translation folded into the points is invisible to the previews,
  // which draw the *document's* polygons — so every piece would land on the same offset.
  it('keeps each sparrow placement at its own offset, not all at the origin', async () => {
    const run = await runLab(project(), { fabricId: 'main', paper: 'A4', columns: 4, svgNest: false, sparrow: true }, () => {}, () => {})
    const size = run.size[2]
    expect(size.placements.length).toBeGreaterThan(1)
    const offsets = new Set(size.placements.map((placement) => `${placement.x},${placement.y}`))
    expect(offsets.size).toBe(size.placements.length)
    // The arm hands back the geometry its placements offset, so the panel can draw a rotated layout.
    expect(size.polygons).toBeDefined()
    expect(size.polygons!.length).toBeGreaterThan(0)
  })

  // The arm's own guarantee, judged by the same audit every other arm answers to: every demanded
  // item placed, nothing overlapping, nothing inside the gap, nothing off the sheet. jsdom has no
  // wasm, so the stand-in solver packs a clean row — the mapping and the audit are what is pinned.
  it('places every demanded item with the sparrow arm, audited clean', async () => {
    const run = await runLab(project(), { fabricId: 'main', paper: 'A4', columns: 4, svgNest: false, sparrow: true }, () => {}, () => {})
    expect(run.size.map((arm) => arm.arm)).toEqual(['original', 'contour', 'sparrow'])
    expect(run.print.map((arm) => arm.arm)).toEqual(['original', 'contour', 'sparrow'])
    const size = run.size[2]
    expect(size.unplaced).toEqual([])
    expect(size.audit.missing).toEqual([])
    expect(size.audit.overlaps).toBe(0)
    expect(size.audit.gapViolations).toBe(0)
    expect(size.audit.outside).toEqual([])
    expect(size.yards).toBeGreaterThan(0)
    const block = run.print[2]
    expect(block.missing).toBe(0)
    expect(block.pages).toBeGreaterThan(0)
    // Every page the arm reports is a row the preview can draw, like every other print arm.
    expect(block.pageRows.length).toBe(block.pages)
  })

  it('runs every arm on a document and never prints more pages than the shipped packer', async () => {
    const run = await runLab(project(), { fabricId: 'main', paper: 'A4', columns: 4, svgNest: false }, () => {}, () => {})
    const [shipped, contour] = run.print
    expect(shipped.pages).toBeGreaterThan(0)
    expect(contour.arm).toBe('contour')
    expect(contour.pages).toBeLessThanOrEqual(shipped.pages)
    expect(run.size.map((arm) => arm.arm)).toEqual(['original', 'contour'])
    expect(boltSvg({ width: 150, height: 91, pieces: run.polygons, placements: run.size[1].placements, yardCm: 91, title: 't' })).toContain('<svg')
  })

  // The reported bug: a per-page arm counted the tiled pages of the oversized pieces (a 200-page
  // document) but drew only the packed ones, so the preview showed one or two panels while the table
  // and the caption said 128. Every page an arm reports has to be a row the preview can draw.
  it('draws every page a per-page arm reports, tiled pile included', async () => {
    // 60 cm of pattern on A4: no template fits a page, so its pages are tiling pages only.
    const big = (): ProductionDocument => ({ ...project(), sourceMesh: { ...project().sourceMesh, modelToPhysicalScale: 60 } })
    const run = await runLab(big(), { fabricId: 'main', paper: 'A4', columns: 4, svgNest: false }, () => {}, () => {})
    const shipped = run.print.find((arm) => arm.arm === 'original')!
    const contour = run.print.find((arm) => arm.arm === 'contour')!
    expect(shipped.pages).toBeGreaterThan(1)
    expect(contour.tiled).toBeGreaterThan(0)
    expect(contour.tiledRows).toEqual(shipped.tiledRows)   // the pile is the shipped page rows
    for (const arm of run.print) {
      expect(arm.pageRows.length).toBe(arm.pages)
      expect(arm.tiledRows.length).toBe(arm.tiled)
    }
    // One panel per row, which is what `Previews` hands to `pagesSvg` for every arm.
    const grid = pagesSvg({
      pages: contour.pageRows.map((placements) => ({ width: run.context.width, height: run.context.height, placements })),
      pieces: toPiece2D(run.templates).polygons,
      margin: run.context.margin,
      title: 't',
    })
    expect(grid.match(/<g transform=/g)).toHaveLength(contour.pages)
  })

  // The reported bug: SVGnest answers a bin that is too short by opening a *second* one, and every
  // bin restarts at the origin — so the pieces that spilled were drawn on the block's first row, on
  // top of what was already seated there, while `unplaced` stayed empty and the page count dropped.
  // dragonite (4 spilled), latias (3) and primarina (2) all hit it; a page-sized piece set hits it
  // on purpose, because the area floor plus two rows of slack seats six of eight.
  it('never draws a second bin on top of the block', async () => {
    const context = printContext(project(), 'A4')
    // One piece per block row (100 cm wide on a 194 cm block), and each row is only half full by
    // area — so the area floor plus two rows of slack seats six of eight and the rest spill.
    const wide = (id: number): PrintPiece => ({
      id, displayId: id + 1, templateId: id, name: `P${id}`, copyPlan: '', copies: 1, flippedCopies: 0,
      color: 'main', fabricNumber: 1, fabricName: 'Main', seamPaths: [], cutPaths: ['M0 0 L100 0 L100 27 L0 27 Z'],
      width: 100, height: 27, labelAnchor: [0, 0], labelRadius: 0, seamMarks: [],
    })
    const pieces = Array.from({ length: 8 }, (_, id) => wide(id))
    const run = await runSvgNestStackPrint(pieces, context, () => {}, BASELINE_TUNING)
    // Every piece is in the block, in one bin, and the audit sees no crossing on any page.
    expect(run.missing).toBe(0)
    expect(new Set(run.placements.map((placement) => placement.key)).size).toBe(8)
    const audit = auditLayout({ pieces: toPiece2D(pieces).polygons, placements: run.placements, gap: PRINT_GAP_CM, width: context.width, height: context.height })
    expect(audit.overlaps).toBe(0)
    expect(audit.samples.filter((sample) => sample.kind === 'overlap')).toEqual([])
  })

  // The yard section is one bolt of one fabric; Print has no colour, so it lays out every template.
  // Without this, `primarina`'s yard panel looks like it dropped half the pattern (6 of its 14 shapes
  // live on the other two fabrics), which is what the `Yard fabric` selector exists to expose.
  it('packs the yard arms for the chosen fabric, falling back to the first when the id is unknown', async () => {
    const settings = { paper: 'A4' as const, columns: 4, svgNest: false }
    const chosen = await runLab(twoFabrics(), { ...settings, fabricId: 'trim' }, () => {}, () => {})
    expect(chosen.fabricId).toBe('trim')
    expect(chosen.fabrics).toEqual([{ id: 'main', name: 'Main' }, { id: 'trim', name: 'Trim' }])
    expect(chosen.polygons.map((polygon) => polygon.key)).toEqual(['2:0'])
    expect(chosen.size[0].placements.map((placement) => placement.key)).toEqual(['2:0'])
    // Paper is fabric-blind: the chosen yard fabric never shrinks the print arms.
    expect(chosen.templates.length).toBe(2)

    // A batch runs one id against every document, so a document without it packs its own first fabric.
    const fallback = await runLab(twoFabrics(), { ...settings, fabricId: 'another-document' }, () => {}, () => {})
    expect(fallback.fabricId).toBe('main')
    expect(fallback.polygons.map((polygon) => polygon.key).sort()).toEqual(['0:0', '0:1F'])
  })

  it('fills the tables from the Run button', async () => {
    // React only flushes updates made from an async handler when its act environment is declared.
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    render(<LabWorkspace sources={[{ id: 'lab-test', name: 'Lab test', load: async () => project() }]} />)
    // The stopwatch under the Run button, at zero until something has run.
    expect(document.querySelector('.lab-elapsed')!.textContent).toBe('Elapsed 00:00')
    // `runLab` yields once so the busy label paints, so the click resolves on a later tick.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Run comparison' }))
      await new Promise((resolve) => setTimeout(resolve, 250))
    })
    const arms = screen.getAllByRole('rowheader').map((node) => node.textContent)
    expect(arms).toEqual(expect.arrayContaining(['original', 'contour']))
    expect(screen.getByRole('button', { name: 'Run comparison' })).toBeTruthy()
    // The selector offers the document's own fabrics once a run has told the page what they are.
    const fabric = screen.getByRole('combobox', { name: 'Yard fabric' }) as HTMLSelectElement
    expect([...fabric.options].map((option) => [option.value, option.textContent])).toEqual([['', 'first fabric of each document'], ['main', 'Main']])
    expect(screen.getByText('Yard fabric', { selector: 'dt' }).nextElementSibling?.textContent).toBe('Main')
  })

  it('reads the stopwatch as MM:SS', () => {
    expect([0, 9_000, 59_999, 61_000, 600_000, 3_600_000].map(mmss)).toEqual(['00:00', '00:09', '00:59', '01:01', '10:00', '60:00'])
  })

  // The stopwatch under the Run button: it counts while the run is live, freezes when it ends, and
  // goes back to zero the moment Run is pressed again — so one reading is the whole batch's cost.
  it('counts while a run is live, freezes when it ends, and resets on the next Run', async () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    cleanup()
    // A source that takes over a second to load, so the clock has a whole second to show.
    const slow: LabSource = { id: 'slow', name: 'Slow', load: async () => { await new Promise((resolve) => setTimeout(resolve, 1200)); return project() } }
    render(<MemoryRouter><LabWorkspace sources={[slow]} /></MemoryRouter>)
    const clock = () => document.querySelector('.lab-elapsed')!.textContent
    const wait = (ms: number) => act(async () => { await new Promise((resolve) => setTimeout(resolve, ms)) })
    const run = async (ms: number) => { fireEvent.click(screen.getByRole('button', { name: 'Run comparison' })); await wait(ms) }
    // The stopwatch is wall-clock, and under a loaded suite both its tick and React's flush lag the
    // click by a variable margin — so poll for the reading rather than assuming it landed on the
    // exact millisecond. The assertions below still pin the behaviour, just without the race.
    const until = async (want: string, budget = 4000) => {
      for (let spent = 0; clock() !== want && spent < budget; spent += 50) await wait(50)
      expect(clock()).toBe(want)
    }

    // Counting while the 1.2 s load is still in flight.
    await run(1150)
    await until('Elapsed 00:01')
    // The load is done and so is the run: the reading stops moving.
    await wait(400)
    await until('Elapsed 00:01')

    // Run again: zero before the new run has had a tick, then counting from there.
    await run(50)
    await until('Elapsed 00:00')
    await wait(1150)
    await until('Elapsed 00:01')
    cleanup()
  }, 10_000)

  it('sizes the yard and page numbers at 80% of the sheet\'s usable short side', () => {
    const pieces = [square('a', 10)]
    const placements = [{ key: 'a', x: 1, y: 1, bin: 0 }]
    // 150 × 91.44 band → 0.8 × 91.44 = 73.152, one bare number per yard.
    const bolt = boltSvg({ width: 150, height: 91.44 * 3, pieces, placements, yardCm: 91.44, title: 't' })
    expect(bolt.match(/font-size="73\.152"/g)).toHaveLength(3)
    expect(bolt.match(/>[123]</g)).toEqual(['>1<', '>2<', '>3<'])
    expect(boltSvg({ width: 150, height: 91.44 * 3, pieces, placements, yardCm: 91.44, title: 't', labels: false })).not.toContain('font-size')

    // A4 portrait at an 8 mm margin → 0.8 × (min(21, 29.7) - 1.6) = 15.52, so the size tracks the paper.
    const page = { width: 21, height: 29.7, placements }
    const grid = pagesSvg({ pages: [page, page], pieces, margin: 0.8, title: 't' })
    expect(grid.match(/font-size="15\.52"/g)).toHaveLength(2)
    expect(grid.match(/>[12]</g)).toEqual(['>1<', '>2<'])
    expect(pagesSvg({ pages: [page], pieces, margin: 0.8, title: 't', labels: false })).not.toContain('font-size')
  })

  it('shrinks a number 20% per digit past the second', () => {
    expect(labelSize(15.52, 9)).toBe(15.52)
    expect(labelSize(15.52, 99)).toBe(15.52)
    expect(labelSize(15.52, 100)).toBe(12.416)
    expect(labelSize(15.52, 1000)).toBe(9.9328)
    expect(labelSize(15.52, 10000)).toBe(7.9462)

    // In a 100-page grid only page 100 is a digit longer, so only it is smaller.
    const pages = Array.from({ length: 100 }, () => ({ width: 21, height: 29.7, placements: [] }))
    const svg = pagesSvg({ pages, pieces: [], margin: 0.8, title: 't' })
    expect(svg.match(/font-size="15\.52"/g)).toHaveLength(99)
    expect(svg.match(/font-size="12\.416"/g)).toHaveLength(1)
  })

  it('reads test_file over the dev endpoint and degrades to nothing when it is absent', async () => {
    const original = globalThis.fetch
    // A build has no `lab-fixtures` plugin: the route answers 404, so saved projects are the population.
    globalThis.fetch = (() => Promise.resolve(new Response('', { status: 404 }))) as typeof fetch
    try {
      expect(await fixtureNames()).toEqual([])
      await expect(fixtureSource('agumon').load()).rejects.toThrow('agumon')
    } finally {
      globalThis.fetch = original
    }
  })

  it('walks every source, one table row and one panel per arm per document', async () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    // Nothing unmounts the previous render when `globals` is off, and both tests use the same queries.
    cleanup()
    const source = (name: string): LabSource => ({ id: name, name, load: async () => project() })
    render(<MemoryRouter><LabWorkspace sources={[source('agumon'), source('dragonite')]} /></MemoryRouter>)
    // SVGnest is off by default since S2; this test pins its rows and panels, so tick it back on.
    fireEvent.click(screen.getByLabelText(/Include SVGnest/))
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Run all 2' }))
    })
    // Two documents through a real async pipeline: under load the batch lands anywhere from ~1 s to
    // well past a fixed sleep, so poll for the completion line rather than assuming a duration.
    for (let spent = 0; !screen.queryByText('2 of 2 documents') && spent < 15000; spent += 50) {
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)) })
    }
    expect(screen.getByText('2 of 2 documents')).toBeTruthy()
    // One `<h2>` section per document, each holding its own tables and panels (the old lab's shape).
    expect(screen.getAllByRole('heading', { level: 2 }).map((node) => node.textContent)).toEqual(['agumon', 'dragonite'])
    // Every arm cell carries its own time: 3 size arms × 2 documents, 3 page arms × 2 documents.
    expect(screen.getAllByText(/^\d+ yd \/ \d/).length).toBe(6)
    expect(screen.getAllByText(/^\d+ pg \/ \d/).length).toBe(6)
    // Panels: 3 yard strips + 3 page grids per document.
    expect(document.querySelectorAll('.lab-panels figure').length).toBe(12)
    // The yard table's SVGnest row is the pooled one; the page table's is the one block arm.
    expect(screen.getAllByRole('rowheader', { name: 'svgnest-pool' }).length).toBe(2)
    expect(screen.queryAllByRole('rowheader', { name: 'svgnest' }).length).toBe(0)
    // The block is SVGnest's alone now: contour's greedy stack arm is gone from the run, and the
    // `height: 'auto'` search that beat the estimate growth *is* the arm — one per document.
    expect(screen.getAllByRole('rowheader', { name: /^svgnest-stack-/ }).length).toBe(2)
  }, 30_000)

  it('hands a saved project to the lab only once it has been cut', () => {
    const saved: StudioDocument = {
      ...project(),
      schemaVersion: 3, id: 'lab-1', createdAt: '2026-01-01', updatedAt: '2026-01-01',
      cutGraph: { edges: [] },
      decorationLayer: { assets: [], elements: [] },
    }
    expect(toProductionDocument(saved)?.name).toBe('Lab test')
    // The `/lab` page points at any saved project, so an uncut or unplanned one must be refused, not crash.
    expect(toProductionDocument({ ...saved, pieceSet: { pieces: [] } })).toBeNull()
    expect(toProductionDocument({ ...saved, productionProfile: undefined as unknown as StudioDocument['productionProfile'] })).toBeNull()
  })
})
