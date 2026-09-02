export function calibrationCorrection(measuredMm: number): number | undefined {
  if (!Number.isFinite(measuredMm) || measuredMm <= 0) return
  return Math.min(110, Math.max(90, 10000 / measuredMm))
}