import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { SeamEditor } from './SeamEditor'
import type { PatternPiece, ProjectModel } from '../../types/project'

const model: ProjectModel = { vertices: [], uvs: [], faces: [], originalSize: [1, 1, 1] }
const pieces: PatternPiece[] = []
const baseProps = { documentName: 'Test', model, pieces, savedEdges: ['0:1'], draft: ['0:1'], canUndo: false, canRedo: false, applying: false, playAnimation: false, onUndo: vi.fn(), onRedo: vi.fn(), onReset: vi.fn(), onApply: vi.fn(), onTogglePlayAnimation: vi.fn() }

describe('SeamEditor', () => {
  it('switches between vertex and knife mode via the icon switch', async () => {
    const onToggleKnife = vi.fn()
    render(<SeamEditor {...baseProps} onToggleKnife={onToggleKnife} />)
    expect(screen.getByRole('button', { name: /vertex mode/i })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: /knife mode/i }))
    expect(onToggleKnife).toHaveBeenCalledOnce()
  })

  it('shows the auto-seam checkbox only in knife mode and toggles it', async () => {
    const onToggleAutoSeam = vi.fn()
    const { rerender } = render(<SeamEditor {...baseProps} knifeEnabled autoSeam onToggleAutoSeam={onToggleAutoSeam} />)
    const checkbox = screen.getByRole('checkbox', { name: /auto-seam/i })
    expect(checkbox).toBeChecked()
    await userEvent.click(checkbox)
    expect(onToggleAutoSeam).toHaveBeenCalledWith(false)
    rerender(<SeamEditor {...baseProps} onToggleAutoSeam={onToggleAutoSeam} />)
    expect(screen.queryByRole('checkbox', { name: /auto-seam/i })).not.toBeInTheDocument()
  })
})