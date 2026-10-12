import Dexie, { type EntityTable } from 'dexie'
import type { ImportDraft, MeshFace, PatternPiece, StoredStudioDocument, StudioDocument } from '../types/project'
import { migrateDocument, toStoredDocument, type Schema2Document } from './migrateDocument'
import type { SceneConfig } from '../features/preview/scenePackage'

interface ConsolidatedPiece extends PatternPiece {
  flat?: boolean
  cutOnFold?: boolean
  representativeFaceIds?: number[]
  copies?: number
  flippedCopies?: number
}

interface StoredSnapshot {
  id: string
  projectId: string
  name: string
  capturedAt: string
  reason: 'auto' | 'manual'
  document: unknown // StudioDocument persisted via Dexie structured storage
}

export interface StoredScene {
  id: string
  name: string
  /** The whole package blob, kept out of project documents so snapshots never clone megabytes. */
  zip: Blob
  /** The extracted scene.glb — this is what the viewport actually renders. The loader cannot read a ZIP. */
  glb: Blob
  config: SceneConfig
  createdAt: string
}

class RiverifyDatabase extends Dexie {
  projects!: EntityTable<StoredStudioDocument, 'id'>
  importDrafts!: EntityTable<ImportDraft, 'id'>
  documentSnapshots!: EntityTable<StoredSnapshot, 'id'>
  scenes!: EntityTable<StoredScene, 'id'>

  constructor() {
    super('riverify')
    this.version(1).stores({ projects: 'id, updatedAt, name', importDrafts: 'id, updatedAt, status' })
    this.version(2).stores({ projects: 'id, updatedAt, name', importDrafts: 'id, updatedAt, status' })
    this.version(3).stores({ projects: 'id, updatedAt, name', importDrafts: 'id, updatedAt, status' }).upgrade((transaction) =>
      transaction.table('projects').toCollection().modify((project: Schema2Document) => migratePattern(project)))
    this.version(4).stores({ projects: 'id, updatedAt, name', importDrafts: 'id, updatedAt, status' }).upgrade((transaction) =>
      transaction.table('projects').toCollection().modify(() => undefined))
    this.version(5).stores({ projects: 'id, updatedAt, name', importDrafts: 'id, updatedAt, status' }).upgrade((transaction) =>
      transaction.table('projects').toCollection().modify(() => undefined))
    this.version(6).stores({ projects: 'id, updatedAt, name', importDrafts: 'id, updatedAt, status' }).upgrade((transaction) =>
      transaction.table('projects').toCollection().modify(() => undefined))
    this.version(7).stores({ projects: 'id, updatedAt, name', importDrafts: 'id, updatedAt, status' })
    this.version(8).stores({ projects: 'id, updatedAt, name', importDrafts: 'id, updatedAt, status' }).upgrade((transaction) =>
      transaction.table('projects').toCollection().modify((project: unknown) => Object.assign(project as object, toStoredDocument(migrateDocument(project)))))
    this.version(9).stores({ projects: 'id, updatedAt, name', importDrafts: 'id, updatedAt, status' }).upgrade((transaction) =>
      transaction.table('projects').toCollection().modify((project: unknown) => Object.assign(project as object, toStoredDocument(migrateDocument(project)))))
    // Version 10 only introduces documentSnapshots; existing rows are untouched, so no upgrade body.
    this.version(10).stores({ projects: 'id, updatedAt, name', importDrafts: 'id, updatedAt, status', documentSnapshots: 'id, projectId, capturedAt' })
    // Version 11 only introduces scenes; existing rows are untouched, so no upgrade body.
    this.version(11).stores({ projects: 'id, updatedAt, name', importDrafts: 'id, updatedAt, status', documentSnapshots: 'id, projectId, capturedAt', scenes: 'id, createdAt' })
  }
}

export const database = new RiverifyDatabase()

export async function saveProject(project: StudioDocument): Promise<void> {
  const migrated = migrateDocument(project)
  await database.projects.put({ ...toStoredDocument(migrated), updatedAt: new Date().toISOString() })
}

export async function listProjects(): Promise<StudioDocument[]> {
  return (await database.projects.orderBy('updatedAt').reverse().toArray()).map(migrateDocument)
}

export async function getProject(id: string): Promise<StudioDocument | undefined> {
  const project = await database.projects.get(id)
  return project ? migrateDocument(project) : undefined
}

export async function deleteProject(id: string): Promise<void> {
  await database.projects.delete(id)
}

export async function saveImportDraft(draft: ImportDraft): Promise<void> {
  await database.importDrafts.put({ ...draft, updatedAt: new Date().toISOString() })
}

export async function getImportDraft(id: string): Promise<ImportDraft | undefined> {
  return database.importDrafts.get(id)
}

export async function listImportDrafts(): Promise<ImportDraft[]> {
  return database.importDrafts.orderBy('updatedAt').reverse().toArray()
}

export async function deleteImportDraft(id: string): Promise<void> {
  await database.importDrafts.delete(id)
}

export async function saveScene(scene: StoredScene): Promise<void> {
  await database.scenes.put(scene)
}

export async function listScenes(): Promise<StoredScene[]> {
  return database.scenes.orderBy('createdAt').reverse().toArray()
}

export async function deleteScene(id: string): Promise<void> {
  await database.scenes.delete(id)
}

function migratePattern(project: Schema2Document): void {
  const legacyPieces = project.pattern as ConsolidatedPiece[]
  if (!legacyPieces.some((piece) => piece.representativeFaceIds || piece.copies !== undefined || piece.flippedCopies !== undefined)) {
    project.pattern = legacyPieces.map(({ flat: _flat, ...piece }, index) => ({ ...piece, displayId: piece.displayId ?? index + 1 }))
    return
  }

  const nextPieces: PatternPiece[] = []
  for (const piece of legacyPieces) {
    const representativeFaces = piece.representativeFaceIds ?? piece.faceIds
    const representativeSet = new Set(representativeFaces)
    const remainingFaces = piece.faceIds.filter((faceId) => !representativeSet.has(faceId))
    const groups = [representativeFaces, ...faceComponents(remainingFaces, project.model.faces)]
    const representativeId = nextPieces.length
    groups.filter((faceIds) => faceIds.length > 0).forEach((faceIds, groupIndex) => {
      const id = nextPieces.length
      nextPieces.push({
        id,
        templateId: representativeId,
        displayId: representativeId + 1,
        name: groupIndex === 0 ? piece.name : `${piece.name} ${groupIndex + 1}`,
        faceIds,
        colorId: piece.colorId,
        rotation: piece.rotation,
      })
      faceIds.forEach((faceId) => { project.model.faces[faceId].pieceId = id })
    })
  }
  project.pattern = nextPieces
}

function faceComponents(faceIds: number[], faces: MeshFace[]): number[][] {
  const remaining = new Set(faceIds)
  const coordinateOwners = new Map<number, number[]>()
  faceIds.forEach((faceId) => faces[faceId].uvs.forEach((uvId) =>
    coordinateOwners.set(uvId, [...(coordinateOwners.get(uvId) ?? []), faceId])))
  const components: number[][] = []
  while (remaining.size) {
    const start = remaining.values().next().value as number
    const component: number[] = []
    const queue = [start]
    remaining.delete(start)
    while (queue.length) {
      const faceId = queue.pop()!
      component.push(faceId)
      faces[faceId].uvs.forEach((uvId) => (coordinateOwners.get(uvId) ?? []).forEach((neighbor) => {
        if (remaining.delete(neighbor)) queue.push(neighbor)
      }))
    }
    components.push(component)
  }
  return components
}