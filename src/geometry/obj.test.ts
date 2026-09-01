import { describe, expect, it } from 'vitest'
import { calculateStretch, ObjParseError, processObj } from './obj'
import type { MeshFace, Vec2, Vec3 } from '../types/project'

const QUAD = `
v 0 0 0
v 2 0 0
v 2 2 0
v 0 2 0
vt 0 0
vt 1 0
vt 1 1
vt 0 1
f 1/1 2/2 3/3 4/4
`

describe('processObj', () => {
  it('triangulates a quad, normalizes it, and detects one UV island', () => {
    const result = processObj(QUAD)
    expect(result.model.faces).toHaveLength(2)
    expect(result.pieces).toHaveLength(1)
    expect(result.model.originalSize).toEqual([2, 2, 0])
    expect(result.model.vertices[0]).toEqual([-0.5, -0.5, 0])
    expect(result.model.faces.map((face) => face.seamMask)).toEqual([3, 6])
    expect(result.distortion).toBe(0)
    expect(result.diagnostics.stretch.score).toBe(0)
    expect(result.diagnostics.quadCount).toBe(1)
  })

  it('supports negative indices', () => {
    const result = processObj(QUAD.replace('f 1/1 2/2 3/3 4/4', 'f -4/-4 -3/-3 -2/-2 -1/-1'))
    expect(result.model.faces[1].vertices).toEqual([0, 2, 3])
  })

  it('joins faces into an island when they share one UV coordinate', () => {
    const result = processObj(`${QUAD}\nvt 2 0\nvt 2 1\nf 1/3 2/5 4/6`)
    expect(result.pieces).toHaveLength(1)
  })

  it('links equal and mirrored islands and remaps their UV coordinates', () => {
    const result = processObj(`
v 0 0 0
v 2 0 0
v 0 1 0
vt 0 0
vt 2 0
vt 0 1
vt 3 0
vt 5 0
vt 3 1
vt 6 0
vt 6 1
vt 8 0
vt 9 0
vt 9 1
vt 11 0
f 1/1 2/2 3/3
f 1/4 2/5 3/6
f 1/7 2/8 3/9
f 1/10 2/11 3/12
`)
    expect(result.pieces).toHaveLength(4)
    expect(result.pieces.map((piece) => piece.templateId)).toEqual([0, 0, 0, 0])
    expect(result.pieces.map((piece) => piece.faceIds)).toEqual([[0], [1], [2], [3]])
    expect(result.model.faces.map((face) => face.pieceId)).toEqual([0, 1, 2, 3])
    const representativeUvs = new Set(result.model.faces[0].uvs)
    result.model.faces.slice(1).forEach((face) => expect(new Set(face.uvs)).toEqual(representativeUvs))
  })

  it('numbers printable templates by physical shape rather than UV scale', () => {
    const result = processObj(`
v 0 0 0
v 1 0 0
v 0 1 0
vt 0 0
vt 1 0
vt 0 1
vt 2 0
vt 4 0
vt 2 1
vt 5 0
vt 6 0
vt 5 1
vt 7 0
vt 9 0
vt 7 1
f 1/1 2/2 3/3
f 1/4 2/5 3/6
f 1/7 2/8 3/9
f 1/10 2/11 3/12
`)

    expect(result.pieces.map((piece) => piece.templateId)).toEqual([0, 0, 0, 0])
    expect(result.pieces.map((piece) => piece.name)).toEqual(['Piece 1', 'Piece 1 copy 2', 'Piece 1 copy 3', 'Piece 1 copy 4'])
  })

  it('calculates stretch from source UVs before equivalent-piece remapping', () => {
    const result = processObj(`
v 0 0 0
v 1 0 0
v 0 1 0
v 2 0 0
v 3 0 0
v 2 1 0
vt 0 0
vt 1 0
vt 0 1
vt 2 0
vt 3.5 0
vt 2.1666666667 0.4714045208
f 1/1 2/2 3/3
f 4/4 5/5 6/6
`)

    expect(result.pieces[1].templateId).toBe(0)
    expect(new Set(result.model.faces[1].uvs)).toEqual(new Set(result.model.faces[0].uvs))
    expect(result.unreducedModel.faces[1].uvs).toEqual([3, 4, 5])
    expect(result.diagnostics.stretch.perFace[0]).not.toBeCloseTo(result.diagnostics.stretch.perFace[1])
  })

  it('does not link pieces with different face counts', () => {
    const result = processObj(`
v 0 0 0
v 1 0 0
v 0 1 0
v 1 1 0
vt 0 0
vt 1 0
vt 0 1
vt 2 0
vt 3.01 0
vt 2 1
vt 4 0
vt 5 0
vt 5 1
vt 4 1
f 1/1 2/2 3/3
f 1/4 2/5 3/6
f 1/7 2/8 3/9
f 1/7 3/9 4/10
`)
    expect(result.pieces).toHaveLength(3)
    expect(result.pieces.map((piece) => piece.templateId)).toEqual([0, 0, 2])
  })

  it('does not reduce different 3D pieces merely because their UV outlines match', () => {
    const result = processObj(`
v 0 0 0
v 3 0 0
v 0 4 0
v 10 0 0
v 12 0 0
v 10 5 0
vt 0 0
vt 1 0
vt 0 1
vt 2 0
vt 3 0
vt 2 1
f 1/1 2/2 3/3
f 4/4 5/5 6/6
`)
    expect(result.pieces.map((piece) => piece.templateId)).toEqual([0, 1])
  })

  it('explains missing UV coordinates', () => {
    expect(() => processObj('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3')).toThrowError(ObjParseError)
    expect(() => processObj('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3')).toThrow('must include a UV index')
  })

  it('reports original-compatible stretch and degenerate UV faces', () => {
    const stretched = processObj(QUAD.replace('vt 1 1', 'vt 1 .25'))
    expect(stretched.diagnostics.stretch.score).toBeGreaterThan(0.2)
    const degenerate = processObj(QUAD.replace('vt 1 1', 'vt 1 0').replace('vt 0 1', 'vt 0 0'))
    expect(degenerate.diagnostics.stretch.score).toBe(Number.POSITIVE_INFINITY)
    expect(degenerate.diagnostics.stretch.degenerateFaces.length).toBeGreaterThan(0)
  })
})

