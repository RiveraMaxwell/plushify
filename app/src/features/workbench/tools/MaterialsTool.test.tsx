import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MaterialsToolInspector } from './MaterialsTool'
import type { FabricColor, PatternPiece, StudioDocument } from '../../../types/project'

const savedProjects = vi.fn(async () => [] as StudioDocument[])
vi.mock('../../../persistence/database', () => ({ listProjects: () => savedProjects() }))

const colors: FabricColor[] = [{ id: 'fabric-1', name: 'Main', value: '#112233' }]
const pieces = [{ id: 1, displayId: 2, name: 'Front', faceIds: [0], colorId: 'fabric-1', rotation: 0 }] as PatternPiece[]

function savedProject(id: string, name: string, fabrics: FabricColor[]) {
  return { id, name, materialPlan: { fabrics } } as unknown as StudioDocument
}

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
  afterEach(() => { cleanup(); savedProjects.mockReset().mockResolvedValue([]) })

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

  it('lists the fabrics of other projects and hides the current project', async () => {
    savedProjects.mockResolvedValue([
      savedProject('current', 'Bear', colors),
      savedProject('other', 'Fox', [{ id: 'fabric-9', name: 'Sherpa', value: '#faf0d7' }]),
    ])
    renderInspector({ projectId: 'current' })
    fireEvent.click(screen.getByRole('button', { name: 'Import from project' }))
    expect(await screen.findByText('Fox')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Import from project' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()
    expect(screen.queryByText('Bear')).toBeNull()
    expect(screen.getByRole('button', { name: 'Import Sherpa from Fox' })).toBeInTheDocument()
  })

  it('copies an imported fabric into this project under a fresh id', async () => {
    vi.stubGlobal('crypto', { randomUUID: () => 'new-id' })
    const dispatch = vi.fn()
    savedProjects.mockResolvedValue([savedProject('other', 'Fox', [{ id: 'fabric-9', name: 'Sherpa', value: '#faf0d7' }])])
    renderInspector({ projectId: 'current', dispatch })
    fireEvent.click(screen.getByRole('button', { name: 'Import from project' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Import Sherpa from Fox' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'replace-materials', fabrics: [colors[0], { id: 'fabric-new-id', name: 'Sherpa', value: '#faf0d7' }] })
    vi.unstubAllGlobals()
  })

  it('says when no other project has materials to import', async () => {
    savedProjects.mockResolvedValue([savedProject('current', 'Bear', colors)])
    renderInspector({ projectId: 'current' })
    fireEvent.click(screen.getByRole('button', { name: 'Import from project' }))
    expect(await screen.findByText('No other saved project has materials to import.')).toBeInTheDocument()
  })
})

