import type { CalibrationDefinition, FaceMeasurements, FaceTables, CalibrationResult } from './lab2Types'
import { LAB2_EPS } from './lab2Types'

/**
 * Calibration layer (Phase 5 design, interpretation-agnostic implementation).
 * RCSS is undefined in this project (research spec section 7); this prototype provides the
 * three-operation firewall only: (1) reference calibration, (2) measured distortion,
 * (3) display normalization. It never rewrites stored channel values.
 *
 * 'per-group-scale' computes a robust per-label scale (group MEDIAN of area ratio, the repo's
 * validated lineage) and divides each face area by its group scale, so a uniformly-scaled
 * group reads neutral. 'none' passes channels through unchanged.
 * definitionId + params record provenance (Phase 5 stability/honesty rule 4).
 */

export function calibrate(
  tables: FaceTables,
  measurements: FaceMeasurements,
  definition: CalibrationDefinition,
): CalibrationResult {
  if (definition === 'none' || tables.groups.mode === 'component' && tables.groups.keyOf === undefined) {
    return { definitionId: definition, mode: 'none', scales: new Map(), params: {} }
  }
  const scales = new Map<number, number>()
  const buckets = new Map<number, number[]>()
  const area = measurements.channels.area.values
  for (const faceId of tables.faceIds) {
    const flag = measurements.flags[faceId]
    if (flag !== 'measurable') continue
    const value = area[faceId]
    if (!Number.isFinite(value)) continue
    const key = tables.groups.keyOf(faceId) ?? 0
    const bucket = buckets.get(key)
    if (bucket) bucket.push(value)
    else buckets.set(key, [value])
  }
  for (const [key, values] of buckets) {
    const median = medianOf(values)
    if (Number.isFinite(median) && median > LAB2_EPS) scales.set(key, median)
  }
  return { definitionId: definition, mode: scales.size ? 'per-group-scale' : 'none', scales, params: {} }
}

/** Divided-by-group-scale view of the area channel. Non-mutating; returns a new values array. */
export function calibratedArea(
  tables: FaceTables,
  measurements: FaceMeasurements,
  calibration: CalibrationResult,
): number[] {
  const area = measurements.channels.area.values
  if (calibration.mode !== 'per-group-scale') return area.slice()
  const out = new Array<number>(measurements.faceCount)
  for (const faceId of tables.faceIds) {
    if (measurements.flags[faceId] !== 'measurable') { out[faceId] = area[faceId]; continue }
    const key = tables.groups.keyOf(faceId) ?? 0
    const value = area[faceId]
    const scale = calibration.scales.get(key)
    out[faceId] = scale !== undefined && Number.isFinite(scale) && Number.isFinite(value) && scale > LAB2_EPS ? value / scale : value
  }
  return out
}

function medianOf(values: number[]): number {
  if (!values.length) return Number.NaN
  const sorted = [...values].sort((left, right) => left - right)
  const middle = sorted.length >> 1
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}
