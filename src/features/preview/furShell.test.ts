import { describe, expect, it } from 'vitest'
import { createFurShell, shouldRenderFurShell } from './furShell'
import type { FabricColor, ProjectModel } from '../../types/project'

const model: ProjectModel = {
  vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
  uvs: [[0, 0], [1, 0], [0, 1]],
  faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 }],
  originalSize: [1, 1, 1],
}
const fabrics: FabricColor[] = [
  { id: 'a', name: 'A', value: '#112233', fur: { pileLengthCm: 0, density: 75, structure: 0, bendDeg: 45 } },
  { id: 'b', name: 'B', value: '#abcdef', fur: { pileLengthCm: 1.2, density: 75, structure: 0, bendDeg: 45 } },
]

describe('shouldRenderFurShell', () => {
  it('is false without fabrics, without fur, and at pile length 0', () => {
    expect(shouldRenderFurShell(undefined)).toBe(false)
    expect(shouldRenderFurShell([{ id: 'a', name: 'A', value: '#112233' }])).toBe(false)
    expect(shouldRenderFurShell([fabrics[0]])).toBe(false) // only fabric has pile 0
  })

  it('is true when any fabric has pile length above zero', () => {
    expect(shouldRenderFurShell([fabrics[1]])).toBe(true)
    expect(shouldRenderFurShell(fabrics)).toBe(true) // mixed: fabric b has pile 1.2
  })
})

describe('createFurShell', () => {
  it('builds one onion layer per density step, tips at full pile', () => {
    // density 50 -> round(50/12.5) = 4 layers of 3 vertices.
    const shell = createFurShell(model, { pileLengthCm: 1, density: 50, structure: 0, bendDeg: 45 }, 1)
    const positions = shell.getAttribute('position')
    expect(positions.count).toBe(12)
    // Layer l sits at pile * l/4 along the smoothed normal ((b-a)x(c-a) = +Z).
    const layerCenter = (layer: number) => (positions.getZ(layer * 3) + positions.getZ(layer * 3 + 1) + positions.getZ(layer * 3 + 2)) / 3
    expect(layerCenter(0)).toBeCloseTo(0.25, 5)
    expect(layerCenter(3)).toBeCloseTo(1, 5) // tip = full pile; silhouette invariant kept
  })

  it('collapses to a single full-pile layer at density 0', () => {
    const shell = createFurShell(model, { pileLengthCm: 1, density: 0, structure: 0, bendDeg: 45 }, 1)
    const positions = shell.getAttribute('position')
    expect(positions.count).toBe(3)
    expect((positions.getZ(0) + positions.getZ(1) + positions.getZ(2)) / 3).toBeCloseTo(1, 5)
  })

  it('scales the offset by modelToPhysicalScale', () => {
    const shell = createFurShell(model, { pileLengthCm: 1, density: 0, structure: 0, bendDeg: 45 }, 0.5)
    const positions = shell.getAttribute('position')
    // 1 model unit = 0.5 cm ⇒ 1 cm of pile = 2 model units of displacement.
    expect((positions.getZ(0) + positions.getZ(1) + positions.getZ(2)) / 3).toBeCloseTo(2, 5)
  })

  it('jitters per-face pile with structure (0 = exact, ±25% at max) and stays deterministic', () => {
    const neutral = createFurShell(model, { pileLengthCm: 1, density: 0, structure: 0, bendDeg: 45 }, 1)
    const spread = createFurShell(model, { pileLengthCm: 1, density: 0, structure: 2, bendDeg: 45 }, 1)
    const again = createFurShell(model, { pileLengthCm: 1, density: 0, structure: 2, bendDeg: 45 }, 1)
    const centerZ = (shell: ReturnType<typeof createFurShell>) => {
      const positions = shell.getAttribute('position')
      return (positions.getZ(0) + positions.getZ(1) + positions.getZ(2)) / 3
    }
    expect(centerZ(spread)).toBeGreaterThan(0.7)
    expect(centerZ(spread)).toBeLessThan(1.3)
    expect(centerZ(spread)).not.toBeCloseTo(1, 3) // structure 2 must be visible on this face
    expect(centerZ(spread)).toBe(centerZ(again)) // hash-based jitter: identical across calls
    expect(centerZ(neutral)).toBeCloseTo(1, 5) // structure 0 keeps the exact pile
  })

  it('writes RGBA vertex colors: white rgb, alpha rising from inner layers to 0.6 tips', () => {
    const shell = createFurShell(model, { pileLengthCm: 1, density: 100, structure: 0, bendDeg: 45 }, 1)
    const positions = shell.getAttribute('position')
    const colors = shell.getAttribute('color')!
    expect(colors.itemSize).toBe(4)
    expect(colors.count).toBe(positions.count) // one RGBA per vertex
    expect(colors.getX(0)).toBe(1) // rgb white -> material color tints it
    expect(colors.getW(colors.count - 1)).toBeCloseTo(0.6, 5) // tip alpha
    expect(colors.getW(0)).toBeLessThan(colors.getW(colors.count - 1)) // inner layers fade in
  })
})

