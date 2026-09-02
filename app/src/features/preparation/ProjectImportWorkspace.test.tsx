import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createProject } from '../../types/project'
import { ProjectImportWorkspace } from './ProjectImportWorkspace'

const navigate = vi.fn()
const parseProjectData = vi.fn()
const saveProject = vi.fn()

vi.mock('react-router-dom', async (importOriginal) => ({
  ...await importOriginal<typeof import('react-router-dom')>(),
  useNavigate: () => navigate,
}))
vi.mock('../../persistence/riverifyArchive', () => ({ parseProjectData: (...args: unknown[]) => parseProjectData(...args) }))
vi.mock('../../persistence/database', () => ({ saveProject: (...args: unknown[]) => saveProject(...args) }))

const project = createProject('Review fox', {
  vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
  uvs: [[0, 0], [1, 0], [0, 1]],
  faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 }],
  originalSize: [1, 1, 1],
}, [{ id: 0, displayId: 1, name: 'Body', faceIds: [0], colorId: 'fabric-1', rotation: 0 }])

function Preview({ model }: { model?: unknown }) { return <div data-testid="preview">{model ? 'model ready' : 'empty'}</div> }

describe('ProjectImportWorkspace', () => {
  beforeEach(() => { navigate.mockReset(); parseProjectData.mockReset(); saveProject.mockReset() })
  afterEach(cleanup)

  it('does not show the 3D viewport before a project file is opened', () => {
    const { container } = render(<MemoryRouter><ProjectImportWorkspace PreviewComponent={Preview} /></MemoryRouter>)

    expect(screen.queryByRole('button', { name: 'Price' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Credits' })).not.toBeInTheDocument()
    expect(screen.queryByTestId('preview')).not.toBeInTheDocument()
    expect(container.querySelector('.project-import-studio')).toHaveClass('without-preview')
  })

  it('reviews a valid project before saving it and imports only on confirmation', async () => {
    parseProjectData.mockResolvedValue({ project, source: 'riverify', warnings: [], details: { container: 'archive', formatVersion: 4, schemaVersion: 3, generatorVersion: '3.2.1' } })
    render(<MemoryRouter><ProjectImportWorkspace PreviewComponent={Preview} /></MemoryRouter>)

    const file = new File(['project'], 'fox.riverify', { type: 'application/vnd.riverify.project' })
    fireEvent.change(screen.getByLabelText(/drop or select/i), { target: { files: [file] } })

    expect(await screen.findByRole('heading', { name: 'Review fox' })).toBeInTheDocument()
    expect(screen.getByText(/Archive v4 · document schema 3 · Riverify 3.2.1/)).toBeInTheDocument()
    expect(screen.getByTestId('preview')).toHaveTextContent('model ready')
    expect(screen.getByTestId('preview').closest('.project-import-studio')).not.toHaveClass('without-preview')
    expect(saveProject).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: /import project/i }))
    await waitFor(() => expect(saveProject).toHaveBeenCalledWith(project))
    expect(navigate).toHaveBeenCalledWith(`/workspace/${project.id}?tool=Showcase`, { state: { importNotice: '' } })
  })

  it('rejects files with the wrong extension before parsing', () => {
    render(<MemoryRouter><ProjectImportWorkspace PreviewComponent={Preview} /></MemoryRouter>)
    const file = new File(['project'], 'fox.zip')
    fireEvent.change(screen.getByLabelText(/drop or select/i), { target: { files: [file] } })
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a .riverify project file.')
    expect(parseProjectData).not.toHaveBeenCalled()
  })
})