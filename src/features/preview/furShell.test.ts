import { describe, expect, it } from 'vitest'
import { InstancedBufferAttribute, Vector3 } from 'three'
import { createFurShell, shouldRenderFurShell, napWorldDirection, strandTangent, strandLengthCut, MAX_SHELLS, DEFAULT_SHELLS } from './furShell'
import { buildStrandNoise, mulberry32, FUR_NOISE_SEED } from './furNoise'
import type { FabricColor, PatternPiece, ProjectModel, Vec2 } from '../../types/project'

// Two coplanar +Z triangles sharing edge (1,2): face 0 belongs to piece 0, face 1 to piece 1.
const model: ProjectModel = {
  vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]],
  uvs: [[0, 0], [1, 0], [0, 1], [1, 1]],
  faces: [
    { vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 },
    { vertices: [1, 3, 2], uvs: [1, 3, 2], pieceId: 1, seamMask: 7 },
  ],
  originalSize: [1, 1, 1],
}
const pieces: PatternPiece[] = [
  { id: 0, displayId: 1, name: 'A', faceIds: [0], colorId: 'a', rotation: 0 },
  { id: 1, displayId: 2, name: 'B', faceIds: [1], colorId: 'b', rotation: 0 },
]
const red: FabricColor = { id: 'a', name: 'A', value: '#ff0000', fur: { pileLengthCm: 1, density: 0, structure: 0, bendDeg: 45 } }
const green: FabricColor = { id: 'b', name: 'B', value: '#00ff00', fur: { pileLengthCm: 2, density: 50, structure: 0, bendDeg: 45 } }
const fabrics: FabricColor[] = [red, green]

describe('shouldRenderFurShell', () => {
  it('is false without fabrics, without fur, and at pile length 0', () => {
    expect(shouldRenderFurShell(undefined)).toBe(false)
    expect(shouldRenderFurShell([{ id: 'a', name: 'A', value: '#112233' }])).toBe(false)
    expect(shouldRenderFurShell([{ ...red, fur: { ...red.fur!, pileLengthCm: 0 } }])).toBe(false)
  })

  it('is true when any fabric has pile length above zero', () => {
    expect(shouldRenderFurShell([green])).toBe(true)
    expect(shouldRenderFurShell(fabrics)).toBe(true) // mixed: green has pile 2
  })
})

