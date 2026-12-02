import { useCallback, useEffect, useState } from 'react'
import { deleteProject, listProjects } from '../persistence/database'
import { deleteSnapshotsForProject } from '../persistence/documentHistory'
import { duplicateProject as duplicateSavedProject } from '../persistence/duplicateProject'
import type { StudioDocument } from '../types/project'

export function useProjects() {
  const [projects, setProjects] = useState<StudioDocument[]>([])
  const [loading, setLoading] = useState(true)
  const refresh = useCallback(async () => {
    setProjects(await listProjects())
    setLoading(false)
  }, [])
  useEffect(() => { void refresh() }, [refresh])
  const remove = useCallback(async (id: string) => {
    await deleteSnapshotsForProject(id)
    await deleteProject(id)
    await refresh()
  }, [refresh])
  const duplicate = useCallback(async (id: string) => {
    const copy = await duplicateSavedProject(id)
    await refresh()
    return copy
  }, [refresh])
  return { projects, loading, refresh, remove, duplicate }
}