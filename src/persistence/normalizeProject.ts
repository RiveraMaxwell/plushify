import { DEFAULT_ADVANCED_PRINT_SETTINGS, DEFAULT_FABRIC_WIDTH_CM, meshEdgeKey, representativePieceId, seamEdgesFromModel, type AdvancedPrintSettings, type CurrentStudioDocument, type DecorationAsset, type DecorationElement, type FabricColor, type PatternPiece, type PrintLineSettings, type ProjectModel, type SourceMesh, type StudioDocument, type Vec2, type Vec3 } from '../types/project'
import { classifyMirroredPieces } from '../geometry/mirror'
import { isProjectScene, sceneIdFor } from '../features/preview/projectScenes'

/** Repairs only schema 3. Foreign-format aliases are decoded by compatibility adapters. */
export function normalizeProject(document: StudioDocument): CurrentStudioDocument {
  const { sourceMesh, cutGraph, pieceSet, materialPlan, decorationLayer, productionProfile } = document
  const model = sourceMesh.model
  const pattern = normalizePatternData(pieceSet.pieces, model)
  const assets = normalizeAssets(decorationLayer.assets)
  // The project's scenes: packages that are not shaped like one are dropped, and the pointer is
  // resolved here so nothing downstream has to cope with a stale or missing id.
  const scenes = (Array.isArray(document.scenes) ? document.scenes : []).filter(isProjectScene)
    .map((scene) => ({ id: scene.id, name: scene.name, package: scene.package, createdAt: scene.createdAt }))
  return { ...document,
    scenes, sceneId: sceneIdFor(scenes, document.sceneId),
    sourceMesh: { model, coordinateFrame: normalizeFrame(sourceMesh.coordinateFrame), modelToPhysicalScale: positiveNumber(sourceMesh.modelToPhysicalScale) ?? 1, previewOrientation: normalizePreviewOrientation(sourceMesh.previewOrientation) },
    cutGraph: { edges: normalizeSeamEdges(cutGraph.edges, model) }, pieceSet: { pieces: pattern }, materialPlan: { fabrics: materialPlan.fabrics.map(normalizeFur), symmetricAssignment: materialPlan.symmetricAssignment !== false },
    decorationLayer: { assets, elements: normalizeInstances(decorationLayer.elements, assets, pattern) },
    productionProfile: { allowanceMm: nonNegativeNumber(productionProfile.allowanceMm) ?? 6, paper: productionProfile.paper ?? 'A4', fabricWidthCm: positiveNumber(productionProfile.fabricWidthCm) ?? DEFAULT_FABRIC_WIDTH_CM, advanced: normalizeAdvancedPrint(productionProfile.advanced) },
  }
}

function normalizeAdvancedPrint(value: unknown): AdvancedPrintSettings {
  const item = value && typeof value === 'object' ? value as Partial<AdvancedPrintSettings> : {}
  return {
    orientation: item.orientation === 'landscape' ? 'landscape' : 'portrait',
    marginMm: clamp(nonNegativeNumber(item.marginMm) ?? DEFAULT_ADVANCED_PRINT_SETTINGS.marginMm, 3, 30),
    tileOverlapMm: clamp(nonNegativeNumber(item.tileOverlapMm) ?? DEFAULT_ADVANCED_PRINT_SETTINGS.tileOverlapMm, 3, 20),
    scaleCorrectionPercent: clamp(positiveNumber(item.scaleCorrectionPercent) ?? 100, 90, 110),
    showLabels: item.showLabels ?? true,
    colorGuideMode: item.colorGuideMode === 'text' ? 'text' : 'swatches',
    colorSwatchShape: item.colorSwatchShape === 'triangle' || item.colorSwatchShape === 'square' ? item.colorSwatchShape : 'circle',
    colorTextMode: item.colorTextMode === 'name' ? 'name' : 'id',
    showSafeArea: item.showSafeArea ?? true,
    showPageNumbers: item.showPageNumbers ?? true,
    copyPlan: item.copyPlan ?? true,
    showCopyPlan: item.showCopyPlan ?? true,
    showChecklist: item.showChecklist ?? false,
    cutLine: normalizePrintLine(item.cutLine, DEFAULT_ADVANCED_PRINT_SETTINGS.cutLine),
    stitchLine: normalizePrintLine(item.stitchLine, DEFAULT_ADVANCED_PRINT_SETTINGS.stitchLine),
    tileLine: normalizePrintLine(item.tileLine, DEFAULT_ADVANCED_PRINT_SETTINGS.tileLine),
  }
}

