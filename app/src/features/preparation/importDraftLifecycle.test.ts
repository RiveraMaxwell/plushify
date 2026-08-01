// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { ProcessedObj } from '../../geometry/obj'
import type { ImportDraft, StudioDocument } from '../../types/project'
import { analyzeImportDraft, beginImportDraft, convertImportDraft, reviseImportDraft, type ImportDraftLifecyclePorts } from './importDraftLifecycle'

const processed = {
  model: { vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], uvs: [[0, 0], [1, 0], [0, 1]], faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 }], originalSize: [1, 1, 0] },
  unreducedModel: { vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], uvs: [[0, 0], [1, 0], [0, 1]], faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 }], originalSize: [1, 1, 0] },
  pieces: [{ id: 0, displayId: 1, name: 'Piece 1', faceIds: [0], colorId: 'fabric-1', rotation: 0 }],
  diagnostics: { objectCount: 1, groupCount: 1, stretch: { score: .05 } },
} as ProcessedObj

function makePorts(analyze: ImportDraftLifecyclePorts['analyze'] = vi.fn().mockResolvedValue(processed)) {
  const drafts: ImportDraft[] = []
  const projects: StudioDocument[] = []
  const saveDraft = vi.fn(async (draft: ImportDraft) => { drafts.push(structuredClone(draft)) })
  const saveProject = vi.fn(async (project: StudioDocument) => { projects.push(structuredClone(project)) })
  return { drafts, projects, ports: { analyze, saveDraft, saveProject } satisfies ImportDraftLifecyclePorts }
}

describe('preparation draft lifecycle', () => {
  it('persists a queued checkpoint before analysis', async () => {
    const test = makePorts()
    const result = await beginImportDraft('shape.obj', 'v 0 0 0', test.ports)
    expect(test.drafts.map((draft) => draft.status)).toEqual(['queued', 'analyzing', 'ready'])
    expect(result.status).toBe('ready')
  })

  it('persists a failure and can retry the same draft', async () => {
    const analyze = vi.fn().mockRejectedValueOnce(new Error('bad mesh')).mockResolvedValueOnce(processed)
    const test = makePorts(analyze)
    const failed = await beginImportDraft('shape.obj', 'broken', test.ports)
    expect(failed).toMatchObject({ status: 'failed', error: 'bad mesh' })
    const recovered = await analyzeImportDraft(failed, test.ports)
    expect(recovered.status).toBe('ready')
  })

  it('saves edits and marks the draft converted after creating a project', async () => {
    const test = makePorts()
    const draft = await beginImportDraft('shape.obj', 'source', test.ports)
    const edited = await reviseImportDraft(draft, { projectName: 'Calibrated form', usePieceFamilies: true }, test.ports.saveDraft)
    const project = await convertImportDraft(edited, test.ports)
    expect(project.name).toBe('Calibrated form')
    expect(test.drafts.at(-1)).toMatchObject({ status: 'converted', convertedProjectId: project.id })
    expect(test.projects).toHaveLength(1)
  })
})