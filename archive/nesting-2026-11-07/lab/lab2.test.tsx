/**
 * The lab's SVGnest levers (`app/docs/svgnest-speed-report.md` §2), measured at the engine and the
 * arm. Load-bearing property: the levers are opt-in at the arm (`BASELINE_TUNING`), so a caller that
 * does not ask for them nests exactly what the engine nested before they existed.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { LabWorkspace } from './LabWorkspace'
import { BASELINE_TUNING, runSvgNestSize, type SvgNestTuning } from './runLab'
import { loopDeviation, nestWithSvgNest, ORDERING_NAMES, simplifyLoop } from './svgnest/engine'
import type { LabSource } from './sources'
import type { Piece2D } from './types'

// jsdom has no `Worker`, and the arm only uses the client as a transport for the engine, so the
// arm is driven through the engine directly. `nestWithSvgNest` is not touched by the mock.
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

const square = (key: string, size: number): Piece2D => ({ key, points: [[0, 0], [size, 0], [size, size], [0, size]] })
/** Right-angled triangle and its mirror: same area, different shape, so the ordering keeps both. */
const triangle = (key: string, mirrored = false): Piece2D =>
  ({ key, points: mirrored ? [[0, 0], [30, 0], [0, 20]] : [[0, 0], [30, 0], [30, 20]] })
const noop = () => {}
const TUNED: SvgNestTuning = { simplify: 0.1, dedupeShapes: true, orderings: [...ORDERING_NAMES], polishYards: true, persist: true }

describe('nesting lab 2, tuned SVGnest', () => {
  // L2: four copies of one shape are one shape pair, so the pass pays for one NFP instead of `n(n-1)/2`.
  it('pays one NFP per shape pair, and places the copies exactly as the id-keyed pass did', () => {
    const pieces = ['a', 'b', 'c', 'd'].map((key) => square(key, 20))
    const bin = { binWidth: 50, binHeight: 50, gap: 0.5 }
    const plain = nestWithSvgNest(pieces, bin)
    const shared = nestWithSvgNest(pieces, { ...bin, dedupeShapes: true })
    expect(plain.nfpCount).toBe(10)   // 6 id pairs + 4 bin NFPs
    expect(shared.nfpCount).toBe(2)   // 1 shape pair + 1 bin NFP
    expect(shared.placements).toEqual(plain.placements)
    expect(shared.fitness).toBe(plain.fitness)
  })

  // A mirror is reflected geometry: sharing its NFP with the original would pack the wrong outline.
  it('keeps a mirror-copy in a shape class of its own', () => {
    const pieces = [triangle('a'), triangle('aF', true), triangle('b'), triangle('bF', true)]
    const bin = { binWidth: 80, binHeight: 80, gap: 0.5 }
    const plain = nestWithSvgNest(pieces, bin)
    const shared = nestWithSvgNest(pieces, { ...bin, dedupeShapes: true })
    expect(shared.nfpCount).toBe(6)   // tri|tri, tri|mir, mir|tri, mir|mir + 2 bin NFPs
    expect(shared.nfpCount).toBeLessThan(plain.nfpCount)
    expect(shared.placements).toEqual(plain.placements)
  })

  it('drops vertices within the tolerance and reports the cut-line error that cost', () => {
    const jagged = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10.01, y: 0.005 }, { x: 20, y: 0 }, { x: 20, y: 20 }, { x: 0, y: 20 }]
    expect(simplifyLoop(jagged, 0)).toBe(jagged)
    const simplified = simplifyLoop(jagged, 0.05)
    expect(simplified.length).toBeLessThan(jagged.length)
    expect(simplified.length).toBeGreaterThanOrEqual(3)
    expect(loopDeviation(jagged, simplified)).toBeLessThanOrEqual(0.05)
    // A tolerance that would collapse the loop falls back to the exact one instead of dropping a piece.
    expect(simplifyLoop(jagged, 100).length).toBeGreaterThanOrEqual(3)
  })

  it('nests simplified loops, audits the cut loops, and never buys speed with yards', async () => {
    const pieces = [square('a', 60), square('b', 40), square('c', 30)]
    const plain = await runSvgNestSize(pieces, noop)
    const tuned = await runSvgNestSize(pieces, noop, TUNED)
    expect(tuned.yards).toBeLessThanOrEqual(plain.yards)
    expect(tuned.unplaced).toEqual([])
    // The audit sees the exact outlines the user cuts, which is what makes 0.1 cm answerable.
    expect(tuned.audit.overlaps).toBe(0)
    expect(tuned.audit.gapViolations + tuned.audit.outside.length).toBe(0)
    expect(plain.note).toMatch(/^exact loops; order area × length/)
    expect(tuned.note).toMatch(/^loops @0\.1 cm, worst cut-line error 0\.000 cm; 4 orders × length/)
  })

  it('runs the baseline levers when it is not given any', async () => {
    expect(BASELINE_TUNING).toEqual({ simplify: 0, dedupeShapes: false, orderings: ['area'], polishYards: false, persist: false })
    const pieces = [square('a', 40), square('b', 40)]
    const implicit = await runSvgNestSize(pieces, noop)
    const explicit = await runSvgNestSize(pieces, noop, BASELINE_TUNING)
    expect(implicit.yards).toBe(explicit.yards)
    expect(implicit.placements).toEqual(explicit.placements)
    expect(implicit.audit).toEqual(explicit.audit)
  })

  // `/lab2` is the lab: there is no untuned second page, so the controls are always there and the
  // defaults are the measured-safe set (§3.1) — dedupe and the extra passes on, simplification off.
  it('shows the levers and their defaults on the lab page', () => {
    const source: LabSource = { id: 'lab2-test', name: 'Lab 2 test', load: async () => { throw new Error('not loaded') } }
    render(<LabWorkspace sources={[source]} />)
    expect(screen.getByText('Nesting lab 2')).toBeTruthy()
    expect((screen.getByRole('combobox', { name: /simplify/ }) as HTMLSelectElement).value).toBe('0')
    // Off by default since S2: sparrow nests tighter, so SVGnest is the opt-in reference arm.
    expect((screen.getByLabelText(/Include SVGnest/) as HTMLInputElement).checked).toBe(false)
    expect(screen.getByText('SVGnest levers', { selector: 'dt' }).nextElementSibling?.textContent)
      .toBe('exact loops · shapes shared · 4 orders · polish · pairs kept in IndexedDB (L4)')
    // L4 is the only L3/L4 choice left: the pool always runs (§3.3), so the arm is always the pooled one.
    const persist = screen.getByLabelText(/Keep the pair NFPs/) as HTMLInputElement
    expect(persist.checked).toBe(true)
    fireEvent.click(persist)
    expect(screen.getByText('SVGnest levers', { selector: 'dt' }).nextElementSibling?.textContent)
      .toBe('exact loops · shapes shared · 4 orders · polish')
    expect(screen.queryByText(/SVGnest implementation/)).toBeNull()
  })
})
