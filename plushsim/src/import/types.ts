// Copied subset of app/src/types/project.ts (Riverify). Keep field names in sync.
export type Vec2 = [number, number]
export type Vec3 = [number, number, number]

export interface MeshFace {
  vertices: [number, number, number]
  uvs: [number, number, number]
  pieceId: number
  seamMask: number
}

export interface PatternPiece {
  id: number
  /** Physical pieces share a templateId when one printable shape can produce each instance. */
  templateId?: number
  displayId: number
  name: string
  faceIds: number[]
  colorId: string
  mirrored?: boolean
  rotation: number
}

export interface ProjectModel {
  vertices: Vec3[]
  uvs: Vec2[]
  faces: MeshFace[]
  originalSize: Vec3
}

export function meshEdgeKey(a: number, b: number): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`
}

/** Every edge whose UV seam mask is set, for the same reason the editor shows them. */
export function seamEdgesFromModel(model: ProjectModel): string[] {
  const edges = new Set<string>()
  model.faces.forEach((face) => {
    for (let edge = 0; edge < 3; edge++) {
      if (face.seamMask & (1 << edge)) edges.add(meshEdgeKey(face.vertices[edge], face.vertices[(edge + 1) % 3]))
    }
  })
  return [...edges].sort()
}

export function representativePieceId(pattern: PatternPiece[], pieceId: number): number {
  const piece = pattern.find((candidate) => candidate.id === pieceId)
  return piece?.templateId ?? piece?.id ?? pieceId
}
