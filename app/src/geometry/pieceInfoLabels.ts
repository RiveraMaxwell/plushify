import { type PatternPiece, type ProjectModel, type Vec2 } from '../types/project'

export type PieceInfoMode = 'id' | 'name'

export interface PieceInfoLabel {
  pieceId: number
  text: string
  cx: number
  cy: number
  fontSize: number
  triangles: [number, number][][]
}

/** A font this small is unreadable; the piece is skipped instead of painting a smear. */
export const PIECE_LABEL_MIN_FONT = 5

const flip = (uv: Vec2, size: number): [number, number] => [uv[0] * size, (1 - uv[1]) * size]

export function computePieceInfoLabels(
  model: ProjectModel, pattern: PatternPiece[], mode: PieceInfoMode, size: number,
): PieceInfoLabel[] {
  const labels: PieceInfoLabel[] = []
  pattern.forEach((piece) => {
    const triangles: [number, number][][] = []
    let minX = Number.POSITIVE_INFINITY, maxX = Number.NEGATIVE_INFINITY
    let minY = Number.POSITIVE_INFINITY, maxY = Number.NEGATIVE_INFINITY
    piece.faceIds.forEach((faceId) => {
      const face = model.faces[faceId]
      const pts = face?.uvs.map((uvId) => flip(model.uvs[uvId], size))
      if (!pts || pts.some((p) => !p.every(Number.isFinite))) return
      triangles.push(pts)
      pts.forEach(([x, y]) => {
        minX = Math.min(minX, x); maxX = Math.max(maxX, x)
        minY = Math.min(minY, y); maxY = Math.max(maxY, y)
      })
    })
    if (!triangles.length || !Number.isFinite(minX)) return
    const fontSize = 0.4 * Math.min(maxX - minX, maxY - minY)
    if (fontSize < PIECE_LABEL_MIN_FONT) return
    labels.push({
      pieceId: piece.id,
      text: mode === 'id' ? `#${piece.displayId}` : piece.name,
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
      fontSize,
      triangles,
    })
  })
  return labels
}
