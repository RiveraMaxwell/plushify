import { Color } from 'three'

/**
 * Stretch lab 3 — heatmap color over calibrated per-face stretch
 * (1 = undistorted). The default range is fixed in physical units:
 * green at 1.0, fully red at 1.42 (~42% worst-direction length error).
 *
 * It deliberately does NOT autoscale to the loaded mesh. The old
 * 90th-percentile autoscale guaranteed a reddest region on every model,
 * including a perfect one, which made the heatmap impossible to trust.
 */
const C_LOW = '#287f68'
const C_MID = '#62b790'
const C_YEL = '#e5c15c'
const C_ORG = '#ee884f'
const C_HIGH = '#d9363e'
const C_BAD = '#f04fc4' // magenta: degenerate / unmeasurable

export interface Lab3ColorRange {
  min: number // inclusive, maps to low color (1 = undistorted)
  max: number // inclusive, maps to high color (red)
}

/** Fixed default range; the argument is accepted for call-site compatibility. */
export function defaultRange(_perFace: number[] = []): Lab3ColorRange {
  return { min: 1, max: 1.42 }
}

export function lab3Color(value: number, range: Lab3ColorRange): Color {
  if (!Number.isFinite(value) || value < 1) return new Color(C_BAD)
  const span = Math.max(1e-6, range.max - range.min)
  const t = Math.max(0, Math.min(1, (value - range.min) / span))
  return gradientAt(t)
}

function gradientAt(t: number): Color {
  if (t <= 0.25) return new Color(C_LOW).lerp(new Color(C_MID), t / 0.25)
  if (t <= 0.5) return new Color(C_MID).lerp(new Color(C_YEL), (t - 0.25) / 0.25)
  if (t <= 0.75) return new Color(C_YEL).lerp(new Color(C_ORG), (t - 0.5) / 0.25)
  return new Color(C_ORG).lerp(new Color(C_HIGH), Math.min(1, (t - 0.75) / 0.25))
}
