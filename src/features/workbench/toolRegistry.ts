export type WorkspaceToolId = 'Showcase' | 'Cutter' | 'Pattern' | 'Color' | 'Marking' | 'Size' | 'Print'

export interface WorkspaceToolDescriptor {
  id: WorkspaceToolId
  group: 'Prepare' | 'Cut' | 'Compose' | 'Verify' | 'Print'
  label: string
  railLabel: string
  icon: string
  inspectorTitle: string
  /** Owns the whole viewport: no inspector column, no 3D scene, no HUD. */
  outputOnly?: boolean
}

export function createWorkspaceToolRegistry<T extends WorkspaceToolDescriptor>(tools: readonly T[]): readonly T[] {
  const ids = new Set<string>()
  tools.forEach((tool) => {
    if (ids.has(tool.id)) throw new Error(`Duplicate workspace tool id: ${tool.id}`)
    ids.add(tool.id)
  })
  return tools
}

export const WORKSPACE_TOOLS = createWorkspaceToolRegistry([
  { id: 'Showcase', group: 'Prepare', label: 'Document', railLabel: 'Showcase', icon: '/editor-icons/overview.svg', inspectorTitle: 'Document brief' },
  { id: 'Cutter', group: 'Cut', label: 'Define cuts', railLabel: 'Cutter', icon: '/editor-icons/seams.svg', inspectorTitle: 'Shape the cut' },
  { id: 'Pattern', group: 'Compose', label: 'Pattern list', railLabel: 'Pattern', icon: '/editor-icons/pattern.svg', inspectorTitle: 'Pattern list' },
  { id: 'Color', group: 'Compose', label: 'Assign materials', railLabel: 'Color', icon: '/editor-icons/colors.svg', inspectorTitle: 'Material plan' },
  { id: 'Marking', group: 'Compose', label: 'Compose details', railLabel: 'Marking', icon: '/editor-icons/markings.svg', inspectorTitle: 'Detail composition' },
  { id: 'Size', group: 'Verify', label: 'Calibrate scale', railLabel: 'Size', icon: '/editor-icons/size.svg', inspectorTitle: 'Scale calibration' },
  { id: 'Print', group: 'Print', label: 'Print', railLabel: 'Print', icon: '/editor-icons/print.svg', inspectorTitle: 'Print', outputOnly: true },
] as const)

export function workspaceTool(value: string | null | undefined): WorkspaceToolDescriptor {
  return WORKSPACE_TOOLS.find((tool) => tool.id === value) ?? WORKSPACE_TOOLS[1]
}

const OLD_VIEW_TO_TOOL: Record<string, WorkspaceToolId> = {
  overview: 'Showcase', seams: 'Cutter', pattern: 'Pattern', colors: 'Color', markings: 'Marking', size: 'Size', print: 'Print',
}

export function toolForOldView(view?: string): WorkspaceToolId {
  return OLD_VIEW_TO_TOOL[view ?? 'overview'] ?? 'Cutter'
}
