import { Color } from 'three'
import { representativePieceId, type PatternPiece } from '../import/types'

/** Flat fabric swatches; the piece id picks one, so neighbouring panels read as different parts. */
const PALETTE = ['#d96b4f', '#e0b04a', '#7fa96b', '#6f93b8', '#b2708f', '#c98f5b', '#8c86b5', '#5fa79b']

export function colorForPiece(pieceId: number): Color {
  return new Color(PALETTE[Math.abs(pieceId) % PALETTE.length])
}

/** One RGB triple per render corner, following the same representative-piece rule as Riverify. */
export function buildVertexColors(facePieces: Uint32Array, pattern: PatternPiece[]): Float32Array {
  const colors = new Float32Array(facePieces.length * 3)
  for (let corner = 0; corner < facePieces.length; corner++) {
    const color = colorForPiece(pattern.length ? representativePieceId(pattern, facePieces[corner]) : facePieces[corner])
    colors[corner * 3] = color.r
    colors[corner * 3 + 1] = color.g
    colors[corner * 3 + 2] = color.b
  }
  return colors
}
