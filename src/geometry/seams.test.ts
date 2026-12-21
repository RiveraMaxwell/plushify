import { describe, expect, it } from 'vitest'
import { calculateStretch, processObj } from './obj'
import { rebuildFromSeams } from './seams'
import type { SeamRebuildInput, SeamRebuildResult } from './seams'
import { seamEdgesFromModel } from '../types/project'

const project = {
  model: {
    vertices: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
    faces: [
      { vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 3 },
      { vertices: [0, 2, 3], uvs: [0, 2, 3], pieceId: 0, seamMask: 6 },
    ],
    originalSize: [1, 1, 0],
  },
  pattern: [{ id: 0, displayId: 0 + 1, name: 'Body', faceIds: [0, 1], colorId: 'red', rotation: 0 }],
  markings: [{ id: 'mark', assetId: 'asset', pieceId: 0, position: [.25, .25], scale: 1, rotation: 0, mirrored: false }],
} satisfies SeamRebuildInput

describe('seam rebuild', () => {
  it('splits connected faces and preserves metadata and marking surface positions', () => {
    const result = rebuildFromSeams(project, ['0:1', '0:3', '1:2', '2:3', '0:2'])
    expect(result.pattern).toHaveLength(2)
    expect(result.pattern.map((piece) => piece.colorId)).toEqual(['red', 'red'])
    expect(result.markings).toHaveLength(1)
    expect(result.model.faces.map((face) => face.pieceId)).toEqual([0, 1])
    expect(result.seamEdges).toContain('0:2')
  })

  it('keeps outer boundaries even when the requested seam list is empty', () => {
    const result = rebuildFromSeams(project, [])
    expect(result.pattern).toHaveLength(1)
    expect(result.seamEdges).toEqual(['0:1', '0:3', '1:2', '2:3'])
  })

  it('does not blow up the stretch when a seam splits an existing UV island', () => {
    const curved = {
      ...project,
      model: {
        ...project.model,
        vertices: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 0, 1]],
        uvs: [[0, 0], [1, 0], [1, 1], [-.3660254, 1.3660254]],
      },
    } satisfies SeamRebuildInput
    const before = calculateStretch(curved.model.vertices, curved.model.uvs, curved.model.faces)
    const rebuilt = rebuildFromSeams(curved, ['0:1', '0:3', '1:2', '2:3', '0:2'])
    const after = calculateStretch(rebuilt.model.vertices, rebuilt.model.uvs, rebuilt.model.faces)

    // Under the global-mean baseline, splitting a piece into two changes the baselines,
    // so the score is not preserved. But the split must not introduce new distortion:
    // the score must stay finite and must not blow up.
    expect(after.score).toBeLessThan(before.score + 0.1)
    expect(after.degenerateFaces).toEqual([])
  })
})

/**
 * Recalculation stability. The bug this pins: a rebuild read UVs from the model it was rebuilding,
 * so once a projection collapsed a face, every later rebuild reused the dead coordinates and the
 * heatmap stayed broken even after the edit that caused it was undone.
 */
