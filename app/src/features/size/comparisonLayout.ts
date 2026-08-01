import type { Vec3 } from '../../types/project'
import type { ModelFrame } from '../preview/modelFrame'

export interface ComparisonLayout {
  frame: ModelFrame
  humanX: number
  plushX: number
}

export function createComparisonLayout(modelSize: Vec3, humanHeight: number, modelFrame: ModelFrame): ComparisonLayout {
  const [modelWidth, modelHeight, modelDepth] = modelSize
  const humanWidth = humanHeight * .28
  const humanDepth = humanHeight * .16
  const gap = Math.max(modelWidth, humanWidth) * .18
  const width = modelWidth + humanWidth + gap
  const height = Math.max(modelHeight, humanHeight)
  const depth = Math.max(modelDepth, humanDepth)

  return {
    plushX: -width / 2 + modelWidth / 2,
    humanX: width / 2 - humanWidth / 2,
    frame: {
      ...modelFrame,
      center: [0, height / 2, 0],
      floorSize: Math.max(width, height, depth) * 2.2,
      radius: Math.hypot(width, height, depth) / 2,
    },
  }
}