describe('createFurShell', () => {
  it('emits one instanced surface with a per-instance shell index', () => {
    const shell = createFurShell(model, pieces, fabrics, 1)!
    // One triangle per furry face (not per layer): the shell stack is instanced, not merged.
    expect(shell.getAttribute('position').count).toBe(6)
    const aShell = shell.getAttribute('aShell') as InstancedBufferAttribute
    expect(aShell.isInstancedBufferAttribute).toBe(true)
    expect(aShell.count).toBe(MAX_SHELLS)
    expect(aShell.getX(0)).toBe(0)
    expect(aShell.getX(MAX_SHELLS - 1)).toBe(MAX_SHELLS - 1)
    expect(shell.instanceCount).toBe(DEFAULT_SHELLS)
  })

  it('gives each face its own fabric pile, cut, and color', () => {
    // Piece 0 -> red: pile 1, density 0. Piece 1 -> green: pile 2, density 50. The cut is the density
    // percentile of the strand-length distribution (strandLengthCut), not the old 1 - density/100.
    const shell = createFurShell(model, pieces, fabrics, 1)!
    const piles = shell.getAttribute('aPile')
    const furs = shell.getAttribute('aFur')
    const colors = shell.getAttribute('color')
    expect(piles.getX(0)).toBeCloseTo(1, 5) // red pile = 1cm / scale 1
    expect(piles.getX(3)).toBeCloseTo(2, 5) // green pile = 2cm / scale 1
    expect(furs.getX(0)).toBeCloseTo(strandLengthCut(0), 6) // density 0 -> cut = the longest strand
    expect(furs.getX(3)).toBeCloseTo(strandLengthCut(50), 6) // density 50 -> the median strand length
    // Colour is fabric rgb x baked shade, so only the fabric's own channel is lit.
    expect([colors.getY(0), colors.getZ(0)]).toEqual([0, 0])
    expect(colors.getX(0)).toBeGreaterThan(0) // red channel lit
    expect([colors.getX(3), colors.getZ(3)]).toEqual([0, 0])
    expect(colors.getY(3)).toBeGreaterThan(0) // green channel lit
  })

  it('skips faces whose fabric has no fur and returns undefined when nothing is furry', () => {
    const bald = { ...red, fur: { ...red.fur!, pileLengthCm: 0 } }
    expect(createFurShell(model, pieces, [bald, green], 1)!.getAttribute('position').count).toBe(3) // only green's face
    expect(createFurShell(model, pieces, [bald, { ...green, fur: { ...green.fur!, pileLengthCm: 0 } }], 1)).toBeUndefined()
  })

  it('paints a mirrored copy with its template family fabric, like the base mesh', () => {
    const family: PatternPiece[] = [pieces[0], { ...pieces[1], templateId: 0 }]
    const shell = createFurShell(model, family, fabrics, 1)!
    const colors = shell.getAttribute('color')
    expect(shell.getAttribute('position').count).toBe(6) // both faces resolve to red
    expect([colors.getY(0), colors.getY(3)]).toEqual([0, 0]) // neither face is green
    expect(colors.getX(3)).toBeGreaterThan(0) // face 1 carries red too
  })

  it('falls back to the first fabric when there is no pattern', () => {
    const shell = createFurShell(model, undefined, [green], 1)!
    expect(shell.getAttribute('position').count).toBe(6) // 2 faces x 3 vertices
    expect(shell.getAttribute('aPile').getX(0)).toBeCloseTo(2, 5)
  })

  it('scales the pile by modelToPhysicalScale (the silhouette invariant, now in aPile)', () => {
    // 1 model unit = 0.5 cm => 2 cm of green pile = 4 model units of displacement.
    const shell = createFurShell(model, pieces, [red, { ...green, fur: { ...green.fur!, density: 0 } }], 0.5)!
    expect(shell.getAttribute('aPile').getX(3)).toBeCloseTo(4, 5)
  })

  it('scales the rendered pile by pileScale without touching the stored cm (preview fluff)', () => {
    // pileScale is a render-only exaggeration: 1cm red / 2cm green at scale 1 with pileScale 2.5 -> x2.5.
    const shell = createFurShell(model, pieces, fabrics, 1, 2.5)!
    expect(shell.getAttribute('aPile').getX(0)).toBeCloseTo(2.5, 5) // red 1cm * 2.5
    expect(shell.getAttribute('aPile').getX(3)).toBeCloseTo(5, 5) // green 2cm * 2.5
    // Default (no pileScale) stays physical, preserving the silhouette invariant.
    expect(createFurShell(model, pieces, fabrics, 1)!.getAttribute('aPile').getX(3)).toBeCloseTo(2, 5)
  })

  it('drops the baked directional lighting when a fabric disables it', () => {
    // lighting:false -> colour is the raw fabric rgb (shade 1); the default keeps it shaded (< rgb).
    const flat = { ...red, fur: { ...red.fur!, lighting: false } }
    const lit = createFurShell(model, [pieces[0]], [red], 1)!.getAttribute('color')
    const unlit = createFurShell(model, [pieces[0]], [flat], 1)!.getAttribute('color')
    // Face normal is +Z, so the key light gives shade < 1: lit red channel is below pure red, flat is exactly 1.
    expect(unlit.getX(0)).toBeCloseTo(1, 5)
    expect(lit.getX(0)).toBeGreaterThan(0)
    expect(lit.getX(0)).toBeLessThan(1)
  })

  it('raises the shadow floor to lift the coat when the backdrop is brighter', () => {
    // Backdrop-driven shadeFloor: the same face normal (here +Z, so d ∈ (0,1)) always lands between the
    // floor and 1. Dark/Grey/Light backdrops in App.tsx pick 0.30/0.42/0.70; higher floor = brighter
    // shadow side, matching a studio with more ambient bounce. Peak brightness stays at 1.
    const dim = createFurShell(model, [pieces[0]], [red], 1, 1, 0.30)!.getAttribute('color')
    const mid = createFurShell(model, [pieces[0]], [red], 1, 1, 0.42)!.getAttribute('color')
    const soft = createFurShell(model, [pieces[0]], [red], 1, 1, 0.70)!.getAttribute('color')
    expect(dim.getX(0)).toBeLessThan(mid.getX(0))
    expect(mid.getX(0)).toBeLessThan(soft.getX(0))
    // A floor of 1 collapses the shader's fake lighting to pure fabric rgb (== the lighting:false path).
    const clamped = createFurShell(model, [pieces[0]], [red], 1, 1, 1)!.getAttribute('color')
    expect(clamped.getX(0)).toBeCloseTo(1, 5)
    // Unknown normals still honour the floor: d can only be 0..1, so 0 <= shade <= 1 always.
    expect(soft.getX(0)).toBeLessThanOrEqual(1)
  })

  it('defaults the shadow floor to the historical 0.42 when no backdrop is threaded through', () => {
    // The App threads backdrop.shadeFloor → Model.furShadeFloor → createFurShell; a caller that omits
    // the arg (tests, snapshots, any non-viewport build) must match today's pixels exactly.
    const explicit = createFurShell(model, [pieces[0]], [red], 1, 1, 0.42)!.getAttribute('color')
    const implicit = createFurShell(model, [pieces[0]], [red], 1)!.getAttribute('color')
    expect(implicit.getX(0)).toBeCloseTo(explicit.getX(0), 6)
  })

  it('maps structure to noise tiling and bendDeg to the comb angle', () => {
    const shaggy = { ...red, fur: { ...red.fur!, structure: 2, bendDeg: 90 } }
    const shell = createFurShell(model, [pieces[0]], [shaggy], 1)!
    // structure +2 (clumped) -> tiling 10 * 2^-2 = 2.5; bendDeg 90 -> pi/2 radians (aComb.w).
    expect(shell.getAttribute('aFur').getY(0)).toBeCloseTo(2.5, 5)
    expect(shell.getAttribute('aComb').getW(0)).toBeCloseTo(Math.PI / 2, 5)
    const fluffy = { ...red, fur: { ...red.fur!, structure: -2 } }
    expect(createFurShell(model, [pieces[0]], [fluffy], 1)!.getAttribute('aFur').getY(0)).toBeCloseTo(40, 5)
  })

  it('normalizes tiling to world space so strand size is constant across UV scales', () => {
    // Same geometry, UVs stretched 2x per axis (4x UV area) -> world tiling scales by sqrt(4) = 2, so
    // the noise repeats at the same physical density regardless of how a piece is UV-unwrapped. This is
    // the fix for uneven strand size across pattern pieces (world-space, not per-piece UV, tiling).
    const stretched: ProjectModel = { ...model, uvs: [[0, 0], [2, 0], [0, 2], [2, 2]] }
    const base = createFurShell(model, [pieces[0]], [red], 1)!.getAttribute('aFur').getY(0)
    const wide = createFurShell(stretched, [pieces[0]], [red], 1)!.getAttribute('aFur').getY(0)
    expect(base).toBeCloseTo(10, 5) // areaScale 1 on the 1:1 test model
    expect(wide).toBeCloseTo(base * 2, 4)
  })

  it('welds normals by position so coincident corners across pieces stay smooth (no edge cracks)', () => {
    // Two non-coplanar triangles sharing an edge, but the shared corners are duplicated under different
    // vertex ids (as separate pattern pieces / a non-indexed mesh are). Position-welding must average the
    // normals across the duplicate ids; id-welding would leave each triangle faceted and splay the shells
    // apart along the edge - the "fur cut off at the face edge" gap.
    const fold: ProjectModel = {
      vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]],
      uvs: [[0, 0], [1, 0], [0, 1], [1, 0], [0, 1], [1, 1]],
      faces: [
        { vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 0 },
        { vertices: [3, 5, 4], uvs: [3, 4, 5], pieceId: 1, seamMask: 0 },
      ],
      originalSize: [1, 1, 1],
    }
    const nrm = createFurShell(fold, undefined, [red], 1)!.getAttribute('normal')
    // Output vertex 1 (face 0) and 3 (face 1) sit at the same position (1,0,0): they must share one
    // welded normal. Face 0 alone would be flat +Z (z = 1); the weld across the fold pulls z below 1.
    expect(nrm.getX(1)).toBeCloseTo(nrm.getX(3), 5)
    expect(nrm.getY(1)).toBeCloseTo(nrm.getY(3), 5)
    expect(nrm.getZ(1)).toBeCloseTo(nrm.getZ(3), 5)
    expect(nrm.getZ(1)).toBeLessThan(0.99)
  })

  it('bends mirrored copies along the remapped nap, not the raw template vector', () => {
    // A template face at x>0 and its mirrored partner at x<0 (world-symmetric, so buildMirrorEdgeMap
    // pairs them). The template authors +U; the copy's UV island is u-mirrored, so its true nap is -U.
    // Before the fix, createFurShell fed the raw template +U into the copy's Jacobian, which made the
    // fur on the mirror copy lean the same world direction as the template instead of the mirrored one.
    const mirrored: ProjectModel = {
      vertices: [[1, 0, 0], [2, 0, 0], [1, 1, .5], [-1, 0, 0], [-2, 0, 0], [-1, 1, .5]],
      // Template UVs occupy u in [0,1]; copy UVs are the u-mirror of the template's, so the measured
      // map flips du. Face ordering must pair via the faceByVertices key in mirroredUvMaps.
      uvs: [[.1, .1], [.3, .1], [.1, .3], [.9, .1], [.7, .1], [.9, .3]],
      faces: [
        { vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 0 },
        { vertices: [3, 4, 5], uvs: [3, 4, 5], pieceId: 1, seamMask: 0 },
      ] as ProjectModel['faces'],
      originalSize: [4, 1, 1],
    }
    const family: PatternPiece[] = [
      { id: 0, displayId: 1, name: 'Arm', faceIds: [0], colorId: 'a', rotation: 0, direction: [[0, 0], [1, 0]] },
      { id: 1, displayId: 2, name: 'Arm copy', faceIds: [1], colorId: 'a', rotation: 0, templateId: 0, mirrored: true },
    ]
    const redFabric: FabricColor = { id: 'a', name: 'A', value: '#ff0000', fur: { pileLengthCm: 1, density: 0, structure: 0, bendDeg: 45 } }
    const shell = createFurShell(mirrored, family, [redFabric], 1)!
    // Template face (verts 0,1,2) is in the XY plane with normal +Z; its +U nap -> world +X.
    // Copy face (verts 3,4,5) is reflected across x=0 -> its own +U points world -X, so the remapped
    // -U nap also lands on world -X. Both must lean toward the copy's mirrored direction (-X) and NOT
    // both toward +X. Vertices 0/1/2 belong to the template (world +X), 3/4/5 to the copy (world -X).
    const t = shell.getAttribute('aComb')
    // Template vertices 0..2 -> +X (cos ~ +1). Copy vertices 3..5 -> -X (cos ~ -1).
    expect(t.getX(0)).toBeGreaterThan(0.9)
    expect(t.getX(3)).toBeLessThan(-0.9)
    // The copy must not point the same way as the template (the regression this fixes).
    expect(t.getX(3)).not.toBeCloseTo(t.getX(0), 2)
  })

})

