import { describe, expect, it } from 'vitest'
import sampleObj from '../../public/samples/sample-plush.obj?raw'
import { processObj } from '../import/obj'
import { buildSimMesh } from './build'
import { DEFAULT_PARAMS, PlushSolver } from './solver'

/** Axis-aligned extent of a position buffer. */
function size(positions: Float32Array): number[] {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]
  for (let index = 0; index < positions.length; index += 3) {
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis], positions[index + axis])
      max[axis] = Math.max(max[axis], positions[index + axis])
    }
  }
  return max.map((value, axis) => value - min[axis])
}

/**
 * Whole-chain check on the real 2.4 MB sample: import → seams → stuffing → settle.
 * This is the path the browser runs, minus the worker and the renderer.
 */
describe('sample plush pipeline', () => {
  it('imports without warnings, inflates with stuffing and stays finite', () => {
    const processed = processObj(sampleObj, { analyzePieces: false })
    const mesh = buildSimMesh(processed.model)

    expect(processed.model.vertices.length).toBeGreaterThan(10000)
    expect(processed.pieces.length).toBeGreaterThan(10)
    expect(mesh.boundary.reduce((sum, flag) => sum + flag, 0)).toBeGreaterThan(1000)
    expect(mesh.volume0).toBeGreaterThan(0)
    expect(mesh.warnings).toEqual([])

    const solver = new PlushSolver(mesh, DEFAULT_PARAMS)
    solver.settle(120)
    const asImported = solver.volume() / mesh.volume0
    solver.setParams({ stuffing: 1 })
    solver.settle(120)
    const overstuffed = solver.volume() / mesh.volume0

    expect(Number.isFinite(asImported)).toBe(true)
    expect(asImported).toBeGreaterThan(0.9)
    expect(asImported).toBeLessThan(1.15)
    expect(overstuffed).toBeGreaterThan(asImported * 1.02)

    for (let step = 0; step < 20; step++) solver.step(1 / 30, 4)
    for (let index = 0; index < solver.positions.length; index++) {
      if (!Number.isFinite(solver.positions[index])) throw new Error(`position ${index} is not finite`)
    }
    expect(solver.positions.length).toBe(mesh.vertexCount * 3)
  }, 20000)

  it('keeps its shape while running, and never rests an edge far past its model length', () => {
    const mesh = buildSimMesh(processObj(sampleObj, { analyzePieces: false }).model)

    // The flat UV layout is the rest shape, but degenerate 3D edges come back with absurd flat lengths
    // (the sample has ratios up to 1000x). One of those launches its endpoints and reads as an explosion.
    for (let edge = 0; edge < mesh.rest.length; edge++) {
      const a = mesh.edges[edge * 2] * 3, b = mesh.edges[edge * 2 + 1] * 3
      const modelLength = Math.hypot(mesh.positions[a] - mesh.positions[b], mesh.positions[a + 1] - mesh.positions[b + 1], mesh.positions[a + 2] - mesh.positions[b + 2])
      if (modelLength > 1e-9) expect(mesh.rest[edge]).toBeLessThan(modelLength * 2)
    }

    const solver = new PlushSolver(mesh, DEFAULT_PARAMS)
    solver.settle()
    const settled = size(solver.positions)
    // Default gravity is 0.5. The stuffing holds the pose, so the body may settle into it, not pancake.
    for (let step = 0; step < 300; step++) solver.step(1 / 30, 4)

    const after = size(solver.positions)
    for (let axis = 0; axis < 3; axis++) {
      const ratio = after[axis] / settled[axis]
      expect(ratio).toBeGreaterThan(0.9)
      expect(ratio).toBeLessThan(1.1)
    }

    // Fabric stretches by a percent or two and stops; it must never grow tens of percent past the pattern.
    const stretch: number[] = []
    for (let edge = 0; edge < mesh.rest.length; edge++) {
      if (mesh.rest[edge] <= 1e-9) continue
      const a = mesh.edges[edge * 2] * 3, b = mesh.edges[edge * 2 + 1] * 3
      stretch.push(Math.hypot(
        solver.positions[a] - solver.positions[b],
        solver.positions[a + 1] - solver.positions[b + 1],
        solver.positions[a + 2] - solver.positions[b + 2],
      ) / mesh.rest[edge])
    }
    stretch.sort((x, y) => x - y)
    expect(stretch[Math.floor(stretch.length * 0.99)]).toBeLessThan(1.15)

    // The sewn pattern, not the slider, caps the volume.
    const volume = solver.volume() / mesh.volume0
    expect(volume).toBeGreaterThan(0.85)
    expect(volume).toBeLessThan(1.01)

    // Both ends of the softness slider detonated the surface before the multipliers were reset per step.
    for (const softness of [0, 1]) {
      solver.setParams({ softness })
      solver.settle(40)
      for (let step = 0; step < 60; step++) solver.step(1 / 30, 4)
      expect(size(solver.positions)[1] / settled[1]).toBeGreaterThan(0.85)
      expect(solver.volume() / mesh.volume0).toBeLessThan(1.01)
      expect(Number.isFinite(solver.positions[0])).toBe(true)
    }
  }, 30000)

  it('re-settling returns the same shape instead of flattening the bottom again', () => {
    const mesh = buildSimMesh(processObj(sampleObj, { analyzePieces: false }).model)
    const solver = new PlushSolver(mesh, DEFAULT_PARAMS)
    solver.settle()
    const before = size(solver.positions)

    // Each Settle used to snapshot a shape the floor had already clipped, so every press flattened a
    // little more at the bottom, the body got shorter, and the floor ate a higher band next time.
    for (let round = 0; round < 6; round++) {
      solver.setParams({ stuffing: DEFAULT_PARAMS.stuffing, seamPull: 0.5, softness: 0.7 })
      solver.settle(40)
    }
    solver.setParams({ stuffing: DEFAULT_PARAMS.stuffing, seamPull: DEFAULT_PARAMS.seamPull, softness: DEFAULT_PARAMS.softness, gravity: DEFAULT_PARAMS.gravity })
    solver.settle(40)

    const after = size(solver.positions)
    for (let axis = 0; axis < 3; axis++) {
      expect(after[axis] / before[axis]).toBeGreaterThan(0.97)
      expect(after[axis] / before[axis]).toBeLessThan(1.03)
    }

    // Reset then settle must land back on the same silhouette, not on a squashed one.
    solver.reset()
    solver.settle()
    const reset = size(solver.positions)
    for (let axis = 0; axis < 3; axis++) expect(reset[axis] / before[axis]).toBeCloseTo(1, 2)
  }, 30000)
})

