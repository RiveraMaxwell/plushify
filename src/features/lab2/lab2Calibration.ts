import { weightedMedian } from '../../geometry/stretch'
import type { CalibrationDefinition, FaceMeasurements, FaceTables, CalibrationResult } from './lab2Types'
import { LAB2_EPS } from './lab2Types'

/**
 * Calibration layer (Phase 5 design, interpretation-agnostic implementation).
 * RCSS is undefined in this project (research spec section 7); this prototype provides the
 * three-operation firewall only: (1) reference calibration, (2) measured distortion,
 * (3) display normalization. It never rewrites stored channel values.
 *
 * 'per-group-scale' computes a robust per-label scale (area-weighted group median of the
 * area ratio) and divides each face area by its group scale, so a uniformly-scaled
 * group reads neutral. The shape channels (length/directional/shear/angle) are
 * scale-invariant by construction and need no calibration. 'none' passes the area
 * channel through unchanged.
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
  const buckets = new Map<number, { value: number; weight: number }[]>()
  const area = measurements.channels.area.values
  for (const faceId of tables.faceIds) {
    const flag = measurements.flags[faceId]
    if (flag !== 'measurable') continue
    const value = area[faceId]
    if (!Number.isFinite(value)) continue
    const key = tables.groups.keyOf(faceId) ?? 0
    const bucket = buckets.get(key)
    const entry = { value, weight: faceModelArea(tables, faceId) }
    if (bucket) bucket.push(entry)
    else buckets.set(key, [entry])
  }
  for (const [key, entries] of buckets) {
    // Area-weighted median: tiny faces must not set the piece's baseline.
    const median = weightedMedian(entries)
    if (median !== undefined && Number.isFinite(median) && median > LAB2_EPS) scales.set(key, median)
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

function faceModelArea(tables: FaceTables, faceId: number): number {
  const offset = 9 * faceId
  const p = tables.positions
  const ab = [p[offset + 3] - p[offset], p[offset + 4] - p[offset + 1], p[offset + 5] - p[offset + 2]]
  const ac = [p[offset + 6] - p[offset], p[offset + 7] - p[offset + 1], p[offset + 8] - p[offset + 2]]
  const cross = [
    ab[1] * ac[2] - ab[2] * ac[1],
    ab[2] * ac[0] - ab[0] * ac[2],
    ab[0] * ac[1] - ab[1] * ac[0],
  ]
  return Math.hypot(...cross) / 2
}