describe('strandLengthCut', () => {
  // Fraction of strands the shader removes on the non-skin shells for a given cut threshold, using
  // the same dither-jittered strand length the fragment shader computes (uNoiseJit at DEFAULT_SHELLS).
  const jit = 0.5 / (DEFAULT_SHELLS - 1)
  const { size, data } = buildStrandNoise({ size: 256, rand: mulberry32(FUR_NOISE_SEED) })
  const removedAt = (cut: number) => {
    let n = 0
    for (let i = 0; i < size * size; i++) {
      const strandLen = Math.max(0.01, data[i * 4] / 255 + (data[i * 4 + 2] / 255 - 0.5) * 2 * jit)
      if (strandLen <= cut) n++
    }
    return n / (size * size)
  }

  it('renders a solid coat at density 100 (nothing removed)', () => {
    expect(strandLengthCut(100)).toBe(0)
    expect(removedAt(strandLengthCut(100))).toBe(0)
  })

  it('maps density to the fraction of strands kept, not a raw threshold', () => {
    // density 75 should drop ~25% of strands. The old `1 - density/100` = 0.25 threshold dropped ~45%
    // because the strand-length channel is skewed toward short undercoat hairs.
    expect(removedAt(strandLengthCut(75))).toBeGreaterThan(0.2)
    expect(removedAt(strandLengthCut(75))).toBeLessThan(0.3)
  })

  it('is monotonically decreasing in density', () => {
    expect(strandLengthCut(25)).toBeGreaterThan(strandLengthCut(50))
    expect(strandLengthCut(50)).toBeGreaterThan(strandLengthCut(75))
    expect(strandLengthCut(75)).toBeGreaterThan(strandLengthCut(100))
  })
})

