// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createWorkspaceToolRegistry, toolForOldView, workspaceTool, WORKSPACE_TOOLS } from './toolRegistry'

describe('workspace tool registry', () => {
  it('uses independent action-oriented tool identifiers and task groups', () => {
    expect(WORKSPACE_TOOLS.map((tool) => tool.id)).toEqual(['Showcase', 'Cutter', 'Pattern', 'Color', 'Marking', 'Size', 'Print'])
    expect(new Set(WORKSPACE_TOOLS.map((tool) => tool.group))).toEqual(new Set(['Prepare', 'Cut', 'Compose', 'Verify', 'Print']))
    expect(WORKSPACE_TOOLS.at(-1)).toMatchObject({ id: 'Print', group: 'Print', label: 'Print', inspectorTitle: 'Print' })
    // Print owns the viewport: no inspector column, no 3D scene. The nesting lab is a page of its own.
    expect(WORKSPACE_TOOLS.filter((tool) => tool.outputOnly).map((tool) => tool.id)).toEqual(['Print'])
  })

  it('falls back to cut and translates old bookmarks at the compatibility boundary', () => {
    expect(workspaceTool('unknown').id).toBe('Cutter')
    expect(toolForOldView('overview')).toBe('Showcase')
    expect(toolForOldView('markings')).toBe('Marking')
    expect(toolForOldView('print')).toBe('Print')
  })

  it('registers independently supplied tools and rejects duplicate identities', () => {
    const tools = createWorkspaceToolRegistry([{ id: 'Showcase', group: 'Prepare', label: 'Document', railLabel: 'Document', icon: '/document.svg', inspectorTitle: 'Document' }] as const)
    expect(tools).toHaveLength(1)
    expect(() => createWorkspaceToolRegistry([
      { id: 'Showcase', group: 'Prepare', label: 'Document', railLabel: 'Document', icon: '/document.svg', inspectorTitle: 'Document' },
      { id: 'Showcase', group: 'Prepare', label: 'Duplicate', railLabel: 'Duplicate', icon: '/duplicate.svg', inspectorTitle: 'Duplicate' },
    ])).toThrow('Duplicate workspace tool id')
  })
})