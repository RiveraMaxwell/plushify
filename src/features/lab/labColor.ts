import { Color } from 'three'

/** The shared green → yellow → orange → red gradient used by every stretch-heatmap variant.
 *  Non-finite (degenerate) faces render magenta. Ported verbatim from the archive so lab colors
 *  match what the Cutter used to show. */
export function heatmapColor(value: number): Color {
  if (!Number.isFinite(value)) return new Color('#f04fc4')
  if (value <= 0.05) return new Color('#287f68').lerp(new Color('#62b790'), value / 0.05)
  if (value <= 0.15) return new Color('#62b790').lerp(new Color('#e5c15c'), (value - 0.05) / 0.1)
  if (value <= 0.3) return new Color('#e5c15c').lerp(new Color('#ee884f'), (value - 0.15) / 0.15)
  return new Color('#ee884f').lerp(new Color('#d9363e'), Math.min(1, (value - 0.3) / 0.7))
}
