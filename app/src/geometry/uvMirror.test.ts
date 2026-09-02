import { describe, expect, it } from 'vitest'
import { applyUvMap, mirroredUvMaps } from './uvMirror'
import type { PatternPiece, ProjectModel, Vec2, Vec3 } from '../types/project'

// Two triangles reflected across world x. Only the UV layout differs between cases, so the
// measured map must follow the unwrap rather than assuming the mirror lands on u.
const vertices: Vec3[] = [
  [1, 0, 0], [2, 0, 0], [1, 1, .5],
  [-1, 0, 0], [-2, 0, 0], [-1, 1, .5],
]

function model(templateUvs: Vec2[], copyUvs: Vec2[]): ProjectModel {
  return {
    vertices,
    uvs: [...templateUvs, ...copyUvs],
    faces: [
      { vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 },
      { vertices: [3, 4, 5], uvs: [3, 4, 5], pieceId: 1, seamMask: 7 },
    ] as ProjectModel['faces'],
    originalSize: [4, 1, 1],
  }
}

const pattern: PatternPiece[] = [
  { id: 0, displayId: 1, name: 'Body', faceIds: [0], colorId: 'main', rotation: 0 },
  { id: 1, displayId: 2, name: 'Body mirror', faceIds: [1], colorId: 'main', rotation: 0, templateId: 0, mirrored: true },
]

const template: Vec2[] = [[.1, .1], [.3, .1], [.1, .3]]

describe('mirroredUvMaps', () => {
  it('flips u when the unwrap mirrors the copy along u', () => {
    const maps = mirroredUvMaps(model(template, [[.9, .1], [.7, .1], [.9, .3]]), pattern)
    const map = maps.get(1)
    expect(map).toBeDefined()
    const [du, dv] = applyUvMap(map!, [1, 0])
    expect(du).toBeCloseTo(-1)
    expect(dv).toBeCloseTo(0)
  })

  it('flips v instead when the unwrap mirrors the copy along v', () => {
    const maps = mirroredUvMaps(model(template, [[.1, .9], [.3, .9], [.1, .7]]), pattern)
    const map = maps.get(1)
    expect(map).toBeDefined()
    // The old hardcoded u-flip would have reported du = -1 here, pointing the arrow backwards.
    const alongU = applyUvMap(map!, [1, 0])
    expect(alongU[0]).toBeCloseTo(1)
    expect(alongU[1]).toBeCloseTo(0)
    const alongV = applyUvMap(map!, [0, 1])
    expect(alongV[0]).toBeCloseTo(0)
    expect(alongV[1]).toBeCloseTo(-1)
  })

  it('ignores pieces that are not mirrored copies', () => {
    const unmirrored = pattern.map((piece) => ({ ...piece, mirrored: false }))
    expect(mirroredUvMaps(model(template, [[.9, .1], [.7, .1], [.9, .3]]), unmirrored).size).toBe(0)
  })
})
