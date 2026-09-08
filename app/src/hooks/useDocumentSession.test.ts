import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StudioDocument } from '../types/project'

const saved = vi.fn()
vi.mock('../persistence/database', () => ({
  getProject: vi.fn(async () => ({}) as StudioDocument),
  saveProject: (...args: unknown[]) => saved(...args),
}))

import { executeDocumentCommand, useDocumentSession } from './useDocumentSession'
import { createProject, type PatternPiece, type ProjectModel } from '../types/project'

const model: ProjectModel = { vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 1]], uvs: [[0, 0], [1, 0], [0, 1]], faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 1, seamMask: 7 }], originalSize: [1, 1, 1] }
const pattern: PatternPiece[] = [{ id: 1, displayId: 2, name: 'Front', faceIds: [0], colorId: 'fabric-1', rotation: 0 }]
const project = createProject('Doc', model, pattern)

describe('executeDocumentCommand', () => {
  it('toggles symmetric assignment', () => {
    expect(executeDocumentCommand(project, { type: 'set-material-symmetry', enabled: false }).materialPlan.symmetricAssignment).toBe(false)
  })

  it('keeps symmetric assignment through fabric edits', () => {
    const off = executeDocumentCommand(project, { type: 'set-material-symmetry', enabled: false })
    const next = executeDocumentCommand(off, { type: 'replace-materials', fabrics: off.materialPlan.fabrics })
    expect(next.materialPlan.symmetricAssignment).toBe(false)
  })
})

function baseDocument(): StudioDocument {
  return {
    id: 'p1', name: 'Doc', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    thumbnail: undefined, importNotice: undefined,
  } as unknown as StudioDocument
}

async function setup() {
  const { getProject } = await import('../persistence/database')
  vi.mocked(getProject).mockResolvedValue(baseDocument())
  const rendered = renderHook(() => useDocumentSession('p1'))
  await waitFor(() => expect(rendered.result.current.document?.name).toBe('Doc'))
  return rendered
}

describe('useDocumentSession', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('reports saved once the loaded document is the last persisted one', async () => {
    const { result } = await setup()
    expect(result.current.saveState).toBe('saved')
    expect(result.current.isDirty).toBe(false)
  })

  it('can undo and redo a rename command', async () => {
    const { result } = await setup()
    act(() => result.current.dispatch({ type: 'rename-document', name: 'Renamed' }))
    expect(result.current.document?.name).toBe('Renamed')
    expect(result.current.canUndo).toBe(true)
    act(() => result.current.undo())
    expect(result.current.document?.name).toBe('Doc')
    expect(result.current.canRedo).toBe(true)
    act(() => result.current.redo())
    expect(result.current.document?.name).toBe('Renamed')
  })

  it('persists on every committed change and returns to saved', async () => {
    const { result } = await setup()
    act(() => result.current.dispatch({ type: 'rename-document', name: 'Renamed' }))
    await waitFor(() => expect(saved).toHaveBeenCalled())
    await waitFor(() => expect(result.current.saveState).toBe('saved'))
    expect(result.current.isDirty).toBe(false)
  })

  it('coalesces rapid deferred edits into one undo step', async () => {
    const { result } = await setup()
    act(() => { result.current.dispatchSoon({ type: 'rename-document', name: 'A' }) })
    act(() => { result.current.dispatchSoon({ type: 'rename-document', name: 'B' }) })
    act(() => { result.current.dispatchSoon({ type: 'rename-document', name: 'C' }) })
    expect(result.current.document?.name).toBe('C')
    act(() => result.current.undo())
    // The whole burst (A, B, C) reverts in one step back to the loaded document.
    expect(result.current.document?.name).toBe('Doc')
    expect(result.current.canRedo).toBe(true)
  })
})
