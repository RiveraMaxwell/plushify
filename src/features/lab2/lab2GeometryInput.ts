import type { ProjectModel } from '../../types/project'
import { LAB2_EPS, type FaceClass, type FaceTables, type GroupMode, type GroupTable } from './lab2Types'

/**
 * Geometry input layer — builds per-face position/UV corner arrays and classifies
 * every face up front (math spec section 1). Pure, sync, no React/three.
 * Corner `k` of face `i` sits at positions[9i+3k] / uvs[6i+2k] (face-major, non-indexed).
 */

export function buildFaceTables(model: ProjectModel, mode: GroupMode): FaceTables {
  const positions: number[] = []
  const uvs: number[] = []
  const flags: FaceClass[] = []

  for (const face of model.faces) {
    const a = model.vertices[face.vertices[0]]
    const b = model.vertices[face.vertices[1]]
    const c = model.vertices[face.vertices[2]]
    const ua = model.uvs[face.uvs[0]]
    const ub = model.uvs[face.uvs[1]]
    const uc = model.uvs[face.uvs[2]]

    const area3 = triangleArea3(a, b, c)
    const area2 = triangleArea2(ua, ub, uc)

    // Classification order = severity (math spec section 1).
    if (area3 <= LAB2_EPS) flags.push('degenerate3d')
    else if (area2 <= LAB2_EPS) flags.push('singularChart')
    else flags.push('measurable')

    for (const p of [a, b, c]) { positions.push(p[0], p[1], p[2]) }
    for (const q of [ua, ub, uc]) { uvs.push(q[0], q[1]) }
  }

  const groups: GroupTable =
    mode === 'piece'
      ? { mode, keyOf: (faceId) => model.faces[faceId]?.pieceId }
      : { mode, keyOf: componentKeyOf(model) }

  return {
    faceIds: Array.from({ length: model.faces.length }, (_, i) => i),
    positions, uvs, groups, flags,
  }
}

function triangleArea3(a: number[], b: number[], c: number[]): number {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
  const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx
  return Math.sqrt(cx * cx + cy * cy + cz * cz) / 2
}

function triangleArea2(a: number[], b: number[], c: number[]): number {
  return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2
}

/**
 * Face components over non-seam edges: two faces belong to the same component
 * when they share a mesh edge that is not marked as a seam on either face.
 * (This used to return a constant 0, so "component" grouping silently meant
 * "the whole mesh is one group".)
 */
function componentKeyOf(model: ProjectModel): (faceId: number) => number | undefined {
  const edgeUses = new Map<string, { faceId: number; seam: boolean }[]>()
  model.faces.forEach((face, faceId) => {
    for (let edge = 0; edge < 3; edge++) {
      const a = face.vertices[edge]
      const b = face.vertices[(edge + 1) % 3]
      const key = a < b ? `${a}:${b}` : `${b}:${a}`
      const uses = edgeUses.get(key)
      const use = { faceId, seam: (face.seamMask & (1 << edge)) !== 0 }
      if (uses) uses.push(use)
      else edgeUses.set(key, [use])
    }
  })
  const neighbours = model.faces.map(() => [] as number[])
  edgeUses.forEach((uses) => {
    if (uses.length !== 2 || uses.some((use) => use.seam)) return
    neighbours[uses[0].faceId].push(uses[1].faceId)
    neighbours[uses[1].faceId].push(uses[0].faceId)
  })
  const componentOf = new Array<number>(model.faces.length).fill(-1)
  let component = 0
  model.faces.forEach((_, start) => {
    if (componentOf[start] !== -1) return
    const queue = [start]
    componentOf[start] = component
    while (queue.length) {
      const faceId = queue.pop()!
      neighbours[faceId].forEach((neighbour) => {
        if (componentOf[neighbour] === -1) {
          componentOf[neighbour] = component
          queue.push(neighbour)
        }
      })
    }
    component++
  })
  return (faceId) => componentOf[faceId]
}
