import { describe, expect, it } from 'vitest'
import { calibrationCorrection } from './printCalibration'
import { pagesPerRowZoom } from './PrintStudio'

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

// Adopted from `/pre-print` with the fit-N-per-row button.
describe('pagesPerRowZoom', () => {
  it('fits the requested number of pages per row from the container width', () => {
    expect(pagesPerRowZoom({ containerWidth: 7559, pageWidthCm: 20 })).toBe(100)
    expect(pagesPerRowZoom({ containerWidth: 3780, pageWidthCm: 20 })).toBe(50)
    expect(pagesPerRowZoom({ containerWidth: 3779, pageWidthCm: 20, pagesPerRow: 5 })).toBe(100)
  })

  it('clamps to the 1–300 % range and leaves an unmeasured container alone', () => {
    expect(pagesPerRowZoom({ containerWidth: 1, pageWidthCm: 20, pagesPerRow: 5 })).toBe(1)
    expect(pagesPerRowZoom({ containerWidth: 0, pageWidthCm: 20 })).toBe(100)
    expect(pagesPerRowZoom({ containerWidth: 7559, pageWidthCm: 0 })).toBe(100)
  })
})
