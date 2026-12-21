import { describe, expect, it } from 'vitest'
import { flattenLscm } from './lscm'
import { analyzeStretch } from './stretch'
import type { ProjectModel, Vec2, Vec3 } from '../types/project'

function faceModel(vertices: Vec3[], faces: [number, number, number][]): ProjectModel {
  const uvs: Vec2[] = []
  return {
    vertices,
    uvs,
    faces: faces.map((tri) => {
      // Three placeholder UVs per face (LSCM overwrites them all, so contents are irrelevant).
      const first = uvs.length
      uvs.push([0, 0], [1, 0], [0, 1])
      return { vertices: tri, uvs: [first, first + 1, first + 2] as [number, number, number], pieceId: 0, seamMask: 7 }
    }),
    originalSize: [1, 1, 1],
  }
}

/** Sum of |3D interior angle − UV interior angle| over a triangle's three corners, full dimension. */
function angleError(t3: number[][], t2: number[][]): number {
  const angle = (apex: number[], from: number[], to: number[]) => {
    const dim = apex.length
    const v1 = Array.from({ length: dim }, (_, k) => from[k] - apex[k])
    const v2 = Array.from({ length: dim }, (_, k) => to[k] - apex[k])
    const dot = v1.reduce((sum, value, k) => sum + value * v2[k], 0)
    let crossSq: number
    if (dim === 3) {
      const cx = v1[1] * v2[2] - v1[2] * v2[1], cy = v1[2] * v2[0] - v1[0] * v2[2], cz = v1[0] * v2[1] - v1[1] * v2[0]
      crossSq = cx * cx + cy * cy + cz * cz
    } else {
      crossSq = (v1[0] * v2[1] - v1[1] * v2[0]) ** 2
    }
    return Math.atan2(Math.sqrt(crossSq), dot)
  }
  return t3.reduce((sum, _, i) => sum + Math.abs(angle(t3[i], t3[(i + 1) % 3], t3[(i + 2) % 3]) - angle(t2[i], t2[(i + 1) % 3], t2[(i + 2) % 3])), 0)
}

