// app/src/features/print/seamMarks.ts — first function
import type { MeshFace, PatternPiece } from '../../types/project'

export function getConnectedPatterns(
  faces: MeshFace[],
  pieces: PatternPiece[],
): (uvIdx: number) => number[] {
  const uvToFace: number[] = []
  faces.forEach((face, fi) => {
    face.uvs.forEach((uv) => { uvToFace[uv] = fi })
  })
  const nodeToFaces: number[][] = []
  faces.forEach((face, fi) => {
    face.vertices.forEach((v) => {
      (nodeToFaces[v] ??= []).push(fi)
    })
  })
  const faceToPiece: number[] = []
  const canonId = new Map(pieces.map((p, i) => [p.id, i]))
  pieces.forEach((piece, pi) => {
    const canon = piece.templateId !== undefined ? canonId.get(piece.templateId) ?? pi : pi
    piece.faceIds.forEach((fi) => { faceToPiece[fi] = canon })
  })
  return (uvIdx: number): number[] => {
    const fi = uvToFace[uvIdx]
    if (fi === undefined) return []
    const face = faces[fi]
    const corner = face.uvs.indexOf(uvIdx)
    if (corner < 0) return []
    const node = face.vertices[corner]
    const pieces = nodeToFaces[node]?.map((fi) => faceToPiece[fi]) ?? []
    return [...new Set(pieces)].sort((a, b) => a - b)
  }
}