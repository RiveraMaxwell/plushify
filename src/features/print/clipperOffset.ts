import ClipperLib from 'clipper-lib'
import type { Vec2 } from '../../types/project'

/**
 * Robust closed-polygon allowance based on Clipper 6.4.2 integer geometry.
 * Coordinates are scaled before offsetting to retain sub-millimetre pattern
 * precision while avoiding floating-point intersection decisions.
 */
const SCALE = 1_000_000
const MITER_LIMIT = 2

export function offsetClosedPolygon(points: Vec2[], distanceCm: number): Vec2[] {
  if (!distanceCm || points.length < 3) return points.map((point) => [...point])
  const path = points.map(([x, y]) => ({ X: Math.round(x * SCALE), Y: Math.round(y * SCALE) }))
  if (path.some(({ X, Y }) => !Number.isSafeInteger(X) || !Number.isSafeInteger(Y))) return []
  const offsetter = new ClipperLib.ClipperOffset(MITER_LIMIT, 0.25 * SCALE)
  offsetter.AddPath(path, ClipperLib.JoinType.jtMiter, ClipperLib.EndType.etClosedPolygon)
  const output: ClipperLib.Paths = []
  offsetter.Execute(output, distanceCm * SCALE)
  if (!output.length) return []
  const largest = output.reduce((best, candidate) => Math.abs(ClipperLib.Clipper.Area(candidate)) > Math.abs(ClipperLib.Clipper.Area(best)) ? candidate : best)
  return largest.map(({ X, Y }) => [X / SCALE, Y / SCALE])
}