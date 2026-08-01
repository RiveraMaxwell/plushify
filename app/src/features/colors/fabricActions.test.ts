import { describe, expect, it, vi } from 'vitest'
import { addFabric, removeFabric } from './fabricActions'
import type { FabricColor, PatternPiece } from '../../types/project'

const colors: FabricColor[] = [
  { id: 'fabric-1', name: 'Main', value: '#112233' },
  { id: 'fabric-2', name: 'Belly', value: '#abcdef' },
]
const pattern = [
  { id: 0, displayId: 0 + 1, name: 'Body', colorId: 'fabric-2' },
  { id: 1, displayId: 1 + 1, name: 'Body 2', colorId: 'fabric-2', templateId: 0 },
  { id: 2, displayId: 2 + 1, name: 'Ear', colorId: 'fabric-1' },
] as PatternPiece[]

describe('fabric actions', () => {
  it('adds a named fabric with a stable unique id', () => {
    vi.stubGlobal('crypto', { randomUUID: () => 'new-id' })
    expect(addFabric(colors)[2]).toEqual({ id: 'fabric-new-id', name: 'Fabric 3', value: '#4f8f83' })
    vi.unstubAllGlobals()
  })

  it('reassigns pieces to the first remaining fabric when a fabric is removed', () => {
    const result = removeFabric(colors, pattern, 'fabric-2')
    expect(result.colors).toEqual([colors[0]])
    expect(result.pattern.map((piece) => piece.colorId)).toEqual(['fabric-1', 'fabric-1', 'fabric-1'])
  })

  it('protects the final fabric', () => {
    const result = removeFabric([colors[0]], pattern, 'fabric-1')
    expect(result.colors).toHaveLength(1)
    expect(result.pattern).toBe(pattern)
  })
})
