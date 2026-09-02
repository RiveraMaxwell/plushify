import { describe, expect, it } from 'vitest'
import { coverMeshData } from './snapshotMesh'
import type { FabricColor, PatternPiece, ProjectModel } from '../../types/project'

const model: ProjectModel = {
  vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
  uvs: [[0, 0], [1, 0], [0, 1]],
  faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 7, seamMask: 0 }],
  originalSize: [1, 1, 1],
}
const pieces = [{ id: 7, colorId: 'c3' }] as unknown as PatternPiece[]
const fabrics = [{ id: 'c3', value: '#ff0000', name: 'Red' }] as unknown as FabricColor[]


describe('coverMeshData', () => {
  it('emits one xyz + rgb per face vertex and paints faces with the piece fabric color', () => {
    const { positions, colors } = coverMeshData(model, pieces, fabrics)
    // 1 triangle * 3 vertices * 3 components
    expect(positions).toHaveLength(9)
    expect(colors).toHaveLength(9)
    expect(Array.from(positions)).toEqual([0, 0, 0, 1, 0, 0, 0, 1, 0])
    // #ff0000 -> r=1, g=0, b=0 for every vertex
    expect(Array.from(colors)).toEqual([1, 0, 0, 1, 0, 0, 1, 0, 0])
  })

  it('falls back to a default color when no fabric matches', () => {
    const { colors } = coverMeshData(model, pieces, [])
    expect(colors[0]).toBeGreaterThan(0) // fallback #de543b has non-zero red
  })
})
