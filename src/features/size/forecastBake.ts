import { fabricEstimatesFromScale, YARD_CM, type FabricEstimate } from './sizeMath'
import type { FabricColor, PatternPiece, ProjectModel, ProductionProfile } from '../../types/project'
import { fitYardLayout, type ProductionDocument } from '../print/printLayout'

export interface ForecastInputs {
  model: ProjectModel
  pattern: PatternPiece[]
  colors: FabricColor[]
  modelToPhysicalScale: number
  seamAllowanceMm: number
  fabricWidthCm: number
  previewProject: ProductionDocument
}

/** Pure bake: area forecast + yard-pack fit. No cache. */
export function computeFittedEstimates(inputs: ForecastInputs): FabricEstimate[] {
  const { model, pattern, colors, modelToPhysicalScale, seamAllowanceMm, fabricWidthCm, previewProject } = inputs
  return fabricEstimatesFromScale(model, pattern, colors, { modelToPhysicalScale }, seamAllowanceMm, fabricWidthCm)
    .map((estimate) => {
      const fitted = fitYardLayout(previewProject, estimate.colorId, fabricWidthCm, estimate.yards).yards
      return { ...estimate, lengthCm: fitted * YARD_CM, yards: fitted }
    })
}

interface BakedEntry extends ForecastInputs {
  productionProfile: ProductionProfile
  result: FabricEstimate[]
}

// ponytail: single-slot session bake. Exact under structural immutability
// (new revision = new object identity); multi-doc thrash just misses, never stale.
let baked: BakedEntry | undefined

export function getBakedEstimates(inputs: ForecastInputs): FabricEstimate[] {
  const productionProfile = inputs.previewProject.productionProfile
  if (baked
    && baked.model === inputs.model
    && baked.pattern === inputs.pattern
    && baked.colors === inputs.colors
    && baked.productionProfile === productionProfile
    && baked.modelToPhysicalScale === inputs.modelToPhysicalScale
    && baked.seamAllowanceMm === inputs.seamAllowanceMm
    && baked.fabricWidthCm === inputs.fabricWidthCm) {
    return baked.result
  }
  const start = performance.now()
  const result = computeFittedEstimates(inputs)
  baked = { ...inputs, productionProfile, result }
  const ms = performance.now() - start
  // eslint-disable-next-line no-console -- step-2 timing: first-open bake cost on the slow project.
  console.debug(`[forecast] bake ${ms.toFixed(1)}ms (faces=${inputs.model.faces.length}, pieces=${inputs.pattern.length}, fabrics=${inputs.colors.length})`)
  return result
}

/** Test seam: reset the session bake. */
export function clearForecastBake(): void { baked = undefined }
