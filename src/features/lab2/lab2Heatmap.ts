import { Color } from 'three'
import type { ChannelId, FaceMeasurements } from './lab2Types'

/**
 * Display normalization (operation 3, Phase 5 firewall). Maps a channel value to a
 * green -> yellow -> orange -> red gradient (same palette lineage as Lab 1's
 * `labColor.ts`, ported for visual parity). Non-finite / flagged faces render magenta.
 * This is display only — it never rewrites stored measurement values.
 */

const C_LOW = '#287f68'
const C_MID = '#62b790'
const C_YEL = '#e5c15c'
const C_ORG = '#ee884f'
const C_HIGH = '#d9363e'
const C_BAD = '#f04fc4' // magenta: degenerate / singular / unmeasurable
const C_FLAT = '#c9c9c9' // neutral grey: no heatmap / measurable-and-zero

/** Fixed display range per channel (log or linear), documented so the legend can state it. */
/**
 * Fixed physical ranges: 0 is always undistorted (green) on every channel.
 * The area channel is displayed as |log(area ratio)| after calibration, so a
 * perfect ratio of 1 reads 0/green; the old 0.7-1.4 linear range painted a
 * perfect face yellow and compressed faces greener than perfect ones.
 */
export const CHANNEL_VIEW: Record<ChannelId, { label: string; min: number; max: number; kind: 'log' | 'linear' }> = {
  area: { label: 'Area', min: 0, max: 0.35, kind: 'log' },
  length: { label: 'Length', min: 0, max: 0.35, kind: 'log' },
  angle: { label: 'Angle', min: 0, max: 0.5, kind: 'linear' },
  directional: { label: 'Directional', min: 0, max: 0.7, kind: 'log' },
  shear: { label: 'Shear', min: 0, max: 0.5, kind: 'linear' },
}

/** Map one channel value to a color. `t` in [0,1] drives the gradient. */
export function heatmapColorForValue(value: number, min: number, max: number): Color {
  if (!Number.isFinite(value)) return new Color(C_BAD)
  const span = Math.max(1e-9, max - min)
  const t = Math.max(0, Math.min(1, (value - min) / span))
  return gradientAt(t)
}

export function channelColor(measurements: FaceMeasurements, channel: ChannelId, faceId: number): Color {
  const chan = measurements.channels[channel]
  const flag = measurements.flags[faceId]
  if (flag !== 'measurable') return new Color(C_BAD)
  const value = chan.values[faceId]
  const view = CHANNEL_VIEW[channel]
  return heatmapColorForValue(value, view.min, view.max)
}

export function neutralColor(): Color {
  return new Color(C_FLAT)
}

export function badColor(): Color {
  return new Color(C_BAD)
}

function gradientAt(t: number): Color {
  if (t <= 0.25) return new Color(C_LOW).lerp(new Color(C_MID), t / 0.25)
  if (t <= 0.5) return new Color(C_MID).lerp(new Color(C_YEL), (t - 0.25) / 0.25)
  if (t <= 0.75) return new Color(C_YEL).lerp(new Color(C_ORG), (t - 0.5) / 0.25)
  return new Color(C_ORG).lerp(new Color(C_HIGH), Math.min(1, (t - 0.75) / 0.25))
}
