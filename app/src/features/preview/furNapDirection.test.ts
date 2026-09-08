import { describe, expect, it } from 'vitest'
import { resolveFurNap } from './furNapDirection'
import { applyUvMap, mirroredUvMaps, type UvLinearMap } from '../../geometry/uvMirror'
import type { PatternPiece, ProjectModel, Vec2, Vec3 } from '../../types/project'

// A template + a copy that inherits the template's authored direction. The copy itself carries no
// `direction` field; only the template does. `uvMaps` is what `createFurShell` also reads — for a
// mirrored copy it maps a UV vector from the template's UV frame into the copy's, which fixes the
// bug where fur bent the wrong way on mirrored pieces while the debug overlay pointed correctly.
const authored: [Vec2, Vec2] = [[0, 0], [1, 0]]
const pieces: PatternPiece[] = [
  { id: 0, displayId: 1, name: 'Body', faceIds: [0], colorId: 'main', rotation: 0, direction: authored },
  { id: 1, displayId: 2, name: 'Body mirror', faceIds: [1], colorId: 'main', rotation: 0, templateId: 0, mirrored: true },
  { id: 2, displayId: 3, name: 'Ear', faceIds: [], colorId: 'main', rotation: 0 },
  { id: 3, displayId: 4, name: 'Ear copy 2', faceIds: [], colorId: 'main', rotation: 0, templateId: 2 },
  { id: 4, displayId: 5, name: 'Bald', faceIds: [], colorId: 'main', rotation: 0, direction: [[0, 0], [0, 0]] },
]
const byId = new Map(pieces.map((piece) => [piece.id, piece]))

describe('resolveFurNap', () => {
  it("returns the template's own direction, normalized", () => {
    expect(resolveFurNap(0, byId, undefined)).toEqual([1, 0])
    expect(resolveFurNap(0, byId, new Map())).toEqual([1, 0])
  })

  it('is normalized when the authored vector is longer than 1', () => {
    const pieces2 = [{ ...pieces[0], direction: [[0, 0], [3, 4]] satisfies [Vec2, Vec2] }]
    const map = new Map(pieces2.map((piece) => [piece.id, piece]))
    const nap = resolveFurNap(0, map, undefined)!
    expect(nap[0]).toBeCloseTo(0.6, 5)
    expect(nap[1]).toBeCloseTo(0.8, 5)
  })

  it('copies inherit the template direction unchanged when no mirror map is present', () => {
    // Piece 1 is a mirrored copy. Without a `uvMaps` entry for its id, the raw template vector
    // passes through (this is the pre-fix behaviour — the mesh's own Jacobian used to be trusted
    // to flip it automatically, which fails whenever the unwrap doesn't mirror along u).
    expect(resolveFurNap(1, byId, undefined)).toEqual([1, 0])
  })

  it('remaps the copy direction through its UV mirror map', () => {
    // u-flip map: (du, dv) -> (-du, dv)
    const uvMaps = new Map<number, UvLinearMap>([[1, [-1, 0, 0, 1]]])
    expect(resolveFurNap(1, byId, uvMaps)).toEqual([-1, 0])
  })

  it('applies a rotation-via-mirror for a v-flip map (arrow lands on u, unchanged)', () => {
    // v-flip: +u direction is unchanged on the copy's own frame (this matters: the old hardcoded
    // u-flip would have reported du = -1 here and pointed the arrow backwards).
    const uvMaps = new Map<number, UvLinearMap>([[1, [1, 0, 0, -1]]])
    expect(resolveFurNap(1, byId, uvMaps)).toEqual([1, 0])
  })

  it('returns undefined when no direction is authored, and when the vector is degenerate', () => {
    expect(resolveFurNap(2, byId, undefined)).toBeUndefined() // Ear has no direction
    expect(resolveFurNap(3, byId, undefined)).toBeUndefined() // Copy of Ear inherits nothing
    expect(resolveFurNap(4, byId, undefined)).toBeUndefined() // Zero-length direction
    expect(resolveFurNap(999, byId, undefined)).toBeUndefined() // Unknown piece
  })

  it('prefers the template direction over any stale direction on the copy itself', () => {
    const pieces2: PatternPiece[] = [
      pieces[0], // template with direction = +U
      { ...pieces[1], direction: [[0, 0], [0, 1]] }, // stale direction field on the copy: ignored
    ]
    const map = new Map(pieces2.map((piece) => [piece.id, piece]))
    // Even if the copy had its own direction, resolution reads the TEMPLATE's (matches useDirectionTexture).
    expect(resolveFurNap(1, map, undefined)).toEqual([1, 0])
  })
})

describe('resolveFurNap end-to-end with a real mirrored mesh', () => {
  // Two triangles reflected across world x. Only the UV layout differs between cases, so the
  // measured map must follow the unwrap rather than assuming the mirror lands on u.
  const vertices: Vec3[] = [
    [1, 0, 0], [2, 0, 0], [1, 1, .5],
    [-1, 0, 0], [-2, 0, 0], [-1, 1, .5],
  ]
  const templateUvs: Vec2[] = [[.1, .1], [.3, .1], [.1, .3]]
  const model = (copyUvs: Vec2[]): ProjectModel => ({
    vertices,
    uvs: [...templateUvs, ...copyUvs],
    faces: [
      { vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 0 },
      { vertices: [3, 4, 5], uvs: [3, 4, 5], pieceId: 1, seamMask: 0 },
    ] as ProjectModel['faces'],
    originalSize: [4, 1, 1],
  })

  it('flips to -U on the u-mirrored copy', () => {
    const maps = mirroredUvMaps(model([[.9, .1], [.7, .1], [.9, .3]]), pieces)
    const nap = resolveFurNap(1, byId, maps)!
    expect(nap[0]).toBeCloseTo(-1, 5)
    expect(nap[1]).toBeCloseTo(0, 5)
  })

  it('leaves +U unchanged on a v-mirrored copy', () => {
    const maps = mirroredUvMaps(model([[.1, .9], [.3, .9], [.1, .7]]), pieces)
    const nap = resolveFurNap(1, byId, maps)!
    expect(nap[0]).toBeCloseTo(1, 5)
    expect(nap[1]).toBeCloseTo(0, 5)
  })

  it('matches what applyUvMap reports for the measured map (the same math the debug overlay runs)', () => {
    const maps = mirroredUvMaps(model([[.9, .1], [.7, .1], [.9, .3]]), pieces)
    const map = maps.get(1)!
    const mapped = applyUvMap(map, [1, 0])
    const normalized: Vec2 = [mapped[0] / Math.hypot(...mapped), mapped[1] / Math.hypot(...mapped)]
    expect(resolveFurNap(1, byId, maps)).toEqual(normalized)
  })
})