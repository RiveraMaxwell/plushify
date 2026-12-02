import type { StudioDocument } from '../types/project'
import { database } from './database'

export interface DocumentSnapshot {
  id: string
  projectId: string
  name: string
  capturedAt: string
  reason: 'auto' | 'manual'
  document: StudioDocument
}

export const MAX_AUTO_SNAPSHOTS_PER_PROJECT = 12

export function snapshotId(projectId: string): string {
  return `${projectId}::${Date.now()}-${crypto.randomUUID().slice(0, 8)}`
}

/** Keeps manual snapshots and only the newest `MAX_AUTO_SNAPSHOTS_PER_PROJECT` auto rows. Pure. */
export function keepNewestAuto(snapshots: readonly DocumentSnapshot[]): DocumentSnapshot[] {
  const sorted = [...snapshots].sort((a, b) => (a.capturedAt < b.capturedAt ? 1 : -1))
  const manual = sorted.filter((snapshot) => snapshot.reason !== 'auto')
  const auto = sorted.filter((snapshot) => snapshot.reason === 'auto').slice(0, MAX_AUTO_SNAPSHOTS_PER_PROJECT)
  return [...manual, ...auto]
}

export async function captureSnapshot(project: StudioDocument, reason: 'auto' | 'manual'): Promise<void> {
  const snapshot: DocumentSnapshot = {
    id: snapshotId(project.id), projectId: project.id, name: project.name,
    capturedAt: new Date().toISOString(), reason, document: project,
  }
  await database.transaction('rw', database.documentSnapshots, async () => {
    await database.documentSnapshots.put(snapshot)
    const existing = await database.documentSnapshots.where('projectId').equals(project.id).toArray() as DocumentSnapshot[]
    const keep = keepNewestAuto(existing)
    await Promise.all(existing.filter((row) => !keep.some((kept) => kept.id === row.id)).map((row) => database.documentSnapshots.delete(row.id)))
  })
}

export async function listSnapshots(projectId: string): Promise<DocumentSnapshot[]> {
  return (await database.documentSnapshots.where('projectId').equals(projectId).sortBy('capturedAt')).reverse() as DocumentSnapshot[]
}

export async function getSnapshot(id: string): Promise<DocumentSnapshot | undefined> {
  return database.documentSnapshots.get(id) as Promise<DocumentSnapshot | undefined>
}

export async function deleteSnapshot(id: string): Promise<void> {
  await database.documentSnapshots.delete(id)
}

export async function deleteSnapshotsForProject(projectId: string): Promise<void> {
  await database.documentSnapshots.where('projectId').equals(projectId).delete()
}
