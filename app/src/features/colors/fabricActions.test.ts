import { describe, expect, it, vi } from 'vitest'
import { addFabric, importFabric, paintPiece, removeFabric } from './fabricActions'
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

  it('imports a fabric from another project under a fresh id', () => {
    vi.stubGlobal('crypto', { randomUUID: () => 'imported-id' })
    const source = { id: 'fabric-1', name: 'Sherpa', value: '#faf0d7', fur: { pileLengthCm: 1.2, density: 60, structure: 0, bendDeg: 30 } }
    const next = importFabric(colors, source)
    expect(next).toHaveLength(3)
    expect(next[2]).toEqual({ ...source, id: 'fabric-imported-id' })
    expect(colors).toHaveLength(2)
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

  it('paints a piece and every copy that shares its template', () => {
    const result = paintPiece(pattern, 1, 'fabric-1')
    expect(result.map((piece) => piece.colorId)).toEqual(['fabric-1', 'fabric-1', 'fabric-1'])
  })

  it('paints a lone piece without touching other templates', () => {
    const result = paintPiece(pattern, 1, 'fabric-2')
    expect(result[1].colorId).toBe('fabric-2')
    expect(result[2].colorId).toBe('fabric-1')
  })

  it('asymmetric paint changes only the clicked piece', () => {
    const result = paintPiece(pattern, 1, 'fabric-1', false)
    expect(result[0].colorId).toBe('fabric-2')
    expect(result[1].colorId).toBe('fabric-1')
    expect(result[2].colorId).toBe('fabric-1')
  })

  it('paintPiece stays symmetric by default', () => {
    const result = paintPiece(pattern, 1, 'fabric-1')
    expect(result.map((piece) => piece.colorId)).toEqual(['fabric-1', 'fabric-1', 'fabric-1'])
  })
})
