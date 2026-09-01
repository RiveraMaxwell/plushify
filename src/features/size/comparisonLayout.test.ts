import { describe, expect, it } from 'vitest'
import { createComparisonLayout } from './comparisonLayout'

const modelFrame = { center: [0, 1, 0] as [number, number, number], floorSize: 7, offset: [0, 0, 0] as [number, number, number], radius: 1 }

describe('createComparisonLayout', () => {
  it('places the plush and human on opposite sides without overlap', () => {
    const layout = createComparisonLayout([1, 2, .8], 3, modelFrame)
    expect(layout.plushX).toBeLessThan(0)
    expect(layout.humanX).toBeGreaterThan(0)
    expect(layout.humanX - layout.plushX).toBeGreaterThan((1 + 3 * .28) / 2)
  })

  it('frames the taller object and expands when human height increases', () => {
    const short = createComparisonLayout([1, 2, .8], 1.8, modelFrame)
    const tall = createComparisonLayout([1, 2, .8], 3, modelFrame)
    expect(short.frame.center[1]).toBe(1)
    expect(tall.frame.center[1]).toBe(1.5)
    expect(tall.frame.radius).toBeGreaterThan(short.frame.radius)
  })
})