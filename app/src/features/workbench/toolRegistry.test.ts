// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createWorkspaceToolRegistry, toolForOldView, workspaceTool, WORKSPACE_TOOLS } from './toolRegistry'

describe('workspace tool registry', () => {
  it('uses independent action-oriented tool identifiers and task groups', () => {
    expect(WORKSPACE_TOOLS.map((tool) => tool.id)).toEqual(['document', 'cut', 'pieces', 'materials', 'decorate', 'calibrate', 'produce'])
    expect(new Set(WORKSPACE_TOOLS.map((tool) => tool.group))).toEqual(new Set(['Prepare', 'Cut', 'Compose', 'Verify', 'Produce']))
  })

  it('falls back to cut and translates old bookmarks at the compatibility boundary', () => {
    expect(workspaceTool('unknown').id).toBe('cut')
    expect(toolForOldView('overview')).toBe('document')
    expect(toolForOldView('markings')).toBe('decorate')
    expect(toolForOldView('print')).toBe('produce')
  })

  it('registers independently supplied tools and rejects duplicate identities', () => {
    const tools = createWorkspaceToolRegistry([{ id: 'document', group: 'Prepare', label: 'Document', icon: '/document.svg', inspectorTitle: 'Document' }] as const)
    expect(tools).toHaveLength(1)
    expect(() => createWorkspaceToolRegistry([
      { id: 'document', group: 'Prepare', label: 'Document', icon: '/document.svg', inspectorTitle: 'Document' },
      { id: 'document', group: 'Prepare', label: 'Duplicate', icon: '/duplicate.svg', inspectorTitle: 'Duplicate' },
    ])).toThrow('Duplicate workspace tool id')
  })
})