describe('calculateStretch', () => {
  const vertices: Vec3[] = [[0, 0, 0], [1, 0, 0], [0, 1, 0]]
  const face: MeshFace = { vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 }

  it('is zero when every face shares the same 3D-to-UV area ratio', () => {
    // A single face always has ratio == mean, so the coefficient of variation is 0 (uniform UV scale).
    const scaled: Vec2[] = [[3, -2], [3, 2], [-1, -2]]
    const result = calculateStretch(vertices, scaled, [face])
    expect(result.score).toBeCloseTo(0)
    expect(result.perFace[0]).toBeCloseTo(0)
  })

  it('is blind to area-preserving shear (archived area-only metric)', () => {
    // 2x along one axis, 0.5x along the other: area is preserved but the face is badly sheared.
    // The archived metric measures area distortion only, so it cannot see this (known limitation).
    const sheared: Vec2[] = [[0, 0], [2, 0], [0, .5]]
    const result = calculateStretch(vertices, sheared, [face])
    expect(result.score).toBeCloseTo(0)
    expect(result.perFace[0]).toBeCloseTo(0)
  })

  it('scores a non-uniform UV map above zero and flags the worse face', () => {
    // Two faces: one packed at half UV scale (quarter UV area) -> ratio 4x the other.
    const faces = [face, { ...face, uvs: [3, 4, 5] } as MeshFace]
    const uvs: Vec2[] = [[0, 0], [1, 0], [0, 1], [0, 0], [1, 0], [0, .25]]
    const result = calculateStretch(vertices, uvs, faces)
    expect(result.score).toBeGreaterThan(0)
    expect(result.perFace[1]).toBeGreaterThan(result.perFace[0])
    expect(result.worstFace).toBe(1)
  })

  it('marks collapsed UV triangles as invalid', () => {
    const result = calculateStretch(vertices, [[0, 0], [1, 0], [2, 0]], [face])
    expect(result.score).toBe(Number.POSITIVE_INFINITY)
    expect(result.perFace[0]).toBe(Number.POSITIVE_INFINITY)
    expect(result.degenerateFaces).toEqual([0])
  })

  it('does not inflate o or redden good faces when a UV triangle collapses', () => {
    // Two identical 3D triangles; the second has a collapsed (zero-area) UV triangle. Its 3D area used
    // to inflate `o` and push the good face to the red end (perFace ≈ 0.5). The measurable guard excludes
    // it from `o`, so the good face stays white.
    const faces = [face, { ...face, uvs: [3, 4, 5] } as MeshFace]
    const uvs: Vec2[] = [[0, 0], [1, 0], [0, 1], [0, 0], [1, 0], [2, 0]]
    const result = calculateStretch(vertices, uvs, faces)
    expect(result.degenerateFaces).toEqual([1])
    expect(result.perFace[1]).toBe(Number.POSITIVE_INFINITY)
    expect(result.perFace[0]).toBeLessThan(0.3)   // NOT red (was 0.5 before the fix)
    expect(result.score).not.toBe(Number.POSITIVE_INFINITY)
  })
})
