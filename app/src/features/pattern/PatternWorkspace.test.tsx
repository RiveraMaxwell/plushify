import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { PatternWorkspace } from './PatternWorkspace'
import { createProject } from '../../types/project'

const project = createProject('Test model', {
  vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
  uvs: [[0, 0], [1, 0], [0, 1]],
  faces: [{ uvs: [0, 1, 2], vertices: [0, 1, 2], pieceId: 0, seamMask: 7 }, { uvs: [0, 1, 2], vertices: [0, 1, 2], pieceId: 1, seamMask: 7 }],
  originalSize: [1, 1, 1],
}, [{ id: 0, displayId: 1, name: 'Ear', faceIds: [0], colorId: 'fabric-1', rotation: 0 }, { id: 1, displayId: 2, name: 'Ear 2', faceIds: [1], colorId: 'fabric-1', rotation: 0, templateId: 0 }])

describe('PatternWorkspace', () => {
  it('renders piece labels and selects a clicked face', async () => {
    const onSelect = vi.fn()
    const { container } = render(<PatternWorkspace model={project.sourceMesh!.model} pieces={project.pieceSet!.pieces} selectedPieceId={0} onSelect={onSelect} />)
    expect(screen.getByText('Ear')).toBeInTheDocument()
    expect(screen.queryByText('Ear 2')).not.toBeInTheDocument()
    expect(screen.getByText('#1')).toBeInTheDocument()
    expect(container.querySelectorAll('.pattern-face')).toHaveLength(1)
    await userEvent.click(container.querySelector('.pattern-face')!)
    expect(onSelect).toHaveBeenCalledWith(0)
    expect(container.querySelectorAll('.seam')).toHaveLength(1)
  })

  it('presents equivalent pieces as one unlabeled group in Seams', () => {
    const { container } = render(<PatternWorkspace model={project.sourceMesh!.model} pieces={project.pieceSet!.pieces} selectedPieceId={0} onSelect={vi.fn()} presentation="seams" />)
    expect(container.querySelector('.pattern-face')).toHaveAttribute('data-piece-group', '0')
    expect(container.querySelector('.piece-label')).not.toBeInTheDocument()
    expect(container.querySelector('.pattern-toolbar')).not.toBeInTheDocument()
    expect(container.querySelector('.map-hint')).not.toBeInTheDocument()
    expect(container.querySelector('.pattern-legend')).not.toBeInTheDocument()
  })
})