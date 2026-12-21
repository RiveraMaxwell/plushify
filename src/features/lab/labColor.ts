import { Color } from 'three'

/**
 * Green -> yellow -> orange -> red gradient for log-unit distortion values
 * (see `geometry/stretch.ts`): 0.02 ~= 2% worst-direction length error,
 * 0.08 ~= 8%, 0.18 ~= 20%, 0.35 ~= 42% and fully red beyond that.
 * Thresholds are fixed physical values, never autoscaled to the loaded
 * mesh: autoscaling guarantees a reddest region even on a perfect UV map.
 * Non-finite (degenerate) faces render magenta.
 */
export function heatmapColor(value: number): Color {
  if (!Number.isFinite(value)) return new Color('#f04fc4')
  if (value <= 0.02) return new Color('#287f68').lerp(new Color('#62b790'), value / 0.02)
  if (value <= 0.08) return new Color('#62b790').lerp(new Color('#e5c15c'), (value - 0.02) / 0.06)
  if (value <= 0.18) return new Color('#e5c15c').lerp(new Color('#ee884f'), (value - 0.08) / 0.1)
  return new Color('#ee884f').lerp(new Color('#d9363e'), Math.min(1, (value - 0.18) / 0.17))
}