describe('flattenLscm', () => {
  it('maps a lone curved triangle conformally (angle error ~0)', () => {
    // A single triangle is always exactly conformal (any triangle maps by a similarity), so its UV
    // angles must match the 3D angles. Isolates the constraint + solve from multi-face coupling.
    const vertices: Vec3[] = [[0, 0, 0], [1, 0, 0.6], [0.2, 1, 0.3]] // tilted, not axis-aligned
    const model = faceModel(vertices, [[0, 1, 2]])
    const uv = flattenLscm(model, [0])!
    const err = angleError(vertices as unknown as number[][], [0, 1, 2].map((id) => uv.get(id)! as number[]))
    expect(err).toBeLessThan(0.01)
  })

  it('maps a flat right triangle to a similar right triangle (no distortion)', () => {
    const model = faceModel([[0, 0, 0], [1, 0, 0], [0, 1, 0]], [[0, 1, 2]])
    const uv = flattenLscm(model, [0])!
    const p = [0, 1, 2].map((i) => uv.get(i)!)
    const area = Math.abs((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1])) / 2
    expect(area).toBeCloseTo(0.5, 4) // same as the 3D triangle
  })

  it('couples two triangles of a flat quad consistently (angle error ~0)', () => {
    // Two halves of one flat unit square. If shared-vertex coupling is correct both land in one
    // consistent layout with ~0 angle error; disagreement would mean the per-triangle constraints
    // fight across the shared edge.
    const vertices: Vec3[] = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]]
    const faces: [number, number, number][] = [[0, 1, 2], [0, 2, 3]]
    const model = faceModel(vertices, faces)
    const uv = flattenLscm(model, [0, 1])!
    const err = faces.reduce((sum, tri) => sum + angleError(
      tri.map((id) => vertices[id] as unknown as number[]),
      tri.map((id) => uv.get(id)! as number[]),
    ), 0)
    expect(err).toBeLessThan(0.01)
  })

  it('unrolls a half-cylinder (developable) exactly where planar-drop collapses its walls', () => {
    // A half-cylinder (axis along X, curved in YZ) is DEVELOPABLE — zero Gaussian curvature — so a
    // conformal map lays it flat with ~zero angle error. A planar axis-drop onto XY collapses the
    // near-vertical walls (normal along Y) to a line -> large distortion. That collapse is exactly
    // the nearZero->all-red mechanism this flattener replaces, so this is the honest LSCM-vs-planar
    // discriminator: a curved patch that CAN be flattened exactly, where the planar drop visibly fails.
    const vertices: Vec3[] = []
    const faces: [number, number, number][] = []
    const segments = 10 // quads around the half (11 columns: theta 0..PI inclusive, no wrap)
    const rings = 4
    for (let ring = 0; ring <= rings; ring++) {
      for (let step = 0; step <= segments; step++) {
        const theta = (step / segments) * Math.PI
        vertices.push([ring / rings, Math.sin(theta), Math.cos(theta)])
      }
    }
    const id = (ring: number, step: number) => ring * (segments + 1) + step
    for (let ring = 0; ring < rings; ring++) {
      for (let step = 0; step < segments; step++) {
        faces.push([id(ring, step), id(ring + 1, step), id(ring + 1, step + 1)])
        faces.push([id(ring, step), id(ring + 1, step + 1), id(ring, step + 1)])
      }
    }
    const model = faceModel(vertices, faces)
    const uv = flattenLscm(model, faces.map((_, i) => i))!
    const perFace = faces.map((tri) => angleError(
      tri.map((vid) => vertices[vid] as unknown as number[]),
      tri.map((vid) => uv.get(vid)! as number[]),
    ))
    const planarPerFace = faces.map((tri) => angleError(
      tri.map((vid) => vertices[vid] as unknown as number[]),
      tri.map((vid) => [vertices[vid][0], vertices[vid][1]] as number[]), // drop Z
    ))
    // LSCM unrolls the developable half-cylinder almost exactly; planar-drop collapses the walls.
    expect(Math.max(...perFace)).toBeLessThan(0.05)
    expect(perFace.reduce((a, b) => a + b, 0)).toBeLessThan(planarPerFace.reduce((a, b) => a + b, 0))
  })

  it('converges on a large curved patch instead of returning a folded map', () => {
    // Regression: CG from a zero start did not converge on real-sized pieces
    // (hundreds of faces), so the solver returned a folded map and every
    // piece fell back to the planar drop. Warm-starting from the authored
    // UVs fixes convergence; this dome is the smallest case that shows it.
    const n = 31
    const vertices: Vec3[] = []
    const uvs: Vec2[] = []
    const faces: ProjectModel['faces'] = []
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = -1 + (2 * i) / (n - 1)
        const y = -1 + (2 * j) / (n - 1)
        vertices.push([x, y, Math.sqrt(Math.max(0.01, 1.44 - x * x - y * y))])
        uvs.push([(x + 1) / 2, (y + 1) / 2])
      }
    }
    for (let j = 0; j < n - 1; j++) {
      for (let i = 0; i < n - 1; i++) {
        const a = j * n + i
        const b = a + 1
        const c = a + n
        const d = c + 1
        faces.push(
          { vertices: [a, b, d], uvs: [a, b, d], pieceId: 0, seamMask: 0 },
          { vertices: [a, d, c], uvs: [a, d, c], pieceId: 0, seamMask: 0 },
        )
      }
    }
    const model: ProjectModel = { vertices, uvs, faces, originalSize: [2, 2, 1] }
    const flat = flattenLscm(model, faces.map((_, i) => i))
    expect(flat).toBeDefined()
    const flattened: ProjectModel = {
      ...model,
      uvs: vertices.map((_, id) => flat!.get(id)!),
      faces: faces.map((face) => ({ ...face, uvs: face.vertices })),
    }
    const score = analyzeStretch(flattened, () => 0).score
    // Planar axis-drop scores ~0.50 on this dome; LSCM must be far below it.
    expect(score).toBeLessThan(0.2)
  })
})

