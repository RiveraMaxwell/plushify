import type { ProcessedObj } from '../../geometry/obj'
import { createImportDraft, createProject, type ImportDraft, type StudioDocument, type Vec3 } from '../../types/project'

export interface ImportDraftLifecyclePorts {
  analyze: (source: string) => Promise<ProcessedObj>
  saveDraft: (draft: ImportDraft) => Promise<void>
  saveProject: (project: StudioDocument) => Promise<void>
}

type DraftObserver = (draft: ImportDraft) => void

function findingsFor(result: ProcessedObj): string[] {
  return [
    ...(result.diagnostics.objectCount > 1 || result.diagnostics.groupCount > 1 ? ['mesh-structure'] : []),
    ...(result.diagnostics.stretch.score >= .2 ? ['surface-distortion'] : []),
  ]
}

async function saveDraft(draft: ImportDraft, save: (draft: ImportDraft) => Promise<void>, observe?: DraftObserver): Promise<ImportDraft> {
  observe?.(draft)
  await save(draft)
  return draft
}

export async function beginImportDraft(sourceName: string, sourceText: string, ports: ImportDraftLifecyclePorts, observe?: DraftObserver): Promise<ImportDraft> {
  const queued = await saveDraft(createImportDraft(sourceName, sourceText), ports.saveDraft, observe)
  return analyzeImportDraft(queued, ports, observe)
}

export async function analyzeImportDraft(draft: ImportDraft, ports: ImportDraftLifecyclePorts, observe?: DraftObserver): Promise<ImportDraft> {
  const analyzing = await saveDraft({ ...draft, status: 'analyzing', error: undefined }, ports.saveDraft, observe)
  try {
    const processed = await ports.analyze(draft.sourceText ?? '')
    const issueIds = findingsFor(processed)
    return saveDraft({ ...analyzing, processed, issueIds, status: issueIds.length ? 'needs-attention' : 'ready' }, ports.saveDraft, observe)
  } catch (reason) {
    return saveDraft({ ...analyzing, status: 'failed', error: reason instanceof Error ? reason.message : 'The model could not be processed.' }, ports.saveDraft, observe)
  }
}

export async function reviseImportDraft(draft: ImportDraft, changes: Partial<ImportDraft>, save: (draft: ImportDraft) => Promise<void>, observe?: DraftObserver): Promise<ImportDraft> {
  return saveDraft({ ...draft, ...changes }, save, observe)
}

export async function convertImportDraft(draft: ImportDraft, ports: Pick<ImportDraftLifecyclePorts, 'saveDraft' | 'saveProject'>, observe?: DraftObserver): Promise<StudioDocument> {
  if (!draft.processed) throw new Error('Analyze the model before creating a document.')
  const result = draft.processed as ProcessedObj
  const pattern = draft.usePieceFamilies ? result.pieces : result.pieces.map((piece) => ({ ...piece, templateId: piece.id }))
  const project = createProject(draft.projectName.trim() || 'Untitled model', draft.usePieceFamilies ? result.model : result.unreducedModel, pattern)
  if (draft.coordinateFrame) {
    const { up, front } = draft.coordinateFrame
    const right: Vec3 = [up[1] * front[2] - up[2] * front[1], up[2] * front[0] - up[0] * front[2], up[0] * front[1] - up[1] * front[0]]
    project.sourceMesh.coordinateFrame = { right, up, front }
  }
  await ports.saveProject(project)
  await saveDraft({ ...draft, status: 'converted', convertedProjectId: project.id }, ports.saveDraft, observe)
  return project
}