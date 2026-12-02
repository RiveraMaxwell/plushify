import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PreparationWorkspace } from './PreparationWorkspace'

const processModel = vi.fn()
const saveImportDraft = vi.fn()

vi.mock('../../workers/processModel', () => ({ processModel: (...args: unknown[]) => processModel(...args) }))
vi.mock('../../persistence/database', () => ({
  getImportDraft: vi.fn(),
  saveImportDraft: (...args: unknown[]) => saveImportDraft(...args),
  saveProject: vi.fn(),
}))

const model = {
  vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
  uvs: [[0, 0], [1, 0], [0, 1]],
  faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 }],
  originalSize: [1, 1, 1],
}

function Preview({ model: previewModel }: { model?: unknown }) {
  return <div data-testid="preview">{previewModel ? 'model ready' : 'empty'}</div>
}

describe('PreparationWorkspace', () => {
  beforeEach(() => {
    processModel.mockReset()
    saveImportDraft.mockReset().mockResolvedValue(undefined)
  })
  afterEach(cleanup)

  it('shows the 3D viewport only after an OBJ file has been opened and processed', async () => {
    const { container } = render(<MemoryRouter><PreparationWorkspace PreviewComponent={Preview} /></MemoryRouter>)

    expect(screen.queryByRole('button', { name: 'Price' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Credits' })).not.toBeInTheDocument()
    expect(screen.queryByTestId('preview')).not.toBeInTheDocument()
    expect(container.querySelector('.import-studio')).toHaveClass('without-preview')

    processModel.mockResolvedValue({
      model,
      unreducedModel: model,
      pieces: [{ id: 0, displayId: 1, name: 'Body', faceIds: [0], colorId: 'fabric-1', rotation: 0 }],
      diagnostics: { objectCount: 1, groupCount: 1, stretch: { score: 0 } },
    })
    const file = new File(['v 0 0 0'], 'fox.obj', { type: 'text/plain' })
    fireEvent.change(screen.getByLabelText(/drop or select/i), { target: { files: [file] } })

    expect(await screen.findByTestId('preview')).toHaveTextContent('model ready')
    expect(screen.getByTestId('preview').closest('.import-studio')).not.toHaveClass('without-preview')
    expect(screen.getByTestId('preview').closest('.import-studio')).toHaveClass('has-review')
    expect(screen.getAllByRole('button', { name: /create working document/i })).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /next/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /back/i })).not.toBeInTheDocument()
  })
})