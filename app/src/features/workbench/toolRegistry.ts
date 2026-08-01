export type WorkspaceToolId = 'document' | 'cut' | 'pieces' | 'materials' | 'decorate' | 'calibrate' | 'produce'

export interface WorkspaceToolDescriptor {
  id: WorkspaceToolId
  group: 'Prepare' | 'Cut' | 'Compose' | 'Verify' | 'Produce'
  label: string
  icon: string
  inspectorTitle: string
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
  { id: 'document', group: 'Prepare', label: 'Document', icon: '/editor-icons/overview.svg', inspectorTitle: 'Document brief' },
  { id: 'cut', group: 'Cut', label: 'Define cuts', icon: '/editor-icons/seams.svg', inspectorTitle: 'Shape the cut' },
  { id: 'pieces', group: 'Compose', label: 'Piece setup', icon: '/editor-icons/pattern.svg', inspectorTitle: 'Piece setup' },
  { id: 'materials', group: 'Compose', label: 'Assign materials', icon: '/editor-icons/colors.svg', inspectorTitle: 'Material plan' },
  { id: 'decorate', group: 'Compose', label: 'Compose details', icon: '/editor-icons/markings.svg', inspectorTitle: 'Detail composition' },
  { id: 'calibrate', group: 'Verify', label: 'Calibrate scale', icon: '/editor-icons/size.svg', inspectorTitle: 'Scale calibration' },
  { id: 'produce', group: 'Produce', label: 'Generate output', icon: '/editor-icons/print.svg', inspectorTitle: 'Production output' },
] as const)

export function workspaceTool(value: string | null | undefined): WorkspaceToolDescriptor {
  return WORKSPACE_TOOLS.find((tool) => tool.id === value) ?? WORKSPACE_TOOLS[1]
}

const OLD_VIEW_TO_TOOL: Record<string, WorkspaceToolId> = {
  overview: 'document', seams: 'cut', pattern: 'pieces', colors: 'materials', markings: 'decorate', size: 'calibrate', print: 'produce',
}

export function toolForOldView(view?: string): WorkspaceToolId {
  return OLD_VIEW_TO_TOOL[view ?? 'overview'] ?? 'cut'
}