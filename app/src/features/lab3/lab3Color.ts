import { Color } from 'three'

/**
 * Stretch lab 3 — normalized heatmap color.
 *
 * Maps a per-face stretch value (>= 1, Infinity = degenerate) through a green -> yellow ->
 * orange -> red gradient driven by a *per-document min/max range* instead of hard absolute
 * thresholds. This fixes the "all red / all green" clipping of value-thresholded gradients:
 * the range autoscalesto the loaded mesh's actual stretch distribution (or can be overridden
 * by user sliders later).
 *
 * Self-contained: lab 3 does not import from features/lab or features/lab2.
 */
const C_LOW = '#287f68'
const C_MID = '#62b790'
const C_YEL = '#e5c15c'
const C_ORG = '#ee884f'
const C_HIGH = '#d9363e'
const C_BAD = '#f04fc4' // magenta: degenerate / unmeasurable

export interface Lab3ColorRange {
  min: number   // inclusive, maps to low color (default 1 = undistorted)
  max: number   // inclusive, maps to high color (red)
}

/** Default range: undistorted (1.0) at low end, red at `max`. */
export function defaultRange(perFace: number[]): Lab3ColorRange {
  const finite = perFace.filter((v) => Number.isFinite(v) && v >= 1)
  if (!finite.length) return { min: 1, max: 2 }
  // max = 90th percentile of stretches so a few outliers don't redden everything; clamp >= min + margin.
  const sorted = [...finite].sort((a, b) => a - b)
  const p90 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))]
  const min = 1
  const max = Math.max(min + 0.5, p90)
  return { min, max }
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