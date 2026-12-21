import { analyzeStretch } from '../../geometry/stretch'
import type { ProjectModel } from '../../types/project'

/**
 * Stretch lab 3 — per-face stretch, calibrated per piece.
 *
 * Uses the shared engine in `geometry/stretch.ts`: principal stretches
 * s1/s2 of the UV->3D deformation gradient, divided by one robust scale per
 * piece so atlas packing density is not mistaken for distortion.
 *
 * The previous local implementation had two compounding defects: it
 * transposed the UV edge-matrix inverse (a perfect triangle reported
 * stretch ~= 1.618), and it never calibrated scale (a perfect but uniformly
 * scaled island reported stretch equal to its scale factor). Together they
 * made healthy UVs read red.
 *
 * `perFace` is exp(log distortion): 1 = undistorted, 1.2 = 20% worst-case
 * length error. `score` is the area-weighted RMS log distortion.
 */
export interface Lab3StretchResult {
  perFace: number[]
  score: number
  worstFace: number
  faceCount: number
  measurable: number
  /** Largest per-piece scale mismatch (log units), reported separately. */
  maxScaleMismatch: number
}

export function calculateLab3Stretch(model: ProjectModel): Lab3StretchResult {
  const analysis = analyzeStretch(model, (faceId) => model.faces[faceId].pieceId)
  const perFace = analysis.perFace.map((value) => (Number.isFinite(value) ? Math.exp(value) : value))
  return {
    perFace,
    score: analysis.score,
    worstFace: analysis.worstFace,
    faceCount: model.faces.length,
    measurable: perFace.filter((value) => Number.isFinite(value)).length,
    maxScaleMismatch: analysis.maxScaleMismatch,
  }
}
