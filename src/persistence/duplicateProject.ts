import type { StudioDocument } from '../types/project'
import { getProject, saveProject } from './database'

/** Turns "Bear" into "Bear (copy)", "Bear (copy)" into "Bear (copy 2)", and so on. */
export function duplicateName(name: string): string {
  const match = name.match(/^(.*) \(copy(?: (\d+))?\)$/)
  if (!match) return `${name} (copy)`
  const [, base, count] = match
  const next = count ? Number(count) + 1 : 2
  return `${base} (copy ${next})`
}

/** Deep-copies a saved project under a fresh id/name/timestamps and persists the copy. */
export async function duplicateProject(id: string): Promise<StudioDocument> {
  const source = await getProject(id)
  if (!source) throw new Error('The project to duplicate no longer exists.')
  const now = new Date().toISOString()
  const copy: StudioDocument = structuredClone({ ...source, id: crypto.randomUUID(), name: duplicateName(source.name), createdAt: now, updatedAt: now })
  await saveProject(copy)
  return copy
}
