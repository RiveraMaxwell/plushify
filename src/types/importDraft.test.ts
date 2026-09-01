import { describe, expect, it } from 'vitest'
import { createImportDraft } from './project'

describe('import drafts', () => {
  it('creates a resumable preparation record before analysis', () => {
    const draft = createImportDraft('animal.obj', 'v 0 0 0\n')
    expect(draft).toMatchObject({
      sourceName: 'animal.obj',
      status: 'queued',
      activeTool: 'diagnostics',
      projectName: 'animal',
      issueIds: [],
      usePieceFamilies: false,
    })
    expect(draft.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(draft.sourceBytes).toBeGreaterThan(0)
  })
})