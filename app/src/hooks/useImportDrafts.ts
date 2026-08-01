import { useCallback, useEffect, useState } from 'react'
import { deleteImportDraft, listImportDrafts } from '../persistence/database'
import type { ImportDraft } from '../types/project'

export function useImportDrafts() {
  const [drafts, setDrafts] = useState<ImportDraft[]>([])
  const [loading, setLoading] = useState(true)
  const refresh = useCallback(async () => {
    setDrafts((await listImportDrafts()).filter((draft) => draft.status !== 'converted'))
    setLoading(false)
  }, [])
  useEffect(() => { void refresh() }, [refresh])
  const remove = useCallback(async (id: string) => { await deleteImportDraft(id); await refresh() }, [refresh])
  return { drafts, loading, refresh, remove }
}