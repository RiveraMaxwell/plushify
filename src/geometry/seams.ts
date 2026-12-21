import { meshEdgeKey, type DecorationElement, type MeshFace, type PatternPiece, type ProjectModel, type Vec2, type Vec3 } from '../types/project'
import { classifyMirroredPieces } from './mirror'
import { findEquivalentPieces } from './pieceEquivalence'
import { flattenLscm } from './lscm'
import { weightedMedian } from './stretch'

type EdgeUse = { faceId: number; edge: number }
type Anchor = { marking: DecorationElement; faceId: number; weights: Vec3 }
export type Projection = { faceIds: number[]; points: Map<number, Vec2>; coordinates: 'uv' | 'vertex' }

export interface SeamRebuildResult {
  model: ProjectModel
  pattern: PatternPiece[]
  markings: DecorationElement[]
  seamEdges: string[]
}

export function meshEdges(model: ProjectModel): Map<string, EdgeUse[]> {
  const result = new Map<string, EdgeUse[]>()
  model.faces.forEach((face, faceId) => {
    for (let edge = 0; edge < 3; edge++) {
      const key = meshEdgeKey(face.vertices[edge], face.vertices[(edge + 1) % 3])
      result.set(key, [...(result.get(key) ?? []), { faceId, edge }])
    }
  })
  return result
}

export interface SeamRebuildInput { model: ProjectModel; pattern: PatternPiece[]; markings: DecorationElement[] }

/**
 * Rebuilds UVs for the given cut graph. Pieces that keep a usable authored UV
 * island keep its shape, rescaled into model units; pieces that lose their
 * island are re-flattened with LSCM (`flattenComponent`), falling back to the
 * planar axis-drop only when LSCM cannot solve the patch.
 *
 * The planar axis-drop used to be the shipped projector. On curved regions it
 * collapses silhouette faces to near-zero UV area, which is real distortion
 * the heatmap then (correctly) painted red — the fix is to flatten properly,
 * not to tune the heatmap.
 */
export function rebuildFromSeams(project: SeamRebuildInput, requested: Iterable<string>): SeamRebuildResult {
  return rebuildFromSeamsWith(project, requested, flattenComponent)
}

/**
 * Same rebuild, but the caller supplies the re-projector for pieces that must
 * be re-laid-out. Used by the lab to A/B flatteners.
 */
export function rebuildFromSeamsWith(project: SeamRebuildInput, requested: Iterable<string>, projector: (model: ProjectModel, faceIds: number[]) => Projection): SeamRebuildResult {
  const edgeUses = meshEdges(project.model)
  const seams = new Set([...requested].filter((key) => edgeUses.has(key)))
  edgeUses.forEach((uses, key) => { if (uses.length === 1) seams.add(key) })
  const groups = faceComponents(project.model, edgeUses, seams)
  const anchors = project.markings.flatMap((marking) => markingAnchor(project, marking))
  const reuses = groups.map((faceIds) => reusableLayout(project.model, faceIds))
  const projections = groups.map((faceIds, pieceId) => reuses[pieceId] ? preserveComponent(project.model, faceIds) : projector(project.model, faceIds))
  pack(projections)

  const uvs: Vec2[] = []
  const faces: MeshFace[] = project.model.faces.map((face) => ({ ...face, uvs: [...face.uvs] as [number, number, number] }))
  projections.forEach((projection, pieceId) => {
    const uvIds = new Map<number, number>()
    projection.points.forEach((point, coordinateId) => uvIds.set(coordinateId, uvs.push(point) - 1))
    projection.faceIds.forEach((faceId) => {
      const source = project.model.faces[faceId]
      faces[faceId] = {
        ...source,
        pieceId,
        uvs: source[projection.coordinates === 'uv' ? 'uvs' : 'vertices'].map((coordinateId) => uvIds.get(coordinateId)!) as [number, number, number],
        seamMask: source.vertices.reduce((mask, vertexId, edge) => seams.has(meshEdgeKey(vertexId, source.vertices[(edge + 1) % 3])) ? mask | (1 << edge) : mask, 0),
      }
    })
  })
  const model = { ...project.model, uvs, faces }
  const pattern = buildPattern(project.pattern, groups)
  const matches = findEquivalentPieces(model, groups)
  matches.forEach((match, pieceId) => { pattern[pieceId].templateId = match?.representativeId ?? pieceId })
  assignDisplayIds(pattern)
  classifyMirroredPieces(model, pattern)
  const markings = anchors.flatMap((anchor) => migrateMarking(anchor, model, pattern))
  return { model, pattern, markings, seamEdges: [...seams].sort() }
}

