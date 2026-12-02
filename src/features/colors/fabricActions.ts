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

/** Copies a fabric out of another project: same name, colour and fur, fresh id so the copy is independent. */
export function importFabric(colors: FabricColor[], source: FabricColor): FabricColor[] {
  return [...colors, { ...source, id: `fabric-${crypto.randomUUID()}` }]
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

/** Paints a piece; with symmetric (default) also every copy sharing its template. */
export function paintPiece(pattern: PatternPiece[], pieceId: number, colorId: string, symmetric = true): PatternPiece[] {
  if (!symmetric) return pattern.map((piece) => (piece.id === pieceId ? { ...piece, colorId } : piece))
  const representativeId = representativePieceId(pattern, pieceId)
  return pattern.map((piece) => (representativePieceId(pattern, piece.id) === representativeId ? { ...piece, colorId } : piece))
}