function normalizePrintLine(value: unknown, fallback: PrintLineSettings): PrintLineSettings {
  const item = value && typeof value === 'object' ? value as Partial<PrintLineSettings> : {}
  return {
    visible: item.visible ?? fallback.visible,
    color: typeof item.color === 'string' && /^#[0-9a-f]{6}$/i.test(item.color) ? item.color : fallback.color,
    widthMm: clamp(positiveNumber(item.widthMm) ?? fallback.widthMm, 0.1, 2),
    pattern: item.pattern === 'dashed' || item.pattern === 'dotted' ? item.pattern : 'solid',
  }
}

function normalizePatternData(value: PatternPiece[], model: ProjectModel): PatternPiece[] {
  const pattern = normalizeGeneratedPieceNames(value).map((piece) => {
    const direction = normalizeDirection(piece.direction)
    const directionType = direction ? normalizeDirectionType((piece as PatternPiece).directionType) : undefined
    return { ...piece, templateId: piece.templateId ?? piece.id, includeInPrint: piece.includeInPrint !== false, displayId: 0, rotation: Number.isFinite(piece.rotation) ? piece.rotation : 0, ...(direction ? { direction, ...(directionType ? { directionType } : { directionType: undefined }) } : { direction: undefined, directionType: undefined }) }
  })

  let nextId = 0
  pattern.forEach((piece) => {
    piece.displayId = piece.templateId === piece.id ? ++nextId : pattern.find((candidate) => candidate.id === piece.templateId)?.displayId ?? indexDisplayId(pattern, piece.id)
  })
  classifyMirroredPieces(model, pattern)
  return pattern
}

function normalizeDirection(value: unknown): [Vec2, Vec2] | undefined {
  if (!Array.isArray(value) || value.length !== 2) return undefined
  const start = tuple(value[0], 2) as Vec2 | undefined, end = tuple(value[1], 2) as Vec2 | undefined
  if (!start || !end) return undefined
  // A zero-length line carries no direction.
  if (start[0] === end[0] && start[1] === end[1]) return undefined
  return [start, end]
}

function normalizeDirectionType(value: unknown): 'stretch' | 'nap' | undefined {
  return value === 'stretch' || value === 'nap' ? value : undefined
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

function normalizePreviewOrientation(value: unknown): SourceMesh['previewOrientation'] {
  if (!value || typeof value !== 'object') return undefined
  const item = value as Record<string, unknown>
  return vector(item.up) && vector(item.front) ? { up: item.up, front: item.front } : undefined
}

/** Normalizes optional per-fabric fur settings: missing stays missing, present values are clamped to reference ranges. */
export function normalizeFur(fabric: FabricColor): FabricColor {
  if (!fabric.fur) return fabric
  const fur = fabric.fur
  return { ...fabric, fur: {
    pileLengthCm: clamp(nonNegativeNumber(fur.pileLengthCm) ?? 0, 0, 1.6),
    density: clamp(finiteNumber(fur.density) ?? 100, 0, 100),
    structure: clamp(finiteNumber(fur.structure) ?? 0, -2, 2),
    bendDeg: clamp(finiteNumber(fur.bendDeg) ?? 45, 0, 90),
    lighting: typeof fur.lighting === 'boolean' ? fur.lighting : undefined,
  } }
}

function imageSource(value: unknown): string | undefined { return typeof value === 'string' && /^data:image\/(png|svg\+xml)[;,]/i.test(value) ? value : undefined }
function stringValue(value: unknown): string | undefined { return typeof value === 'string' && value.trim() ? value : undefined }
function finiteNumber(value: unknown): number | undefined { return typeof value === 'number' && Number.isFinite(value) ? value : undefined }
function positiveNumber(value: unknown): number | undefined { const number = finiteNumber(value); return number !== undefined && number > 0 ? number : undefined }
function nonNegativeNumber(value: unknown): number | undefined { const number = finiteNumber(value); return number !== undefined && number >= 0 ? number : undefined }
function tuple(value: unknown, length: number): number[] | undefined { if (!Array.isArray(value) || value.length !== length || value.some((item) => finiteNumber(item) === undefined)) return; return value as number[] }
function vector(value: unknown): value is Vec3 { return Boolean(tuple(value, 3)) }
function clamp(value: number, min: number, max: number): number { return Math.min(max, Math.max(min, value)) }
