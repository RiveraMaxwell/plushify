import type { StudioDocument, StoredStudioDocument } from '../types/project'
import { importPlushifyProject } from '../compat/plushify/importPlushify'
import { migrateDocument, toStoredDocument } from './migrateDocument'

type JsonObject = Record<string, unknown>
export const PROJECT_EXTENSION = '.stitchform'
export const PROJECT_MIME_TYPE = 'application/vnd.stitchform.project'
export const MAX_PROJECT_FILE_BYTES = 25 * 1024 * 1024

export interface ImportedProject { project: StudioDocument; source: 'stitchform' | 'stitchform-raw' | 'plushify'; warnings: string[] }

export function parseProjectFile(text: string): ImportedProject {
  if (new Blob([text]).size > MAX_PROJECT_FILE_BYTES) throw new Error('This project file is larger than the 25 MB import limit.')
  let value: unknown
  try { value = JSON.parse(text) } catch { throw new Error('This project file is not valid JSON.') }
  if (!isObject(value)) throw new Error('This project file does not contain a project object.')
  if (value.format === 'stitchform-project') {
    if (value.formatVersion !== 1 && value.formatVersion !== 2) throw new Error(`Unsupported Stitchform project version: ${String(value.formatVersion)}.`)
    if (!isObject(value.project)) throw new Error('This Stitchform file is missing its project data.')
    return { project: value.formatVersion === 2 ? importSchema3Project(value.project) : importCurrentProject(value.project), source: 'stitchform', warnings: [] }
  }
  if (value.schemaVersion === 3 && value.sourceMesh) return { project: importSchema3Project(value), source: 'stitchform-raw', warnings: [] }
  if ((value.schemaVersion === 1 || value.schemaVersion === 2) && value.model) return { project: importCurrentProject(value), source: 'stitchform-raw', warnings: value.schemaVersion === 1 ? ['Imported an older raw Stitchform project.'] : [] }
  const warnings: string[] = []
  return { project: importPlushifyProject(value, warnings), source: 'plushify', warnings }
}

export function exportPlush(project: StudioDocument, appVersion = '0.0.0'): string {
  return JSON.stringify({ format: 'stitchform-project', formatVersion: 2, generator: { name: 'Stitchform', version: appVersion }, exportedAt: new Date().toISOString(), project: toStoredDocument(migrateDocument(project)) }, null, 2)
}

export function projectFileName(name: string): string {
  const safe = name.trim().replace(/[^a-z0-9_-]+/gi, '_').replace(/^_+|_+$/g, '').toLowerCase()
  return `${safe || 'untitled-project'}${PROJECT_EXTENSION}`
}

function importCurrentProject(value: JsonObject): StudioDocument {
  assertCore(value)
  const now = new Date().toISOString(), project = migrateDocument({ ...value, id: crypto.randomUUID(), createdAt: now, updatedAt: now })
  validateProject(project)
  return project
}

function importSchema3Project(value: JsonObject): StudioDocument {
  const now = new Date().toISOString()
  const project = migrateDocument({ ...value, id: crypto.randomUUID(), createdAt: now, updatedAt: now } as StoredStudioDocument)
  validateProject(project)
  return project
}

function assertCore(value: JsonObject): void {
  if (!isObject(value.model) || !Array.isArray(value.model.vertices) || !Array.isArray(value.model.uvs) || !Array.isArray(value.model.faces)) throw new Error('The project model is incomplete.')
  tuples(value.model.vertices, 3, 'model vertices'); tuples(value.model.uvs, 2, 'model UV coordinates')
  if (!Array.isArray(value.pattern) || !Array.isArray(value.colors)) throw new Error('The project pattern or fabric palette is missing.')
}

function validateProject(project: StudioDocument): void {
  const { vertices, uvs, faces } = project.sourceMesh.model, pattern = project.pieceSet.pieces, colors = project.materialPlan.fabrics
  if (!vertices.length || !uvs.length || !faces.length || !pattern.length || !colors.length) throw new Error('The project contains empty geometry, pattern, or fabric data.')
  const pieceIds = new Set(pattern.map((piece) => piece.id)), colorIds = new Set(colors.map((color) => color.id))
  if (pieceIds.size !== pattern.length || colorIds.size !== colors.length) throw new Error('The project contains duplicate piece or fabric IDs.')
  faces.forEach((face, id) => {
    if (!triple(face.vertices)?.every((index) => index >= 0 && index < vertices.length) || !triple(face.uvs)?.every((index) => index >= 0 && index < uvs.length)) throw new Error(`Face ${id} contains an invalid geometry index.`)
    if (!pieceIds.has(face.pieceId) || !Number.isInteger(face.seamMask) || face.seamMask < 0 || face.seamMask > 7) throw new Error(`Face ${id} contains invalid pattern data.`)
  })
  pattern.forEach((piece) => {
    if (!colorIds.has(piece.colorId) || piece.faceIds.some((id) => !Number.isInteger(id) || id < 0 || id >= faces.length)) throw new Error(`Pattern piece ${piece.name} contains an invalid reference.`)
    if (!pieceIds.has(piece.templateId ?? piece.id)) throw new Error(`Pattern piece ${piece.name} has an invalid template.`)
  })
  const assetIds = new Set(project.decorationLayer.assets.map((asset) => asset.id))
  project.decorationLayer.elements.forEach((marking) => { if (!assetIds.has(marking.assetId) || !pieceIds.has(marking.pieceId)) throw new Error('A marking references missing artwork or a missing pattern piece.') })
}

function tuples(value: unknown, length: number, label: string): number[][] { if (!Array.isArray(value)) throw new Error(`The project is missing ${label}.`); return value.map((entry, index) => { if (!Array.isArray(entry) || entry.length < length || entry.slice(0, length).some((item) => typeof item !== 'number' || !Number.isFinite(item))) throw new Error(`Invalid ${label} entry at index ${index}.`); return entry.slice(0, length) as number[] }) }
function triple(value: unknown): [number, number, number] | undefined { return Array.isArray(value) && value.length === 3 && value.every(Number.isInteger) ? value as [number, number, number] : undefined }
function isObject(value: unknown): value is JsonObject { return typeof value === 'object' && value !== null && !Array.isArray(value) }