const AREA_EPSILON = 1e-12

function uvFaceArea(model: ProjectModel, faceId: number): number {
  const [a, b, c] = model.faces[faceId].uvs.map((uvId) => model.uvs[uvId])
  if (!a || !b || !c) return 0
  return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2
}

export function faceComponents(model: ProjectModel, edges: Map<string, EdgeUse[]>, seams: Set<string>): number[][] {
  const neighbors = model.faces.map(() => [] as number[])
  edges.forEach((uses, key) => {
    if (seams.has(key) || uses.length !== 2) return
    neighbors[uses[0].faceId].push(uses[1].faceId)
    neighbors[uses[1].faceId].push(uses[0].faceId)
  })
  const remaining = new Set(model.faces.map((_, id) => id)), result: number[][] = []
  while (remaining.size) {
    const start = remaining.values().next().value as number, group: number[] = [], queue = [start]
    remaining.delete(start)
    while (queue.length) {
      const faceId = queue.pop()!
      group.push(faceId)
      neighbors[faceId].forEach((neighbor) => { if (remaining.delete(neighbor)) queue.push(neighbor) })
    }
    result.push(group.sort((a, b) => a - b))
  }
  return result
}

/**
 * Can this component keep the UVs it already has?
 *
 * Two conditions, and the second is the one that stops the heatmap from breaking on recalculation:
 *
 * 1. The component's UV corners form one connected island. A component stitched from two islands
 *    would reuse coordinates that no longer describe one flat sheet.
 * 2. Every face still has area in that layout. A previous rebuild may have written a planar
 *    projection, and a projection flattens any face whose normal is perpendicular to the drop axis
 *    to a line. Reusing those coordinates preserves the collapse forever: every later rebuild sees
 *    "already UV-connected", keeps the dead layout, and the reading stays broken even after the
 *    edit that caused it is undone. Re-projecting is the recovery path.
 */
function reusableLayout(model: ProjectModel, faceIds: number[]): boolean {
  return uvConnected(model, faceIds) && faceIds.every((faceId) => uvFaceArea(model, faceId) > AREA_EPSILON)
}

function uvConnected(model: ProjectModel, faceIds: number[]): boolean {
  if (faceIds.length < 2) return true
  const owners = new Map<string, number[]>()
  faceIds.forEach((faceId) => {
    const face = model.faces[faceId]
    for (let edge = 0; edge < 3; edge++) {
      // Key edges by UV *coordinates*, not UV indices: exporters routinely
      // duplicate a vt entry at the same coordinates, and index-keying made
      // such an island look disconnected, forcing a destructive re-projection
      // of perfectly good authored UVs.
      const a = uvCoordinateKey(model.uvs[face.uvs[edge]])
      const b = uvCoordinateKey(model.uvs[face.uvs[(edge + 1) % 3]])
      const key = a < b ? `${a}|${b}` : `${b}|${a}`
      owners.set(key, [...(owners.get(key) ?? []), faceId])
    }
  })
  const neighbors = new Map(faceIds.map((faceId) => [faceId, [] as number[]]))
  owners.forEach((uses) => {
    if (uses.length !== 2) return
    neighbors.get(uses[0])!.push(uses[1])
    neighbors.get(uses[1])!.push(uses[0])
  })
  const reached = new Set([faceIds[0]]), queue = [faceIds[0]]
  while (queue.length) neighbors.get(queue.pop()!)!.forEach((faceId) => { if (!reached.has(faceId)) { reached.add(faceId); queue.push(faceId) } })
  return reached.size === faceIds.length
}

