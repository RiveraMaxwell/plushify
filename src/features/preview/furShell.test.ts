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
  it('duplicates the triangle once and offsets shell vertices along the face normal', () => {
    const shell = createFurShell(model, 1, 1) // 1 cm pile, 1 model unit = 1 cm
    shell.computeBoundingSphere()
    const positions = shell.getAttribute('position')
    expect(positions.count).toBe(6) // original 3 + shell 3 (single face)
    const centerZ = (positions.getZ(3) + positions.getZ(4) + positions.getZ(5)) / 3
    expect(centerZ).toBeCloseTo(1, 5) // (b-a)×(c-a) = +Z; offset = 1cm / scale
  })

  it('scales the offset by modelToPhysicalScale', () => {
    const shell = createFurShell(model, 1, 0.5)
    shell.computeBoundingSphere()
    const positions = shell.getAttribute('position')
    // 1 model unit = 0.5 cm ⇒ 1 cm of pile = 2 model units of displacement.
    expect((positions.getZ(3) + positions.getZ(4) + positions.getZ(5)) / 3).toBeCloseTo(2, 5)
  })
})