describe('strand tangent', () => {
  it('follows the piece nap when one is authored', () => {
    // Face in the XY plane, normal +Z, UVs aligned to XY: a +U nap maps to world +X.
    const p = [new Vector3(0, 0, 0), new Vector3(1, 0, 0), new Vector3(0, 1, 0)] as const
    const uv: [Vec2, Vec2, Vec2] = [[0, 0], [1, 0], [0, 1]]
    const napWorld = napWorldDirection(p, uv, [1, 0])!
    const tangent = strandTangent(new Vector3(0, 0, 1), napWorld)
    expect(tangent.x).toBeCloseTo(1, 5)
    expect(tangent.y).toBeCloseTo(0, 5)
    expect(tangent.z).toBeCloseTo(0, 5)
  })

  it('falls back to the uniform lean when there is no nap', () => {
    const tangent = strandTangent(new Vector3(0, 0, 1), undefined)
    expect(tangent.x).toBeCloseTo(0, 5)
    expect(tangent.y).toBeCloseTo(-1, 5) // lean = normalize(0, -n.z, n.y) for n = +Z
    expect(tangent.z).toBeCloseTo(0, 5)
  })

  it('reports no nap direction for a degenerate UV triangle', () => {
    const p = [new Vector3(0, 0, 0), new Vector3(1, 0, 0), new Vector3(2, 0, 0)] as const
    const uv: [Vec2, Vec2, Vec2] = [[0, 0], [1, 0], [2, 0]] // collinear UVs -> zero Jacobian determinant
    expect(napWorldDirection(p, uv, [1, 0])).toBeUndefined()
  })
})