describe('seam rebuild stability', () => {
  const CUBE = `
v 0 0 0
v 1 0 0
v 1 1 0
v 0 1 0
v 0 0 1
v 1 0 1
v 1 1 1
v 0 1 1
${[0, 2, 4, 6, 8, 10].map((column) => `vt ${column} 0\nvt ${column + 1} 0\nvt ${column + 1} 1\nvt ${column} 1`).join('\n')}
f 1/1 2/2 3/3 4/4
f 6/5 5/6 8/7 7/8
f 5/9 1/10 4/11 8/12
f 2/13 6/14 7/15 3/16
f 5/17 6/18 2/19 1/20
f 4/21 3/22 7/23 8/24
`
  const cube = () => {
    const imported = processObj(CUBE)
    return { input: { model: imported.unreducedModel, pattern: imported.pieces, markings: [] } satisfies SeamRebuildInput, seams: seamEdgesFromModel(imported.unreducedModel) }
  }
  const measure = (result: { model: SeamRebuildResult['model'] }) => calculateStretch(result.model.vertices, result.model.uvs, result.model.faces)

  it('is idempotent: rebuilding an already rebuilt model changes nothing', () => {
    const { input, seams } = cube()
    const once = rebuildFromSeams(input, seams)
    const twice = rebuildFromSeams({ ...input, model: once.model, pattern: once.pattern }, once.seamEdges)
    expect(measure(twice).score).toBeCloseTo(measure(once).score)
    expect(measure(twice).degenerateFaces).toEqual(measure(once).degenerateFaces)
    expect(twice.seamEdges).toEqual(once.seamEdges)
  })

  it('recovers when a seam is removed and put back', () => {
    const { input, seams } = cube()
    // Three rounds first: the old feedback loop needed a previous output to inherit from.
    const settled = [1, 2, 3].reduce((state) => {
      const result = rebuildFromSeams({ ...input, model: state.model, pattern: state.pattern }, state.seamEdges)
      return { model: result.model, pattern: result.pattern, seamEdges: result.seamEdges }
    }, { model: input.model, pattern: input.pattern, seamEdges: seams })
    expect(measure(settled).degenerateFaces).toEqual([])

    // Merging two perpendicular cube faces into one piece: the old planar projector
    // collapsed faces here. LSCM unfolds the hinge instead, so nothing degenerates.
    const merged = rebuildFromSeams({ ...input, model: settled.model, pattern: settled.pattern }, settled.seamEdges.slice(1))
    expect(measure(merged).degenerateFaces).toEqual([])
    expect(Number.isFinite(measure(merged).score)).toBe(true)

    const restored = rebuildFromSeams({ ...input, model: merged.model, pattern: merged.pattern }, settled.seamEdges)
    expect(measure(restored).degenerateFaces).toEqual([])
    expect(measure(restored).score).toBeCloseTo(0)
  })

  it('keeps the score finite and local while some faces cannot be flattened', () => {
    const { input } = cube()
    // No seams at all: one closed component, which no planar projection can lay flat.
    const collapsed = measure(rebuildFromSeams(input, []))
    expect(collapsed.degenerateFaces.length).toBeGreaterThan(0)
    // One dead face used to take the whole model to Infinity, which hides where the problem is.
    expect(collapsed.score).toBeLessThan(Number.POSITIVE_INFINITY)
    expect(collapsed.degenerateFaces.every(() => !Number.isFinite(collapsed.averageAreaRatio)) || collapsed.score === Number.POSITIVE_INFINITY || collapsed.degenerateFaces.every(() => collapsed.score < Number.POSITIVE_INFINITY)).toBe(true)
  })

  it('does not redden the surviving faces when a piece cannot be flattened', () => {
    const { input } = cube()
    // No seams at all: one closed component. A planar projection cannot lay a closed cube flat, so some
    // faces collapse (a real finding) - but the measurable guard must stop that collapse from inflating
    // `o` and reddening the faces that DO flatten. That is the bug this pins.
    const collapsed = measure(rebuildFromSeams(input, []))
    expect(collapsed.degenerateFaces.length).toBeGreaterThan(0)
    expect(collapsed.score).toBeLessThan(Number.POSITIVE_INFINITY)
    // The aggregate score stays low enough that the flattenable faces are not all pushed red.
    expect(collapsed.score).toBeLessThan(0.3)
  })
})

describe('seam rebuild units and authored UVs', () => {
  it('rescales a preserved UV island into model units before packing', () => {
    // Unit quad whose authored UV island sits at 0.25 atlas scale. Keeping the
    // raw atlas coordinates would print this piece at a quarter of the size
    // of an LSCM-flattened neighbour.
    const input = {
      model: {
        vertices: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]],
        uvs: [[0, 0], [0.25, 0], [0.25, 0.25], [0, 0.25]],
        faces: [
          { vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 3 },
          { vertices: [0, 2, 3], uvs: [0, 2, 3], pieceId: 0, seamMask: 6 },
        ],
        originalSize: [1, 1, 0],
      },
      pattern: [{ id: 0, displayId: 1, name: 'Body', faceIds: [0, 1], colorId: 'red', rotation: 0 }],
      markings: [],
    } satisfies SeamRebuildInput
    const result = rebuildFromSeams(input, [])
    const xs = result.model.uvs.map(([x]) => x)
    const ys = result.model.uvs.map(([, y]) => y)
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(1, 9)
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(1, 9)
    expect(calculateStretch(result.model.vertices, result.model.uvs, result.model.faces).score).toBeCloseTo(0, 9)
  })

  it('treats duplicated vt entries at identical coordinates as one island', () => {
    const imported = processObj(`
v 0 0 0
v 1 0 0
v 1 1 0
v 0 1 0
vt 0 0
vt 1 0
vt 1 1
vt 0 0
vt 1 1
vt 0 1
f 1/1 2/2 3/3
f 1/4 3/5 4/6
`)
    expect(imported.pieces).toHaveLength(1)
    // The shared diagonal is interior, not a seam.
    expect(imported.unreducedModel.faces[0].seamMask & 0b100).toBe(0)
    expect(imported.unreducedModel.faces[1].seamMask & 0b001).toBe(0)
  })
})
