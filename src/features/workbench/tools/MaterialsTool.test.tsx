import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MaterialsToolInspector } from './MaterialsTool'
import type { FabricColor, PatternPiece } from '../../../types/project'

const colors: FabricColor[] = [{ id: 'fabric-1', name: 'Main', value: '#112233' }]
const pieces = [{ id: 1, displayId: 2, name: 'Front', faceIds: [0], colorId: 'fabric-1', rotation: 0 }] as PatternPiece[]

function renderInspector(overrides: Partial<Parameters<typeof MaterialsToolInspector>[0]> = {}) {
  return render(
    <MaterialsToolInspector
      colors={colors}
      pieces={pieces}
      activeColorId={undefined}
      onActivate={vi.fn()}
      dispatch={vi.fn()}
      dispatchSoon={vi.fn()}
      symmetricAssignment
      onToggleSymmetry={vi.fn()}
      {...overrides}
    />,
  )
}

describe('MaterialsToolInspector', () => {
  afterEach(cleanup)

  it('renders the symmetry switch reflecting document state', () => {
    const view = renderInspector({ symmetricAssignment: false })
    expect(view.getByRole('checkbox', { name: 'Symmetrical fabric assignment' })).not.toBeChecked()
  })

  it('reports toggle changes through onToggleSymmetry', () => {
    const onToggleSymmetry = vi.fn()
    const view = renderInspector({ onToggleSymmetry })
    fireEvent.click(view.getByRole('checkbox', { name: 'Symmetrical fabric assignment' }))
    expect(onToggleSymmetry).toHaveBeenCalledWith(false)
  })
})