function preserveComponent(model: ProjectModel, faceIds: number[]): Projection {
  // Rescale the authored island into model units before packing. Atlas UVs
  // live at arbitrary packing density while LSCM/planar pieces are produced
  // in model units; packing the two unit systems together (the old behaviour)
  // made relative piece sizes wrong no matter how good each flattening was.
  // The scale is the robust per-piece factor sqrt(median 3D-area/UV-area),
  // the same calibration the stretch heatmap removes before scoring shape.
  const scale = componentScale(model, faceIds)
  const coordinateIds = new Set(faceIds.flatMap((faceId) => model.faces[faceId].uvs))
  return {
    faceIds,
    points: new Map([...coordinateIds].map((uvId) => {
      const uv = model.uvs[uvId]
      return [uvId, [uv[0] * scale, uv[1] * scale] as Vec2]
    })),
    coordinates: 'uv',
  }
}

/** Uniform scale that brings a component's UVs into model units (1 if unknown). */
function componentScale(model: ProjectModel, faceIds: number[]): number {
  const entries: { value: number; weight: number }[] = []
  faceIds.forEach((faceId) => {
    const face = model.faces[faceId]
    const modelArea = triangleArea3d(
      model.vertices[face.vertices[0]],
      model.vertices[face.vertices[1]],
      model.vertices[face.vertices[2]],
    )
    const uvArea = uvFaceArea(model, faceId)
    if (modelArea > AREA_EPSILON && uvArea > AREA_EPSILON) {
      entries.push({ value: modelArea / uvArea, weight: modelArea })
    }
  })
  const medianRatio = weightedMedian(entries)
  return medianRatio !== undefined && medianRatio > AREA_EPSILON ? Math.sqrt(medianRatio) : 1
}

function triangleArea3d(a: Vec3, b: Vec3, c: Vec3): number {
  const ab = subtract3(b, a)
  const ac = subtract3(c, a)
  return Math.hypot(
    ab[1] * ac[2] - ab[2] * ac[1],
    ab[2] * ac[0] - ab[0] * ac[2],
    ab[0] * ac[1] - ab[1] * ac[0],
  ) / 2
}

function uvCoordinateKey(uv: Vec2 | undefined): string {
  if (!uv) return 'missing'
  const round = (value: number) => {
    const rounded = Math.round(value * 1e9) / 1e9
    return Object.is(rounded, -0) ? '0' : String(rounded)
  }
  return `${round(uv[0])},${round(uv[1])}`
}

// Fallback projector: each island is projected onto the plane where its
// area-weighted normal is strongest, then uniformly scaled so its total UV
// area matches its 3D area (keeping it in model units like every other
// piece). It still collapses curved silhouettes, which is why LSCM is the
// shipped path and this is only the fallback.
export function projectComponent(model: ProjectModel, faceIds: number[]): Projection {
  const normal: Vec3 = [0, 0, 0]
  faceIds.forEach((faceId) => {
    const face = model.faces[faceId], a = model.vertices[face.vertices[0]], b = model.vertices[face.vertices[1]], c = model.vertices[face.vertices[2]]
    const ab = subtract3(b, a), ac = subtract3(c, a)
    normal[0] += ab[1] * ac[2] - ab[2] * ac[1]
    normal[1] += ab[2] * ac[0] - ab[0] * ac[2]
    normal[2] += ab[0] * ac[1] - ab[1] * ac[0]
  })
  const drop = normal.map(Math.abs).indexOf(Math.max(...normal.map(Math.abs)))
  const axes = [0, 1, 2].filter((axis) => axis !== drop)
  const points = new Map<number, Vec2>()
  new Set(faceIds.flatMap((faceId) => model.faces[faceId].vertices)).forEach((vertexId) => {
    const vertex = model.vertices[vertexId]
    points.set(vertexId, [vertex[axes[0]], vertex[axes[1]]])
  })
  let modelArea = 0
  let projectedArea = 0
  faceIds.forEach((faceId) => {
    const face = model.faces[faceId]
    modelArea += triangleArea3d(
      model.vertices[face.vertices[0]],
      model.vertices[face.vertices[1]],
      model.vertices[face.vertices[2]],
    )
    const [a, b, c] = face.vertices.map((vertexId) => points.get(vertexId)!)
    projectedArea += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2
  })
  if (modelArea > AREA_EPSILON && projectedArea > AREA_EPSILON) {
    const scale = Math.sqrt(modelArea / projectedArea)
    points.forEach((point, vertexId) => points.set(vertexId, [point[0] * scale, point[1] * scale]))
  }
  return { faceIds, points, coordinates: 'vertex' }
}

