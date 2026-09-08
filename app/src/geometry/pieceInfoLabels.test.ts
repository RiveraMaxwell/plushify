import { describe, expect, it } from 'vitest'
import { computePieceInfoLabels, type PieceInfoLabel } from './pieceInfoLabels'
import { mirroredUvMaps } from './uvMirror'
import type { PatternPiece, ProjectModel, Vec2, Vec3 } from '../types/project'

function model(uvs: Vec2[]): ProjectModel {
  const triangles: number[][] = []
  for (let f = 0; f < uvs.length / 3; f++) triangles.push([f * 3, f * 3 + 1, f * 3 + 2])
  const vertices: Vec3[] = uvs.map(([u, v]) => [u * 2, v * 2, 0])
  return {
    vertices,
    uvs,
    faces: triangles.map((t) => ({ vertices: t as [number, number, number], uvs: t as [number, number, number], pieceId: 0, seamMask: 0 })),
    originalSize: [1, 1, 1],
  }
}

describe('computePieceInfoLabels', () => {
  it('sizes a label at 20% of the piece smaller UV side and centers it on the bbox', () => {
    // A single piece spanning UV x:[0,0.6], y:[0,0.8] on a 2048 canvas (taller than wide).
    const uvs: Vec2[] = [[0, 0], [0.6, 0], [0, 0.8], [0.6, 0], [0, 0.8], [0.6, 0.8]]
    const pattern: PatternPiece[] = [{ id: 0, displayId: 3, name: 'Ear', faceIds: [0, 1], colorId: 'fabric-1', rotation: 0 }]
    const size = 2048
    const [label] = computePieceInfoLabels(model(uvs), pattern, 'id', size)
    expect(label.text).toBe('#3')
    expect(label.fontSize).toBeCloseTo(0.2 * 0.6 * size, 0)
    // Print-style anchor: the label sits on the largest inscribed circle (x centred,
    // y at the eroded-vertex anchor inside the piece), and the pill fits fully inside.
    expect(label.cx).toBeCloseTo(0.3 * size, 0)
    expect(label.cy).toBeGreaterThan(0.5 * size - 1)
    expect(label.cy).toBeLessThan(0.75 * size + 1)
    expect(label.cy - label.pillH / 2).toBeGreaterThanOrEqual((1 - 0.8) * size)
    expect(label.cy + label.pillH / 2).toBeLessThanOrEqual(size)
    // Piece is taller than wide → label follows the dominant (vertical) axis.
    expect(label.rotation).toBe(90)
  })

  it('omits pieces whose 20% font size is below the legibility floor', () => {
    const uvs: Vec2[] = [[0, 0], [0.001, 0], [0, 0.001], [0.001, 0], [0, 0.001], [0.001, 0.001]]
    const pattern: PatternPiece[] = [{ id: 0, displayId: 1, name: 'Tiny', faceIds: [0, 1], colorId: 'fabric-1', rotation: 0 }]
    expect(computePieceInfoLabels(model(uvs), pattern, 'name', 2048)).toEqual([])
  })

  it('produces one label per physical piece', () => {
    const uvs: Vec2[] = [[0, 0], [0.5, 0], [0, 0.5], [0.6, 0], [1, 0], [0.6, 0.5]]
    const pattern: PatternPiece[] = [
      { id: 0, displayId: 1, name: 'Ear', faceIds: [0], colorId: 'fabric-1', rotation: 0 },
      { id: 1, displayId: 2, name: 'Ear2', faceIds: [1], colorId: 'fabric-1', rotation: 0 },
    ]
    expect(computePieceInfoLabels(model(uvs), pattern, 'name', 2048)).toHaveLength(2)
  })

  it('labels a plain (non-mirrored) copy with its template name, without the copy suffix', () => {
    const uvs: Vec2[] = [[0, 0], [0.5, 0], [0, 0.5], [0.6, 0], [1, 0], [0.6, 0.5]]
    const pattern: PatternPiece[] = [
      { id: 0, displayId: 1, name: 'Ear', faceIds: [0], colorId: 'fabric-1', rotation: 0 },
      { id: 1, displayId: 1, name: 'Ear copy 1', faceIds: [1], colorId: 'fabric-1', rotation: 0, templateId: 0 },
    ]
    const labels = computePieceInfoLabels(model(uvs), pattern, 'name', 2048)
    expect(labels.map((label) => label.text)).toEqual(['Ear', 'Ear'])
  })

  it('uses the SMALLER side, not width, for the 20% sizing', () => {
    // Wide-short piece: 0.9 wide x 0.1 tall -> smaller side = 0.1 * size.
    const uvs: Vec2[] = [[0, 0], [0.9, 0], [0, 0.1], [0.9, 0], [0, 0.1], [0.9, 0.1]]
    const pattern: PatternPiece[] = [{ id: 0, displayId: 1, name: 'Wide', faceIds: [0, 1], colorId: 'fabric-1', rotation: 0 }]
    const [label] = computePieceInfoLabels(model(uvs), pattern, 'name', 2048)
    expect(label.fontSize).toBeCloseTo(0.2 * 0.1 * 2048, 0)
  })

  it('rotates a tall-narrow label 90° so it stays inside the piece', () => {
    // Tall-narrow piece: UV x:[0,0.2], y:[0,0.9] -> smaller side 0.2*size; at 0° the pill won't fit widthwise, so it should rotate.
    const uvs: Vec2[] = [[0, 0], [0.2, 0], [0, 0.9], [0.2, 0], [0, 0.9], [0.2, 0.9]]
    const pattern: PatternPiece[] = [{ id: 0, displayId: 1, name: 'LongName', faceIds: [0, 1], colorId: 'fabric-1', rotation: 0 }]
    const size = 2048
    const [label] = computePieceInfoLabels(model(uvs), pattern, 'name', size)
    expect(label.rotation).toBe(90)
    // After 90°, the effective pill is pillH wide × pillW tall and must fit the 0.2×0.9 canvas box
    // (which spans canvas x[0,0.2*size], y[(1-0.9)*size, size]).
    expect(label.cx - label.pillH / 2).toBeGreaterThanOrEqual(0)
    expect(label.cx + label.pillH / 2).toBeLessThanOrEqual(0.2 * size)
    expect(label.cy - label.pillW / 2).toBeGreaterThanOrEqual((1 - 0.9) * size)
    expect(label.cy + label.pillW / 2).toBeLessThanOrEqual(size)
  })

  it('moves the label fully inside the piece when the bbox center is in an empty notch', () => {
    // L-shaped piece (conforming triangulation, like real meshes): footprint is the
    // left column + bottom row; the bbox center sits in the empty top-right notch.
    // Canvas flip maps the L to the BOTTOM of the canvas:
    //   left column  x[0,     0.4S] y[0.2S, S]
    //   bottom row   x[0.4S,  S]    y[0.6S, S]   (notch = x[0.4S,S] × y[0.2S,0.6S])
    const uvs: Vec2[] = [
      // left column lower quad [0,0]-[0.4,0.4]
      [0, 0], [0.4, 0], [0.4, 0.4],
      [0, 0], [0.4, 0.4], [0, 0.4],
      // left column upper quad [0,0.4]-[0.4,0.8]
      [0, 0.4], [0.4, 0.4], [0.4, 0.8],
      [0, 0.4], [0.4, 0.8], [0, 0.8],
      // bottom row [0.4,0]-[1.0,0.4]
      [0.4, 0], [1.0, 0], [1.0, 0.4],
      [0.4, 0], [1.0, 0.4], [0.4, 0.4],
    ]
    const pattern: PatternPiece[] = [{ id: 0, displayId: 1, name: 'L', faceIds: [0, 1, 2, 3, 4, 5], colorId: 'fabric-1', rotation: 0 }]
    const size = 2048
    const [label] = computePieceInfoLabels(model(uvs), pattern, 'name', size)
    const { cx, cy, pillW, pillH } = label
    // The plume/bbox-center fallback would land the top-right corner in the notch (x>0.4S, y<0.6S).
    // Every placement the search returns must have ALL of its corners inside the L footprint.
    const inFootprint = (x: number, y: number) =>
      (x >= 0 && x <= 0.4 * size && y >= 0.2 * size && y <= size) ||
      (x >= 0.4 * size && x <= size && y >= 0.6 * size && y <= size)
    const corners: [number, number][] = [
      [cx - pillW / 2, cy - pillH / 2], [cx + pillW / 2, cy - pillH / 2],
      [cx - pillW / 2, cy + pillH / 2], [cx + pillW / 2, cy + pillH / 2],
    ]
    expect(corners.every(([x, y]) => inFootprint(x, y))).toBe(true)
    // The print-style inscribed-circle anchor sits in the thick bottom-left corner
    // (not the bbox center in the notch), so the label moves there.
    expect(cx).toBeLessThan(0.4 * size)
    expect(cy).toBeGreaterThan(0.6 * size)
  })

  it('keeps a wide-flat piece label horizontal (dominant axis is 0°)', () => {
    // UV x:[0,1.0], y:[0,0.15] → aspect 6.7:1, dominant axis horizontal.
    const uvs: Vec2[] = [[0, 0], [1.0, 0], [0, 0.15], [1.0, 0], [0, 0.15], [1.0, 0.15]]
    const pattern: PatternPiece[] = [{ id: 0, displayId: 1, name: 'Wide', faceIds: [0, 1], colorId: 'fabric-1', rotation: 0 }]
    const [label] = computePieceInfoLabels(model(uvs), pattern, 'name', 2048)
    expect(label.rotation).toBe(0)
  })

  it('rotates a diagonal bar label to its principal axis (~135°, non right-angle)', () => {
    // A 45° UV bar becomes ~135° in flipped canvas space. Its bbox is a big rotated
    // square, so axis-aligned pills (0/90/180/270) would scrub most of the label over
    // the empty corners; the search must pick the bar's own arbitrary angle.
    const S = 2048
    const L = 0.4, W = 0.12, c = Math.SQRT1_2 // half-length, half-thickness, cos45
    const C: Vec2 = [0.5, 0.5]
    const u: Vec2 = [c, c], n: Vec2 = [-c, c]
    const P = (s1: number, s2: number): Vec2 => [
      C[0] + s1 * L * u[0] + s2 * W * n[0],
      C[1] + s1 * L * u[1] + s2 * W * n[1],
    ]
    const uvCorners: Vec2[] = [P(1, 1), P(1, -1), P(-1, -1), P(-1, 1)]
    const uvs: Vec2[] = [uvCorners[0], uvCorners[1], uvCorners[2], uvCorners[0], uvCorners[2], uvCorners[3]]
    const pattern: PatternPiece[] = [{ id: 0, displayId: 1, name: 'Strip', faceIds: [0, 1], colorId: 'fabric-1', rotation: 0 }]
    const [label] = computePieceInfoLabels(model(uvs), pattern, 'name', S)
    // Same line as 135° (the tie-break may return 315 = −45°); assert the axis, not the direction.
    expect(label.rotation % 180).toBeCloseTo(135, -1) // within ~5°, and clearly arbitrary

    // Every rotated corner must land inside the flipped bar footprint.
    const flipped = uvCorners.map(([x, y]) => [x * S, (1 - y) * S] as Vec2)
    const inTri = (px: number, py: number, a: Vec2, b: Vec2, cr: Vec2) => {
      const s1 = (px - a[0]) * (b[1] - a[1]) - (py - a[1]) * (b[0] - a[0])
      const s2 = (px - b[0]) * (cr[1] - b[1]) - (py - b[1]) * (cr[0] - b[0])
      const s3 = (px - cr[0]) * (a[1] - cr[1]) - (py - cr[1]) * (a[0] - cr[0])
      return !((s1 < 0 || s2 < 0 || s3 < 0) && (s1 > 0 || s2 > 0 || s3 > 0))
    }
    const [f0, f1, f2, f3] = flipped
    const inFootprint = (x: number, y: number) => inTri(x, y, f0, f1, f2) || inTri(x, y, f0, f2, f3)
    const rad = label.rotation * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad)
    const corners: [number, number][] = [
      [-label.pillW / 2, -label.pillH / 2], [label.pillW / 2, -label.pillH / 2],
      [-label.pillW / 2, label.pillH / 2], [label.pillW / 2, label.pillH / 2],
    ].map(([u, v]) => [label.cx + u * cos - v * sin, label.cy + u * sin + v * cos] as [number, number])
    expect(corners.every(([x, y]) => inFootprint(x, y))).toBe(true)
  })
})

