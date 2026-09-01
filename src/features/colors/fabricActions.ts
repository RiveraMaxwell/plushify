import { representativePieceId } from '../../types/project'
import type { FabricColor, PatternPiece } from '../../types/project'

const NEW_FABRIC_COLORS = ['#e9b44c', '#4f8f83', '#8d5b4c', '#d96b4f']

export function addFabric(colors: FabricColor[]): FabricColor[] {
  const number = colors.length + 1
  return [...colors, {
    id: `fabric-${crypto.randomUUID()}`,
    name: `Fabric ${number}`,
    value: NEW_FABRIC_COLORS[(number - 2) % NEW_FABRIC_COLORS.length],
  }]
}

export function removeFabric(colors: FabricColor[], pattern: PatternPiece[], colorId: string) {
  if (colors.length === 1) return { colors, pattern }
  const nextColors = colors.filter((fabric) => fabric.id !== colorId)
  const fallbackId = nextColors[0].id
  return {
    colors: nextColors,
    pattern: pattern.map((piece) => piece.colorId === colorId ? { ...piece, colorId: fallbackId } : piece),
  }
}

/** Paints a piece and every copy that shares its template. */
export function paintPiece(pattern: PatternPiece[], pieceId: number, colorId: string): PatternPiece[] {
  const representativeId = representativePieceId(pattern, pieceId)
  return pattern.map((piece) => (representativePieceId(pattern, piece.id) === representativeId ? { ...piece, colorId } : piece))
}
