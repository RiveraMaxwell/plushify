import { describe, expect, it } from 'vitest'
import { areaUnitLabel, displaySize, fromCentimeters, fromSquareCentimeters, toCentimeters, unitLabel } from './sizeUnits'

describe('size units', () => {
  it('converts linear measurements in both directions', () => {
    expect(fromCentimeters(2.54, 'in')).toBeCloseTo(1)
    expect(toCentimeters(1, 'in')).toBeCloseTo(2.54)
    expect(fromCentimeters(12, 'cm')).toBe(12)
  })

  it('converts area and exposes display labels', () => {
    expect(fromSquareCentimeters(2.54 ** 2, 'in')).toBeCloseTo(1)
    expect(unitLabel('in')).toBe('in')
    expect(areaUnitLabel('in')).toBe('in²')
  })

  it('rounds halves upward only when whole-number display is enabled', () => {
    expect(displaySize(12.49, true)).toBe(12)
    expect(displaySize(12.5, true)).toBe(13)
    expect(displaySize(12.49, false)).toBe(12.5)
  })
})