import { useCallback, useEffect, useState } from 'react'
import { deleteSnapshot, getSnapshot, listSnapshots, type DocumentSnapshot } from '../persistence/documentHistory'
import type { StudioDocument } from '../types/project'

/** Lists, restores and deletes the persisted snapshots for the document being edited. */
export function useDocumentHistory(projectId: string | undefined, loadSnapshotDocument: (doc: StudioDocument) => void) {
  const [snapshots, setSnapshots] = useState<DocumentSnapshot[]>([])
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    if (!projectId) { setSnapshots([]); return }
    setSnapshots(await listSnapshots(projectId))
  }, [projectId])

  useEffect(() => { void refresh() }, [refresh])

  const restore = useCallback(async (id: string) => {
    setBusy(true)
    try {
      const entry = await getSnapshot(id)
      if (entry) loadSnapshotDocument(entry.document)
      await refresh()
    } finally { setBusy(false) }
  }, [loadSnapshotDocument, refresh])

  const remove = useCallback(async (id: string) => {
    await deleteSnapshot(id)
    await refresh()
  }, [refresh])

  return { snapshots, busy, restore, remove, refresh }
}