/**
 * Shipped flattener: least-squares conformal map (LSCM) of one component to UV.
 *
 * This is the real unwrapping that `projectComponent` (planar axis-drop above) fails to do: LSCM
 * actually unrolls curvature, so a curved belly becomes a slightly lens-shaped panel instead of
 * being squashed flat. Falls back to the planar `projectComponent` when the patch cannot be solved
 * (degenerate / closed / solver failure / folded result), so callers never get an undefined result.
 */
export function flattenComponent(model: ProjectModel, faceIds: number[]): Projection {
  const flat = flattenLscm(model, faceIds)
  if (!flat) return projectComponent(model, faceIds)
  return { faceIds, points: flat, coordinates: 'vertex' }
}

/**
 * Force EVERY component through `projector` (ignore the reuse path) and lay the results out.
 *
 * This is the lab's "flatten everything with this projector" probe: `rebuildFromSeams` re-projects
 * only pieces that LOSE their UV island (the reuse path wins for unsplit pieces), so it can't show
 * what a given flattener does to a whole mesh. Re-projecting all pieces measures the projector's own
 * distortion end-to-end — the same worst case `projectComponent` hits on a curved belly. The result
 * is a ProjectModel whose uvs come entirely from `projector`, laid out like Apply would.
 */
export function reprojectAll(model: ProjectModel, projector: (model: ProjectModel, faceIds: number[]) => Projection): ProjectModel {
  const edgeUses = meshEdges(model)
  const seams = new Set<string>()
  edgeUses.forEach((uses, key) => {
    // Group by the model's actual pieces: boundary edges plus every edge
    // marked as a seam. Grouping by boundary alone merged a closed mesh into
    // one component, so "re-flatten every piece" tried to flatten the whole
    // closed surface at once and always fell back to the planar drop.
    if (uses.length === 1 || uses.some((use) => (model.faces[use.faceId].seamMask & (1 << use.edge)) !== 0)) {
      seams.add(key)
    }
  })
  const groups = faceComponents(model, edgeUses, seams)
  const projections = groups.map((faceIds) => projector(model, faceIds))
  pack(projections)

  const uvs: Vec2[] = []
  const faces: MeshFace[] = model.faces.map((face) => ({ ...face, uvs: [...face.uvs] as [number, number, number] }))
  projections.forEach((projection) => {
    const uvIds = new Map<number, number>()
    projection.points.forEach((point, coordinateId) => uvIds.set(coordinateId, uvs.push(point) - 1))
    projection.faceIds.forEach((faceId) => {
      const source = model.faces[faceId]
      faces[faceId] = { ...source, uvs: source[projection.coordinates === 'uv' ? 'uvs' : 'vertices'].map((coordinateId) => uvIds.get(coordinateId)!) as [number, number, number] }
    })
  })
  return { ...model, uvs, faces }
}

