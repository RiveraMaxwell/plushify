import { buildMirrorEdgeMap } from './mirror'
import type { PatternPiece, ProjectModel, Vec2 } from '../types/project'

/**
 * Row-major 2×2 linear map `[m00, m01, m10, m11]`:
 * `(u, v) -> (m00*u + m01*v, m10*u + m11*v)`.
 */
export type UvLinearMap = [number, number, number, number]

export function applyUvMap(map: UvLinearMap, vector: Vec2): Vec2 {
  return [map[0] * vector[0] + map[1] * vector[1], map[2] * vector[0] + map[3] * vector[1]]
}

/**
 * UV-space linear map from each mirrored copy's template into the copy, measured from the
 * mesh itself rather than assumed to be a u-flip: the mirror axis is auto-detected in world
 * space, so the reflection can land on any UV direction (and the unwrap may also rotate it).
 *
 * For every template face we find its mirror partner face through the shared vertex mapping,
 * then solve `M · E = F` where E/F are the two UV edge vectors of the template/partner
 * triangle. Averaging over the piece's faces absorbs per-triangle unwrap noise.
 *
 * ponytail: averaged per-face fit, not a least-squares solve — plenty for orienting an arrow;
 * upgrade to a proper fit if a heavily distorted unwrap ever skews the direction.
 */
/** A copy&flip piece: rendered from its template through a measured UV mirror map. */
export function isMirroredCopy(piece: PatternPiece): boolean {
  return piece.mirrored === true && piece.templateId !== undefined && piece.templateId !== piece.id
}

export function mirroredUvMaps(model: ProjectModel, pattern: PatternPiece[]): Map<number, UvLinearMap> {
  const maps = new Map<number, UvLinearMap>()
  const copies = pattern.filter(isMirroredCopy)
  if (!copies.length) return maps

  const mirror = buildMirrorEdgeMap(model)
  const faceByVertices = new Map<string, number>()
  model.faces.forEach((face, faceId) => faceByVertices.set(vertexKey(face.vertices), faceId))

  for (const copy of copies) {
    const template = pattern.find((candidate) => candidate.id === copy.templateId)
    if (!template) continue
    let sum: UvLinearMap = [0, 0, 0, 0], samples = 0

    for (const faceId of template.faceIds) {
      const face = model.faces[faceId]
      if (!face) continue
      const partners = face.vertices.map((vertexId) => mirror.vertexPartners[vertexId])
      if (partners.some((vertexId) => vertexId === undefined)) continue
      const partnerFace = model.faces[faceByVertices.get(vertexKey(partners as number[])) ?? -1]
      if (!partnerFace) continue
      // Match each template corner to the same corner of the partner triangle.
      const partnerUvs = partners.map((vertexId) => {
        const corner = partnerFace.vertices.indexOf(vertexId as number)
        return corner < 0 ? undefined : model.uvs[partnerFace.uvs[corner]]
      })
      const templateUvs = face.uvs.map((uvId) => model.uvs[uvId])
      if (partnerUvs.some((uv) => !uv) || templateUvs.some((uv) => !uv)) continue

      const fit = solveLinearMap(edges(templateUvs as Vec2[]), edges(partnerUvs as Vec2[]))
      if (!fit) continue
      sum = [sum[0] + fit[0], sum[1] + fit[1], sum[2] + fit[2], sum[3] + fit[3]]
      samples++
    }

    if (samples) maps.set(copy.id, sum.map((value) => value / samples) as UvLinearMap)
  }
  return maps
}

/** The two triangle edge vectors leaving corner 0. */
function edges(uvs: Vec2[]): [Vec2, Vec2] {
  return [[uvs[1][0] - uvs[0][0], uvs[1][1] - uvs[0][1]], [uvs[2][0] - uvs[0][0], uvs[2][1] - uvs[0][1]]]
}

/** `M = F · E⁻¹`, or undefined when the source triangle is degenerate in UV space. */
function solveLinearMap([e1, e2]: [Vec2, Vec2], [f1, f2]: [Vec2, Vec2]): UvLinearMap | undefined {
  const det = e1[0] * e2[1] - e2[0] * e1[1]
  if (Math.abs(det) < 1e-12) return undefined
  return [
    (f1[0] * e2[1] - f2[0] * e1[1]) / det, (f2[0] * e1[0] - f1[0] * e2[0]) / det,
    (f1[1] * e2[1] - f2[1] * e1[1]) / det, (f2[1] * e1[0] - f1[1] * e2[0]) / det,
  ]
}

function vertexKey(vertices: number[]): string {
  return [...vertices].sort((a, b) => a - b).join(':')
}
