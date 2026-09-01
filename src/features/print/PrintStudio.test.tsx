import { describe, expect, it } from 'vitest'
import { calibrationCorrection } from './printCalibration'

describe('printer calibration', () => {
  it('calculates a bounded correction from a 100 mm reference', () => {
    expect(calibrationCorrection(98)).toBeCloseTo(102.0408, 3)
    expect(calibrationCorrection(100)).toBe(100)
    expect(calibrationCorrection(50)).toBe(110)
    expect(calibrationCorrection(150)).toBe(90)
    expect(calibrationCorrection(0)).toBeUndefined()
  })

  it('returns the required adjustment from the measured 100 mm square', () => {
    expect(calibrationCorrection(95)! - 100).toBeCloseTo(5.2632, 3)
    expect(calibrationCorrection(105)! - 100).toBeCloseTo(-4.7619, 3)
  })
})