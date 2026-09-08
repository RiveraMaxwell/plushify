import { cleanup, fireEvent, render, screen } from '@testing-library/react'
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
      {...overrides}
    />,
  )
}

describe('MaterialsToolInspector', () => {
  afterEach(cleanup)

  it('renders the fabric editor', () => {
    renderInspector()
    expect(screen.getByRole('button', { name: 'Show Main options' })).toBeInTheDocument()
  })

  it('no longer renders the symmetry checkbox (it moved to the viewport tool button)', () => {
    renderInspector()
    expect(screen.queryByRole('checkbox', { name: 'Symmetrical fabric assignment' })).toBeNull()
  })

  it('routes fabric edits through dispatchSoon', () => {
    const dispatchSoon = vi.fn()
    renderInspector({ dispatchSoon })
    fireEvent.click(screen.getByRole('button', { name: 'Show Main options' }))
    fireEvent.input(screen.getByRole('textbox', { name: 'Fabric 1 name' }), { target: { value: 'Shell' } })
    expect(dispatchSoon).toHaveBeenCalledWith({ type: 'replace-materials', fabrics: [{ ...colors[0], name: 'Shell' }] })
  })
})