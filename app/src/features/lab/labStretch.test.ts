import { describe, expect, it } from 'vitest'
import type { ProjectModel, Vec2, Vec3 } from '../../types/project'
import { calculateLabStretch } from './labStretch'

// A 3D unit right triangle (area 0.5). UVs at scale s give UV area s^2/2, so ratio = 1/s^2.
const V0: Vec3 = [0, 0, 0]
const V1: Vec3 = [1, 0, 0]
const V2: Vec3 = [0, 1, 0]

function face(index: number, pieceId: number) {
  return {
    vertices: [index * 3, index * 3 + 1, index * 3 + 2] as [number, number, number],
    uvs: [index * 3, index * 3 + 1, index * 3 + 2] as [number, number, number],
    pieceId,
    seamMask: 7,
  }
}

/** piece0 = 3 faces at ratio 1; piece1 = 2 faces at ratio 1 + 1 outlier at ratio 10. */
function artifactModel(): ProjectModel {
  const vertices: Vec3[] = []
  const uvs: Vec2[] = []
  const faces = [] as ReturnType<typeof face>[]
  const scales = [1, 1, 1, 1, 1, 1 / Math.sqrt(10)]
  const pieces = [0, 0, 0, 1, 1, 1]
  scales.forEach((s, i) => {
    vertices.push(V0, V1, V2)
    uvs.push([0, 0], [s, 0], [0, s])
    faces.push(face(i, pieces[i]))
  })
  return { vertices, uvs, faces, originalSize: [1, 1, 1] }
}

describe('calculateLabStretch', () => {
  it('scores a uniformly-scaled mesh 0 in both modes', () => {
    const vertices: Vec3[] = []
    const uvs: Vec2[] = []
    const faces = [] as ReturnType<typeof face>[]
    for (let i = 0; i < 6; i++) {
      vertices.push(V0, V1, V2)
      uvs.push([0, 0], [1, 0], [0, 1]) // ratio 1 on every face
      faces.push(face(i, i % 2))
    }
    const uniform: ProjectModel = { vertices, uvs, faces, originalSize: [1, 1, 1] }
    expect(calculateLabStretch(uniform, 'median').score).toBe(0)
    expect(calculateLabStretch(uniform, 'cv').score).toBe(0)
  })

  it('median localizes the outlier face; global-mean CV reddens the good faces', () => {
    const model = artifactModel()
    const median = calculateLabStretch(model, 'median')
    const cv = calculateLabStretch(model, 'cv')
    // Good faces (0 and 3) stay clean under the per-piece median baseline.
    expect(median.perFace[0]).toBe(0)
    expect(median.perFace[3]).toBe(0)
    // The outlier is the only face flagged.
    expect(median.perFace[5]).toBeCloseTo(Math.abs(Math.log(10)), 6)
    // Under global-mean CV the same good faces are pushed off zero (the all-red artifact).
    expect(cv.perFace[0]).toBeGreaterThan(0.1)
    expect(cv.perFace[3]).toBeGreaterThan(0.1)
    // Median isolates the distortion to the affected piece (pieceCount 2).
    expect(median.pieceCount).toBe(2)
  })

  it('twolayer marks a uniformly-bad piece hot (hidden in median) while healthy pieces stay near 0', () => {
    // Two healthy pieces (ratio 1) + one uniformly-squashed piece (ratio 4), like the real
    // all-red shape (one bad island among healthy islands). Layer A (median) reads the
    // squashed piece ≈ 0 because every face matches its own piece median — the piece-severity
    // term is what surfaces it. More healthy pieces than bad keeps the global median on the
    // healthy scale.
    const vertices: Vec3[] = []
    const uvs: Vec2[] = []
    const faces = [] as ReturnType<typeof face>[]
    // ratio = 1/s^2 → squashed piece uses uv scale 0.5 (ratio 4), healthy uses scale 1 (ratio 1).
    const scales = [1, 1, 1, 1, 0.5, 0.5]
    const pieces = [0, 0, 1, 1, 2, 2]
    scales.forEach((s, i) => {
      vertices.push(V0, V1, V2)
      uvs.push([0, 0], [s, 0], [0, s])
      faces.push(face(i, pieces[i]))
    })
    const model: ProjectModel = { vertices, uvs, faces, originalSize: [1, 1, 1] }

    const median = calculateLabStretch(model, 'median')
    const twolayer = calculateLabStretch(model, 'twolayer')
    // In median mode the uniformly-squashed piece reads ~0 (its own baseline equals its ratio).
    expect(median.perFace[4]).toBeCloseTo(0, 6)
    // In twolayer mode piece severity lifts it off zero.
    expect(twolayer.perFace[4]).toBeGreaterThan(0.1)
    // The healthy pieces stay at 0 (on the global median scale; Layer A was 0 too).
    expect(twolayer.perFace[0]).toBe(0)
    expect(twolayer.perFace[2]).toBe(0)
    // No global-mean leak: a healthy face is never pushed higher than the bad piece.
    expect(twolayer.perFace[0]).toBeLessThan(twolayer.perFace[4])
  })

  it('twolayer keeps a single outlier local and does not redden healthy faces', () => {
    const model = artifactModel()
    const twolayer = calculateLabStretch(model, 'twolayer')
    // Healthy faces stay clean — no global-mean CV leak.
    expect(twolayer.perFace[0]).toBe(0)
    expect(twolayer.perFace[3]).toBe(0)
    // The outlier is still the only face flagged.
    expect(twolayer.perFace[5]).toBeGreaterThan(0.1)
    expect(twolayer.worstFace).toBe(5)
  })

  it('lambda scales only piece severity, never healthy faces', () => {
    const vertices: Vec3[] = []
    const uvs: Vec2[] = []
    const faces = [] as ReturnType<typeof face>[]
    const scales = [1, 1, 1, 1, 0.5, 0.5]
    const pieces = [0, 0, 1, 1, 2, 2]
    scales.forEach((s, i) => {
      vertices.push(V0, V1, V2)
      uvs.push([0, 0], [s, 0], [0, s])
      faces.push(face(i, pieces[i]))
    })
    const model: ProjectModel = { vertices, uvs, faces, originalSize: [1, 1, 1] }
    const one = calculateLabStretch(model, 'twolayer', 1)
    const two = calculateLabStretch(model, 'twolayer', 2)
    expect(two.perFace[4]).toBeCloseTo(2 * one.perFace[4], 6)
    expect(two.perFace[0]).toBe(0)
    expect(two.perFace[2]).toBe(0)
  })

})
