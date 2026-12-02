import { beforeEach, describe, expect, it } from 'vitest'
import type { FabricColor, PatternPiece, ProjectModel } from '../../types/project'
import type { ProductionDocument } from '../print/printLayout'
import { clearForecastBake, getBakedEstimates, type ForecastInputs } from './forecastBake'

const model: ProjectModel = {
  vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
  uvs: [[0, 0], [1, 0], [0, 1]],
  faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 }],
  originalSize: [1, 1, 1],
}

const pattern: PatternPiece[] = [{ id: 0, displayId: 1, name: 'Body', faceIds: [0], colorId: 'main', rotation: 0 }]
const colors: FabricColor[] = [{ id: 'main', name: 'Main', value: '#c55' }]

function project(): ProductionDocument {
  return {
    name: 'Bake test',
    sourceMesh: { model, coordinateFrame: { right: [1, 0, 0], up: [0, 1, 0], front: [0, 0, 1] }, modelToPhysicalScale: 10 },
    pieceSet: { pieces: pattern },
    materialPlan: { fabrics: colors },
    productionProfile: { allowanceMm: 6, paper: 'A4' },
  }
}

function inputs(): ForecastInputs {
  return { model, pattern, colors, modelToPhysicalScale: 10, seamAllowanceMm: 6, fabricWidthCm: 150, previewProject: project() }
}

beforeEach(clearForecastBake)

describe('forecast bake', () => {
  it('returns the same pending result when inputs are unchanged', async () => {
    const base = inputs()
    const first = getBakedEstimates(base)
    expect(getBakedEstimates(base)).toBe(first)
  })

  it('rebakes when any input changes', async () => {
    const base = inputs()
    const first = getBakedEstimates(base)
    const changed = { ...base, modelToPhysicalScale: 20 }
    expect(getBakedEstimates(changed)).not.toBe(first)
    expect(getBakedEstimates(changed)).toBe(getBakedEstimates(changed))
    expect(getBakedEstimates({ ...base, pattern: [...pattern] })).not.toBe(first)
    expect(getBakedEstimates({ ...base, fabricWidthCm: 100 })).not.toBe(first)
  })

  it('packs yards like the cutting layout', async () => {
    const [estimate] = await getBakedEstimates(inputs())
    expect(estimate.yards).toBeGreaterThanOrEqual(1)
    expect(estimate.lengthCm).toBeCloseTo(estimate.yards * 36 * 2.54)
  })
})
