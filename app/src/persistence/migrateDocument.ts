import { seamEdgesFromModel, type CurrentStudioDocument, type DecorationAsset, type DecorationElement, type FabricColor, type PatternPiece, type ProjectModel, type StoredStudioDocument } from '../types/project'
import { normalizeProject } from './normalizeProject'

export interface Schema2Document { schemaVersion: 1 | 2; id: string; name: string; createdAt: string; updatedAt: string; model: ProjectModel; seamEdges?: string[]; pattern: PatternPiece[]; colors: FabricColor[]; markingAssets?: DecorationAsset[]; markings?: DecorationElement[]; settings?: { sizeCm?: number; seamAllowanceMm?: number } }

export function migrateDocument(value: unknown): CurrentStudioDocument {
  if (isSchema3(value)) return normalizeProject(value)
  if (!isSchema2(value)) throw new Error('Unsupported Stitchform document schema.')
  const ranges = value.model.originalSize?.filter((item) => Number.isFinite(item) && item > 0) ?? []
  const referenceRange = ranges[2] ?? Math.max(...ranges, 1), size = positive(value.settings?.sizeCm) ?? 50
  return normalizeProject({ schemaVersion: 3, id: value.id, name: value.name, createdAt: value.createdAt, updatedAt: value.updatedAt,
    sourceMesh: { model: value.model, coordinateFrame: { right: [1, 0, 0], up: [0, 1, 0], front: [0, 0, 1] }, modelToPhysicalScale: size / referenceRange },
    cutGraph: { edges: value.seamEdges ?? seamEdgesFromModel(value.model) }, pieceSet: { pieces: value.pattern }, materialPlan: { fabrics: value.colors },
    decorationLayer: { assets: value.markingAssets ?? [], elements: value.markings ?? [] }, productionProfile: { allowanceMm: nonNegative(value.settings?.seamAllowanceMm) ?? 6, paper: 'A4' } })
}

/** Removes schema-2 projections before a schema-3 document is persisted. */
export function toStoredDocument(value: CurrentStudioDocument): StoredStudioDocument { return value }

function isSchema3(value: unknown): value is CurrentStudioDocument { return isObject(value) && value.schemaVersion === 3 && isObject(value.sourceMesh) && isObject(value.cutGraph) && isObject(value.pieceSet) && isObject(value.materialPlan) && isObject(value.decorationLayer) && isObject(value.productionProfile) }
function isSchema2(value: unknown): value is Schema2Document { return isObject(value) && (value.schemaVersion === 1 || value.schemaVersion === 2) && isObject(value.model) && Array.isArray(value.pattern) && Array.isArray(value.colors) }
function isObject(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function positive(value: unknown): number | undefined { return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined }
function nonNegative(value: unknown): number | undefined { return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined }