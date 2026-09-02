import { Color } from 'three'
import { representativePieceId, type FabricColor, type PatternPiece, type ProjectModel } from '../../types/project'

const FALLBACK_COLOR = '#de543b'

/**
 * Build triangle-soup vertex positions and matching per-vertex RGB colors for a
 * snapshot of the plush. Colors follow the same rule as the editor's Model:
 * each face is painted with its representative piece's fabric color.
 */
export function coverMeshData(model: ProjectModel, pattern: PatternPiece[], fabrics: FabricColor[]): { positions: Float32Array; colors: Float32Array } {
  const fabricByPiece = new Map<number, string>() // keyed by piece.id (number)

  pattern.forEach((piece) => {
    const value = fabrics.find((fabric) => fabric.id === piece.colorId)?.value
    if (value) fabricByPiece.set(piece.id, value)
  })
  const positions: number[] = []
  const colors: number[] = []
  model.faces.forEach((face) => {
    const resolvedId = representativePieceId(pattern, face.pieceId)
    const color = new Color(fabricByPiece.get(resolvedId) ?? FALLBACK_COLOR)
    face.vertices.forEach((vertexId) => {
      positions.push(...model.vertices[vertexId])
      colors.push(color.r, color.g, color.b)
    })
  })
  return { positions: new Float32Array(positions), colors: new Float32Array(colors) }
}
