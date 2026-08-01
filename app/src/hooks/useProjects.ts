import { useCallback, useEffect, useState } from 'react'
import { deleteProject, listProjects } from '../persistence/database'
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
    await deleteProject(id)
    await refresh()
  }, [refresh])
  return { projects, loading, refresh, remove }
}