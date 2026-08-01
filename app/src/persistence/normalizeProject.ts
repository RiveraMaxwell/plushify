import { meshEdgeKey, representativePieceId, seamEdgesFromModel, type CurrentStudioDocument, type DecorationAsset, type DecorationElement, type PatternPiece, type ProjectModel, type SourceMesh, type StudioDocument, type Vec2, type Vec3 } from '../types/project'
import { classifyMirroredPieces } from '../geometry/mirror'

/** Repairs only schema 3. Foreign-format aliases are decoded by compatibility adapters. */
export function normalizeProject(document: StudioDocument): CurrentStudioDocument {
  const { sourceMesh, cutGraph, pieceSet, materialPlan, decorationLayer, productionProfile } = document
  const model = sourceMesh.model
  const pattern = normalizePatternData(pieceSet.pieces, model)
  const assets = normalizeAssets(decorationLayer.assets)
  return { ...document,
    sourceMesh: { model, coordinateFrame: normalizeFrame(sourceMesh.coordinateFrame), modelToPhysicalScale: positiveNumber(sourceMesh.modelToPhysicalScale) ?? 1 },
    cutGraph: { edges: normalizeSeamEdges(cutGraph.edges, model) }, pieceSet: { pieces: pattern }, materialPlan: { fabrics: materialPlan.fabrics },
    decorationLayer: { assets, elements: normalizeInstances(decorationLayer.elements, assets, pattern) },
    productionProfile: { allowanceMm: nonNegativeNumber(productionProfile.allowanceMm) ?? 6, paper: productionProfile.paper ?? 'A4' },
  }
}

function normalizePatternData(value: PatternPiece[], model: ProjectModel): PatternPiece[] {
  const pattern = normalizeGeneratedPieceNames(value).map((piece) => {
    return { ...piece, templateId: piece.templateId ?? piece.id, displayId: 0, rotation: Number.isFinite(piece.rotation) ? piece.rotation : 0 }
  })
  let nextId = 0
  pattern.forEach((piece) => {
    piece.displayId = piece.templateId === piece.id ? ++nextId : pattern.find((candidate) => candidate.id === piece.templateId)?.displayId ?? indexDisplayId(pattern, piece.id)
  })
  classifyMirroredPieces(model, pattern)
  return pattern
}

function indexDisplayId(pattern: PatternPiece[], pieceId: number): number {
  return pattern.filter((piece) => piece.id <= pieceId && piece.templateId === piece.id).length || 1
}

function normalizeGeneratedPieceNames(pattern: PatternPiece[]): PatternPiece[] {
  const templateNumbers = new Map<number, number>()
  const copyNumbers = new Map<number, number>()
  let templateCount = 0
  return pattern.map((piece) => {
    const representativeId = piece.templateId ?? piece.id
    if (!templateNumbers.has(representativeId)) templateNumbers.set(representativeId, ++templateCount)
    const templateNumber = templateNumbers.get(representativeId)!
    const copyNumber = (copyNumbers.get(representativeId) ?? 0) + 1
    copyNumbers.set(representativeId, copyNumber)
    // Only migrate untouched importer names; user-assigned names remain unchanged.
    if (piece.name !== `Piece ${piece.id + 1}`) return piece
    const name = representativeId === piece.id ? `Piece ${templateNumber}` : `Piece ${templateNumber} copy ${copyNumber}`
    return name === piece.name ? piece : { ...piece, name }
  })
}

function normalizeSeamEdges(value: unknown, model: ProjectModel): string[] {
  if (!Array.isArray(value)) return seamEdgesFromModel(model)
  const valid = new Set(model.faces.flatMap((face) => [0, 1, 2].map((edge) => meshEdgeKey(face.vertices[edge], face.vertices[(edge + 1) % 3]))))
  return [...new Set(value.filter((edge): edge is string => typeof edge === 'string' && valid.has(edge)))].sort()
}

export function normalizeMarkingData(assetValue: unknown, markingValue: unknown, pattern: PatternPiece[]): { assets: DecorationAsset[]; markings: DecorationElement[] } {
  const assets = normalizeAssets(assetValue)
  return { assets, markings: normalizeInstances(markingValue, assets, pattern) }
}

function normalizeAssets(value: unknown): DecorationAsset[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((entry, index) => {
    if (!entry || typeof entry !== 'object') return []
    const item = entry as Record<string, unknown>
    const image = imageSource(item.image), width = positiveNumber(item.width), height = positiveNumber(item.height)
    if (!image || !width || !height) return []
    return [{ id: stringValue(item.id) ?? `imported-asset-${index + 1}`, name: stringValue(item.name) ?? `Marking ${index + 1}`, image, width: Math.min(width, 2), height: Math.min(height, 2) }]
  })
}

function normalizeInstances(value: unknown, assets: DecorationAsset[], pattern: PatternPiece[]): DecorationElement[] {
  if (!Array.isArray(value)) return []
  const assetIds = new Set(assets.map((asset) => asset.id)), pieceIds = new Set(pattern.map((piece) => piece.id))
  return value.flatMap((entry, index) => {
    if (!entry || typeof entry !== 'object') return []
    const item = entry as Record<string, unknown>, assetId = stringValue(item.assetId), position = tuple(item.position ?? item.uv, 2) as Vec2 | undefined, pieceId = finiteNumber(item.pieceId)
    if (!assetId || !assetIds.has(assetId) || !position || pieceId === undefined || !pieceIds.has(pieceId)) return []
    return [{ id: stringValue(item.id) ?? `decoration-${index + 1}`, assetId, pieceId: representativePieceId(pattern, pieceId), position, scale: clamp(positiveNumber(item.scale) ?? 1, 0.05, 10), rotation: finiteNumber(item.rotation) ?? 0, mirrored: item.mirrored === true, zIndex: finiteNumber(item.zIndex) ?? index }]
  })
}

function normalizeFrame(value: SourceMesh['coordinateFrame']): SourceMesh['coordinateFrame'] {
  return value && vector(value.right) && vector(value.up) && vector(value.front) ? value : { right: [1, 0, 0], up: [0, 1, 0], front: [0, 0, 1] }
}

function imageSource(value: unknown): string | undefined { return typeof value === 'string' && /^data:image\/(png|svg\+xml)[;,]/i.test(value) ? value : undefined }
function stringValue(value: unknown): string | undefined { return typeof value === 'string' && value.trim() ? value : undefined }
function finiteNumber(value: unknown): number | undefined { return typeof value === 'number' && Number.isFinite(value) ? value : undefined }
function positiveNumber(value: unknown): number | undefined { const number = finiteNumber(value); return number !== undefined && number > 0 ? number : undefined }
function nonNegativeNumber(value: unknown): number | undefined { const number = finiteNumber(value); return number !== undefined && number >= 0 ? number : undefined }
function tuple(value: unknown, length: number): number[] | undefined { if (!Array.isArray(value) || value.length !== length || value.some((item) => finiteNumber(item) === undefined)) return; return value as number[] }
function vector(value: unknown): value is Vec3 { return Boolean(tuple(value, 3)) }
function clamp(value: number, min: number, max: number): number { return Math.min(max, Math.max(min, value)) }