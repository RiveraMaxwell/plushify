/** Clipper helpers for the lab's audit — same library the app's nester uses. */
import ClipperLib from 'clipper-lib'
import type { Point } from './types'

/** 1e4 units/cm is 1 µm: fine enough for a 0.5 cm gap, coarse enough to stay fast. */
const OFFSET_SCALE = 1e4

/**
 * Outward offset by `distance` cm; keeps the largest loop (same contract as the app's nester).
 * `round: true` joins corners with a true arc instead of a miter spike — that is what the
 * audit needs, because a miter tip can reach `2 × distance` past a sharp corner and would
 * report a gap shortfall that is not there.
 */
export function offsetLoop(points: Point[], distance: number, options: { round?: boolean } = {}): Point[] {
  if (!distance) return points
  const path = points.map(({ x, y }) => ({ X: Math.round(x * OFFSET_SCALE), Y: Math.round(y * OFFSET_SCALE) }))
  const offsetter = new ClipperLib.ClipperOffset(2, (options.round ? 0.01 : 0.25) * OFFSET_SCALE)
  offsetter.AddPath(path, options.round ? ClipperLib.JoinType.jtRound : ClipperLib.JoinType.jtMiter, ClipperLib.EndType.etClosedPolygon)
  const output: ClipperLib.Paths = []
  offsetter.Execute(output, distance * OFFSET_SCALE)
  if (!output.length) return points
  const largest = output.reduce((best, candidate) => Math.abs(ClipperLib.Clipper.Area(candidate)) > Math.abs(ClipperLib.Clipper.Area(best)) ? candidate : best)
  return largest.map(({ X, Y }) => ({ x: X / OFFSET_SCALE, y: Y / OFFSET_SCALE }))
}

/** Area of the intersection of two loops, cm². */
export function intersectionArea(a: Point[], b: Point[]): number {
  const clipper = new ClipperLib.Clipper()
  clipper.AddPaths([toPath(a)], ClipperLib.PolyType.ptSubject, true)
  clipper.AddPaths([toPath(b)], ClipperLib.PolyType.ptClip, true)
  const output: ClipperLib.Paths = []
  if (!clipper.Execute(ClipperLib.ClipType.ctIntersection, output, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero)) return 0
  return output.reduce((sum, path) => sum + Math.abs(ClipperLib.Clipper.Area(path)), 0) / (OFFSET_SCALE * OFFSET_SCALE)
}

const toPath = (points: Point[]): { X: number; Y: number }[] =>
  points.map(({ x, y }) => ({ X: Math.round(x * OFFSET_SCALE), Y: Math.round(y * OFFSET_SCALE) }))
