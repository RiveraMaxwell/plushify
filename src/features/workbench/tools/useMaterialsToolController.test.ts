import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useMaterialsToolController } from './useMaterialsToolController'
import type { FabricColor, PatternPiece } from '../../../types/project'

const colors: FabricColor[] = [
  { id: 'fabric-1', name: 'Main', value: '#112233' },
  { id: 'fabric-2', name: 'Belly', value: '#abcdef' },
]
const pieces = [
  { id: 0, displayId: 1, name: 'Body', colorId: 'fabric-2' },
  { id: 1, displayId: 2, name: 'Body 2', colorId: 'fabric-2', templateId: 0 },
  { id: 2, displayId: 3, name: 'Ear', colorId: 'fabric-1' },
] as PatternPiece[]

describe('useMaterialsToolController', () => {
  it('paints only the clicked piece when symmetric assignment is off', () => {
    const dispatchSoon = vi.fn()
    const { result } = renderHook(() => useMaterialsToolController(colors, pieces, dispatchSoon, false))
    act(() => result.current.setActiveColorId('fabric-1'))
    act(() => result.current.paint(1))
    expect(dispatchSoon).toHaveBeenCalledWith({
      type: 'replace-materials',
      fabrics: colors,
      pieces: [pieces[0], { ...pieces[1], colorId: 'fabric-1' }, pieces[2]],
    })
  })
})