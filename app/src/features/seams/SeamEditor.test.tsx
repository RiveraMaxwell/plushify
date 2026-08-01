import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { SeamEditor } from './SeamEditor'
import type { PatternPiece, ProjectModel } from '../../types/project'

const model: ProjectModel = { vertices: [], uvs: [], faces: [], originalSize: [1, 1, 1] }
const pieces: PatternPiece[] = []
const baseProps = { documentName: 'Test', model, pieces, savedEdges: ['0:1'], draft: ['0:1'], canUndo: false, canRedo: false, applying: false, mirrorEnabled: false, unmatchedMirrorEdges: 0, pathStarted: false, onUndo: vi.fn(), onRedo: vi.fn(), onReset: vi.fn(), onApply: vi.fn(), onToggleMirror: vi.fn(), onCancelPath: vi.fn() }

describe('SeamEditor', () => {
  it('toggles Mirror X', async () => {
    const onToggleMirror = vi.fn()
    render(<SeamEditor {...baseProps} onToggleMirror={onToggleMirror} />)
    await userEvent.click(screen.getByRole('button', { name: /mirror x/i }))
    expect(onToggleMirror).toHaveBeenCalledOnce()
    expect(screen.queryByRole('button', { name: /export current obj/i })).not.toBeInTheDocument()
  })

  it('reports mirror edges without reliable partners', () => {
    render(<SeamEditor {...baseProps} mirrorEnabled unmatchedMirrorEdges={3} />)
    expect(screen.getByText(/3 mesh edges lack reliable mirror partners/i)).toBeInTheDocument()
  })

  it('shows vertex path instructions and cancels a started path', async () => {
    const onCancelPath = vi.fn()
    const { container } = render(<SeamEditor {...baseProps} pathStarted onCancelPath={onCancelPath} />)
    expect(screen.getByText(/choose the destination vertex/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /edge/i })).not.toBeInTheDocument()
    await userEvent.click(within(container).getByRole('button', { name: /cancel/i }))
    expect(onCancelPath).toHaveBeenCalledOnce()
  })
})