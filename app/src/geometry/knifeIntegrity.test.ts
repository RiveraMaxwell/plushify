import { describe, expect, it } from 'vitest'
import { applyKnifeStroke } from './knifeCut'
import type { MeshFace, ProjectModel, Vec3 } from '../types/project'

function curvedPatch(): ProjectModel {
  const N = 4, vertices: Vec3[] = [], faces: MeshFace[] = [], uvs: [number, number][] = []
  for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) {
    const px = x / N - .5, py = y / N - .5
    vertices.push([px, py, 0.35 * Math.sin(px * 4) * Math.cos(py * 4)])
  }
  const at = (x: number, y: number) => y * (N + 1) + x
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const a = at(x, y), b = at(x + 1, y), c = at(x + 1, y + 1), d = at(x, y + 1)
    faces.push({ vertices: [a, b, c], uvs: [a, b, c], pieceId: 0, seamMask: 0 })
    faces.push({ vertices: [a, c, d], uvs: [a, c, d], pieceId: 0, seamMask: 0 })
  }
  faces.forEach((f) => f.uvs.forEach((uvId) => { uvs[uvId] = [vertices[uvId][0], vertices[uvId][1]] }))
  return { vertices, uvs: uvs.map((v) => v ?? [0, 0]), faces, originalSize: [1.2, 1.2, .8] }
}

function onFace(src: ProjectModel, faceId: number, w: [number, number, number]): [number, number, number] {
  const f = src.faces[faceId]
  return [0, 1, 2].map((axis) => w[0] * src.vertices[f.vertices[0]][axis] + w[1] * src.vertices[f.vertices[1]][axis] + w[2] * src.vertices[f.vertices[2]][axis]) as [number, number, number]
}

function plane(a: Vec3, b: Vec3, c: Vec3): { n: Vec3; d: number } {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  let nx = ab[1] * ac[2] - ab[2] * ac[1], ny = ab[2] * ac[0] - ab[0] * ac[2], nz = ab[0] * ac[1] - ab[1] * ac[0]
  const l = Math.hypot(nx, ny, nz) || 1
  nx /= l; ny /= l; nz /= l
  return { n: [nx, ny, nz], d: nx * a[0] + ny * a[1] + nz * a[2] }
}

describe('knife geometry intactness (3D curved)', () => {
  it('keeps every vertex on the source surface', () => {
    const source = curvedPatch()
    const start = onFace(source, 1, [.25, .45, .3])
    const end = onFace(source, 8, [.3, .5, .2])
    const result = applyKnifeStroke(source, { position: start, faceId: 1 }, { position: end, faceId: 8 })

    const planes = source.faces.map((f) => plane(source.vertices[f.vertices[0]], source.vertices[f.vertices[1]], source.vertices[f.vertices[2]]))
    let worst = 0
    for (const v of result.model.vertices) {
      const d = Math.min(...planes.map((p) => Math.abs(p.n[0] * v[0] + p.n[1] * v[1] + p.n[2] * v[2] - p.d)))
      worst = Math.max(worst, d)
    }
    let bad = 0, zero = 0, worstFace = 0
    for (const f of result.model.faces) {
      const [a, b, c] = f.vertices.map((id) => result.model.vertices[id])
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
      const cross = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]]
      if (Math.hypot(...cross) < 1e-12) { zero++; continue }
      // assign this result face to the source plane its vertices lie nearest
      let bestP = planes[0], bestD = Number.POSITIVE_INFINITY
      for (const p of planes) {
        const d = Math.abs(p.n[0] * a[0] + p.n[1] * a[1] + p.n[2] * a[2] - p.d) + Math.abs(p.n[0] * b[0] + p.n[1] * b[1] + p.n[2] * b[2] - p.d) + Math.abs(p.n[0] * c[0] + p.n[1] * c[1] + p.n[2] * c[2] - p.d)
        if (d < bestD) { bestD = d; bestP = p }
      }
      worstFace = Math.max(worstFace, bestD)
      const agree = cross[0] * bestP.n[0] + cross[1] * bestP.n[1] + cross[2] * bestP.n[2]
      if (agree < 0) bad++
    }
    // Every new cut vertex sits exactly ON the source surface and every fan stays planar:
    expect(worst).toBeLessThan(1e-9)
    expect(worstFace).toBeLessThan(1e-9)
    expect(bad).toBe(0)
    expect(zero).toBe(0)
  })
})