describe('computePieceInfoLabels with mirrored copies', () => {
  // A trapezoid and its u/v-mirrored copy: world vertices reflected across x=0 (so
  // buildMirrorEdgeMap pairs them), the copy's UV layout decides whether the measured map
  // flips u or v. Trapezoids (not corner-hugging triangles) keep the mirrored anchor in the
  // interior; both labels genuinely fit, so no clip/grid fallback muddies the assertions.
  const vertices: Vec3[] = [
    [-1, 0, 0], [-.4, 0, 0], [-.6, 1, 0], [-1, 1, 0],
    [1, 0, 0], [.4, 0, 0], [.6, 1, 0], [1, 1, 0],
  ]
  const templateUvs: Vec2[] = [[.05, .1], [.4, .1], [.25, .55], [.05, .55]]
  const mirroredModel = (copyUvs: Vec2[]): ProjectModel => ({
    vertices,
    uvs: [...templateUvs, ...copyUvs],
    faces: [
      { vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 },
      { vertices: [0, 2, 3], uvs: [0, 2, 3], pieceId: 0, seamMask: 7 },
      { vertices: [4, 5, 6], uvs: [4, 5, 6], pieceId: 1, seamMask: 7 },
      { vertices: [4, 6, 7], uvs: [4, 6, 7], pieceId: 1, seamMask: 7 },
    ] as ProjectModel['faces'],
    originalSize: [2, 1, 1],
  })
  const flipU: Vec2[] = [[.45, .1], [.1, .1], [.25, .55], [.45, .55]]
  const flipV: Vec2[] = [[.05, .55], [.4, .55], [.25, .1], [.05, .1]]
  const pieces: PatternPiece[] = [
    { id: 0, displayId: 1, name: 'Arm', faceIds: [0, 1], colorId: 'main', rotation: 0 },
    { id: 1, displayId: 2, name: 'Arm2', faceIds: [2, 3], colorId: 'main', rotation: 0, templateId: 0, mirrored: true },
  ]
  const S = 2048
  const norm180 = (a: number) => ((a + 90) % 180 + 180) % 180 - 90
  const canvas = (uv: Vec2): Vec2 => [uv[0] * S, (1 - uv[1]) * S]
  const inTri = (px: number, py: number, a: Vec2, b: Vec2, c: Vec2) => {
    const s1 = (px - a[0]) * (b[1] - a[1]) - (py - a[1]) * (b[0] - a[0])
    const s2 = (px - b[0]) * (c[1] - b[1]) - (py - b[1]) * (c[0] - b[0])
    const s3 = (px - c[0]) * (a[1] - c[1]) - (py - c[1]) * (a[0] - c[0])
    return !((s1 < 0 || s2 < 0 || s3 < 0) && (s1 > 0 || s2 > 0 || s3 > 0))
  }
  const pillCornersInside = (label: PieceInfoLabel, pieceUvs: Vec2[]) => {
    const [f0, f1, f2, f3] = pieceUvs.map(canvas)
    const rad = label.rotation * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad)
    return ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).every(([u, v]) => {
      const x = label.cx + u * label.pillW / 2 * cos - v * label.pillH / 2 * sin
      const y = label.cy + u * label.pillW / 2 * sin + v * label.pillH / 2 * cos
      return inTri(x, y, f0, f1, f2) || inTri(x, y, f0, f2, f3)
    })
  }
  const anchorDistance = (label: PieceInfoLabel, bboxCenterUv: Vec2) => {
    const [cx, cy] = canvas(bboxCenterUv)
    return Math.hypot(label.cx - cx, label.cy - cy)
  }

  it('derives a u-flipped copy label from its template instead of searching again', () => {
    const model = mirroredModel(flipU)
    const [template, copy] = computePieceInfoLabels(model, pieces, 'name', S, undefined, mirroredUvMaps(model, pieces))
    expect(copy.text).toBe('Arm')
    // A u-flip reflects the label axis: angle θ becomes 180° − θ (folded back upright).
    expect(norm180(180 - copy.rotation)).toBeCloseTo(norm180(template.rotation), 3)
    // Not the bbox-centre fallback, and a mirror is an isometry: the copy label sits exactly
    // as far from its own bbox centre as the template's does from its own.
    const copyDistance = anchorDistance(copy, [.275, .325])
    expect(copyDistance).toBeGreaterThan(1)
    expect(copyDistance).toBeCloseTo(anchorDistance(template, [.225, .325]), 3)
    expect(pillCornersInside(copy, flipU)).toBe(true)
  })

  it('derives a v-flipped copy label the same way', () => {
    const model = mirroredModel(flipV)
    const [template, copy] = computePieceInfoLabels(model, pieces, 'name', S, undefined, mirroredUvMaps(model, pieces))
    // A v-flip negates the label angle (folded back upright).
    expect(norm180(-copy.rotation)).toBeCloseTo(norm180(template.rotation), 3)
    const copyDistance = anchorDistance(copy, [.225, .325])
    expect(copyDistance).toBeGreaterThan(1)
    expect(copyDistance).toBeCloseTo(anchorDistance(template, [.225, .325]), 3)
    expect(pillCornersInside(copy, flipV)).toBe(true)
  })

  it('labels a copy like its template: name drops the copy suffix, id keeps the displayId', () => {
    const model = mirroredModel(flipU)
    const maps = mirroredUvMaps(model, pieces)
    const [, named] = computePieceInfoLabels(model, pieces, 'name', S, undefined, maps)
    // The copy is auto-named "Arm copy 2" at import; the label shows the template's name.
    expect(named.text).toBe('Arm')
    const [, ids] = computePieceInfoLabels(model, pieces, 'id', S, undefined, maps)
    // displayId is read off the piece itself (imports already share it with the template).
    expect(ids.text).toBe('#2')
  })
})
