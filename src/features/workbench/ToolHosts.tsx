import type { ReactNode } from 'react'
import type { WorkspaceToolId } from './toolRegistry'

type ToolNodes = Partial<Record<WorkspaceToolId, ReactNode>>

export function InspectorHost({ tool, nodes, fallback }: { tool: WorkspaceToolId; nodes: ToolNodes; fallback?: ReactNode }) {
  return nodes[tool] ?? fallback ?? null
}

export function ViewportHost({ tool, nodes, fallback }: { tool: WorkspaceToolId; nodes: ToolNodes; fallback: ReactNode }) {
  return nodes[tool] ?? fallback
}