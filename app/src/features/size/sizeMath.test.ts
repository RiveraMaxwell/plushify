import { describe, expect, it } from 'vitest'
import type { FabricColor, PatternPiece, ProjectModel } from '../../types/project'
import { calibrateScale, dimensionsFromFrameScale, dimensionsFromScale, fabricEstimatesFromScale, patternScaleFromCalibration, scaledModelDistance, YARD_CM, yardsNeeded } from './sizeMath'

const model: ProjectModel = {
  vertices: [[0, 0, 0], [0.5, 0, 0], [0, 1, 1]],
  uvs: [[0, 0], [1, 0], [0, 1]],
  faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 }],
  originalSize: [2, 4, 5],
}

describe('size math', () => {
  it('calibrates one model-space scale without privileging an axis', () => {
    const calibration = calibrateScale(2, 10)
    expect(dimensionsFromScale(model, calibration)).toEqual({ length: 25, width: 10, height: 20 })
    expect(scaledModelDistance(calibration, [0, 0, 0], [1, 2, 2])).toBe(15)
  })

  it('keeps physical dimensions and measured distance invariant under an axis permutation', () => {
    const permuted: ProjectModel = { ...model, vertices: model.vertices.map(([x, y, z]) => [z, x, y]), originalSize: [5, 2, 4] }
    const calibration = calibrateScale(2, 10)
    expect(Object.values(dimensionsFromScale(permuted, calibration)).sort((a, b) => a - b)).toEqual(Object.values(dimensionsFromScale(model, calibration)).sort((a, b) => a - b))
    expect(scaledModelDistance(calibration, [0, 0, 0], [2, 1, 2])).toBe(scaledModelDistance(calibration, [0, 0, 0], [1, 2, 2]))
  })

  it('assigns dimensions from the semantic coordinate frame rather than storage axes', () => {
    const calibration = { modelToPhysicalScale: 2 }
    const frame = { right: [0, 0, 1] as [number, number, number], up: [1, 0, 0] as [number, number, number], front: [0, 1, 0] as [number, number, number] }
    expect(dimensionsFromFrameScale(model, calibration, frame)).toEqual({ width: 2, height: 1, length: 2 })
  })

  it('uses model-to-UV area correction for physical pattern scale', () => {
    const calibration = { modelToPhysicalScale: 50 }
    const scale = patternScaleFromCalibration(model, calibration)
    expect(scale).toBeCloseTo(50 * Math.sqrt(1 / Math.sqrt(2)))
    expect(Math.hypot(.6, .8) * scale).toBeCloseTo(scale)
  })

  it('measures mirrored 3D points even when they share UV coordinates', () => {
    const calibration = { modelToPhysicalScale: 50 }
    expect(Math.hypot(0, 0) * patternScaleFromCalibration(model, calibration)).toBe(0)
    expect(scaledModelDistance(calibration, [-0.2, 0.5, 0.5], [0.2, 0.5, 0.5])).toBeCloseTo(20)
    expect(scaledModelDistance(calibration, [0, 0, 0], [0, 0, 0])).toBe(0)
  })

  it('includes cut count and physical seam perimeter in fabric forecasts', () => {
    const pattern: PatternPiece[] = [{ id: 0, displayId: 0 + 1, name: 'Body', faceIds: [0], colorId: 'fabric-1', rotation: 0 }]
    const colors: FabricColor[] = [{ id: 'fabric-1', name: 'Main fabric', value: '#de543b' }]
    const calibration = { modelToPhysicalScale: 50 }
    const scale = patternScaleFromCalibration(model, calibration)
    const [estimate] = fabricEstimatesFromScale(model, pattern, colors, calibration, 10)

    expect(estimate.areaCm2).toBeCloseTo(0.5 * scale ** 2 + (2 + Math.sqrt(2)) * scale + Math.PI)
    expect(estimate.lengthCm).toBeCloseTo(estimate.areaCm2 / 150 * 1.15)
  })

  it('scales fabric length by the editable bolt width', () => {
    const pattern: PatternPiece[] = [{ id: 0, displayId: 0 + 1, name: 'Body', faceIds: [0], colorId: 'fabric-1', rotation: 0 }]
    const colors: FabricColor[] = [{ id: 'fabric-1', name: 'Main fabric', value: '#de543b' }]
    const calibration = { modelToPhysicalScale: 50 }
    const [narrow] = fabricEstimatesFromScale(model, pattern, colors, calibration, 10, 75)
    const [wide] = fabricEstimatesFromScale(model, pattern, colors, calibration, 10, 150)

    expect(narrow.lengthCm).toBeCloseTo(wide.lengthCm * 2)
  })

  it('omits pieces excluded from printing from fabric forecasts', () => {
    const pattern: PatternPiece[] = [{ id: 0, displayId: 0 + 1, name: 'Body', faceIds: [0], colorId: 'fabric-1', rotation: 0 }]
    const colors: FabricColor[] = [{ id: 'fabric-1', name: 'Main fabric', value: '#de543b' }]
    const calibration = { modelToPhysicalScale: 50 }

    expect(fabricEstimatesFromScale(model, pattern, colors, calibration, 10)).toHaveLength(1)
    expect(fabricEstimatesFromScale(model, [{ ...pattern[0], includeInPrint: false }], colors, calibration, 10)).toEqual([])
  })

  it('counts whole yards from needed strip length', () => {
    expect(YARD_CM).toBeCloseTo(91.44, 5)
    expect(yardsNeeded(0)).toBe(1)
    expect(yardsNeeded(Number.NaN)).toBe(1)
    expect(yardsNeeded(YARD_CM)).toBe(1)
    expect(yardsNeeded(YARD_CM + 0.01)).toBe(2)
    expect(yardsNeeded(YARD_CM * 2)).toBe(2)
  })

  it('carries the yard buy count on fabric estimates', () => {
    const pattern: PatternPiece[] = [{ id: 0, displayId: 0 + 1, name: 'Body', faceIds: [0], colorId: 'fabric-1', rotation: 0 }]
    const colors: FabricColor[] = [{ id: 'fabric-1', name: 'Main fabric', value: '#de543b' }]
    const calibration = { modelToPhysicalScale: 50 }
    const [estimate] = fabricEstimatesFromScale(model, pattern, colors, calibration, 10)

    expect(estimate.yards).toBe(yardsNeeded(estimate.lengthCm))
  })

  it('scales forecasts by copy-plan totals including copyCount overrides', () => {
    const colors: FabricColor[] = [{ id: 'fabric-1', name: 'Main fabric', value: '#de543b' }]
    const calibration = { modelToPhysicalScale: 50 }
    const solo: PatternPiece[] = [{ id: 0, displayId: 1, name: 'Body', faceIds: [0], colorId: 'fabric-1', rotation: 0 }]
    const [base] = fabricEstimatesFromScale(model, solo, colors, calibration, 10)
    const family: PatternPiece[] = [
      ...solo,
      { id: 1, displayId: 1, name: 'Body copy', faceIds: [], colorId: 'fabric-1', templateId: 0, rotation: 0 },
      { id: 2, displayId: 1, name: 'Body flip', faceIds: [], colorId: 'fabric-1', templateId: 0, mirrored: true, rotation: 0 },
      { id: 3, displayId: 1, name: 'Body flip 2', faceIds: [], colorId: 'fabric-1', templateId: 0, mirrored: true, rotation: 0 },
    ]
    const [expanded] = fabricEstimatesFromScale(model, family, colors, calibration, 10)
    expect(expanded.areaCm2).toBeCloseTo(base.areaCm2 * 4)
    const overridden = [{ ...solo[0], copyCount: 3 }]
    const [tripled] = fabricEstimatesFromScale(model, overridden, colors, calibration, 10)
    expect(tripled.areaCm2).toBeCloseTo(base.areaCm2 * 3)
    expect(fabricEstimatesFromScale(model, [{ ...solo[0], copyCount: 0 }], colors, calibration, 10)).toEqual([])
  })
})