/** Lay out projected islands in a rough shelf order (translate only — no scaling, no rotation). */
export function pack(projections: Projection[]) {
  const gap = .08, target = Math.sqrt(projections.reduce((sum, item) => sum + bounds(item.points).area, 0) || 1)
  let x = 0, y = 0, rowHeight = 0
  projections.forEach((projection) => {
    const box = bounds(projection.points)
    if (x && x + box.width > target * 1.4) { x = 0; y += rowHeight + gap; rowHeight = 0 }
    projection.points.forEach((point, id) => projection.points.set(id, [point[0] - box.minX + x, point[1] - box.minY + y]))
    x += box.width + gap
    rowHeight = Math.max(rowHeight, box.height)
  })
}

/** Group faces into `PatternPiece`s by overlapping the previous pattern (keeps names/colors stable). */
export function buildPattern(previous: PatternPiece[], groups: number[][]): PatternPiece[] {
  const uses = new Map<number, number>()
  return groups.map((faceIds, id) => {
    const source = previous.map((piece) => ({ piece, overlap: piece.faceIds.filter((faceId) => faceIds.includes(faceId)).length })).sort((a, b) => b.overlap - a.overlap)[0]?.piece
    const copy = source ? uses.get(source.id) ?? 0 : 0
    if (source) uses.set(source.id, copy + 1)
    return { id, templateId: id, displayId: 0, name: source ? `${source.name}${copy ? ` ${copy + 1}` : ''}` : `Piece ${id + 1}`, faceIds, colorId: source?.colorId ?? 'fabric-1', rotation: source?.rotation ?? 0 }
  })
}

function assignDisplayIds(pattern: PatternPiece[]) {
  let nextId = 0
  pattern.forEach((piece) => {
    piece.displayId = piece.templateId === piece.id ? ++nextId : pattern.find((candidate) => candidate.id === piece.templateId)?.displayId ?? ++nextId
  })
}

function markingAnchor(project: SeamRebuildInput, marking: DecorationElement): Anchor[] {
  for (let faceId = 0; faceId < project.model.faces.length; faceId++) {
    const face = project.model.faces[faceId]
    const piece = project.pattern.find((candidate) => candidate.id === face.pieceId)
    if (face.pieceId !== marking.pieceId && piece?.templateId !== marking.pieceId) continue
    const triangle = face.uvs.map((id) => project.model.uvs[id])
    const weights = barycentric(marking.position, triangle[0], triangle[1], triangle[2])
    if (weights && weights.every((weight) => weight >= -1e-5)) return [{ marking, faceId, weights }]
  }
  return []
}

function migrateMarking(anchor: Anchor, model: ProjectModel, pattern: PatternPiece[]): DecorationElement[] {
  const face = model.faces[anchor.faceId]
  if (!face) return []
  const position = [0, 1].map((axis) => anchor.weights.reduce((sum, weight, corner) => sum + weight * model.uvs[face.uvs[corner]][axis], 0)) as Vec2
  const piece = pattern.find((candidate) => candidate.id === face.pieceId)
  return [{ ...anchor.marking, pieceId: piece?.templateId ?? face.pieceId, position }]
}

function barycentric(point: Vec2, a: Vec2, b: Vec2, c: Vec2): Vec3 | undefined {
  const denominator = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
  if (Math.abs(denominator) < 1e-12) return
  const first = ((b[1] - c[1]) * (point[0] - c[0]) + (c[0] - b[0]) * (point[1] - c[1])) / denominator
  const second = ((c[1] - a[1]) * (point[0] - c[0]) + (a[0] - c[0]) * (point[1] - c[1])) / denominator
  return [first, second, 1 - first - second]
}

function bounds(points: Map<number, Vec2>) {
  const values = [...points.values()], xs = values.map((point) => point[0]), ys = values.map((point) => point[1])
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys)
  const width = Math.max(maxX - minX, 1e-6), height = Math.max(maxY - minY, 1e-6)
  return { minX, minY, width, height, area: width * height }
}

function subtract3(a: Vec3, b: Vec3): Vec3 { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }