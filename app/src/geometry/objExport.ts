import type { PatternPiece, ProjectModel } from '../types/project'

export function serializeCurrentObj(model: ProjectModel, pattern: PatternPiece[]): string {
  const lines = ['# Exported by Stitchform']
  model.vertices.forEach((vertex) => lines.push(`v ${vertex.join(' ')}`))
  model.uvs.forEach((uv) => lines.push(`vt ${uv.join(' ')}`))

  const groupedFaces = new Map<number, number[]>()
  model.faces.forEach((face, faceId) => {
    groupedFaces.set(face.pieceId, [...(groupedFaces.get(face.pieceId) ?? []), faceId])
  })

  groupedFaces.forEach((faceIds, pieceId) => {
    const piece = pattern.find((candidate) => candidate.id === pieceId)
    lines.push(`g ${sanitizeObjGroupName(piece?.name || `Piece ${pieceId + 1}`)}`)
    faceIds.forEach((faceId) => {
      const face = model.faces[faceId]
      lines.push(`f ${face.vertices.map((vertexId, corner) => `${vertexId + 1}/${face.uvs[corner] + 1}`).join(' ')}`)
    })
  })

  return `${lines.join('\n')}\n`
}

export function sanitizeObjGroupName(name: string): string {
  return name.trim().replace(/\s+/g, '_').replace(/[^A-Za-z0-9_.-]/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '') || 'Piece'
}

export function currentObjFileName(projectName: string): string {
  const base = projectName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'plush'
  return `${base}-current.obj`
}

export function downloadCurrentObj(projectName: string, model: ProjectModel, pattern: PatternPiece[]): void {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([serializeCurrentObj(model, pattern)], { type: 'text/plain;charset=utf-8' }))
  link.download = currentObjFileName(projectName)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 0)
}