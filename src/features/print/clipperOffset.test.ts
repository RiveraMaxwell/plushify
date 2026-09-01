import { describe, expect, it } from 'vitest'
import { offsetClosedPolygon } from './clipperOffset'

describe('offsetClosedPolygon', () => {
  it('uses deterministic integer geometry without mutating a concave contour', () => {
    const contour: [number, number][] = [[0, 0], [4, 0], [4, 1], [1, 1], [1, 4], [0, 4]]
    const original = structuredClone(contour)
    const first = offsetClosedPolygon(contour, .25)
    expect(first).toEqual(offsetClosedPolygon(contour, .25))
    expect(first).not.toEqual(contour)
    expect(first.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))).toBe(true)
    expect(contour).toEqual(original)
  })
})