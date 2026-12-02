export type Vec2 = [number, number]
export type Vec3 = [number, number, number]

export interface MeshFace {
  vertices: [number, number, number]
  uvs: [number, number, number]
  pieceId: number
  seamMask: number
}

export interface PatternPiece {
  id: number
  /** Physical pieces share a templateId when one printable shape can produce each instance. */
  templateId?: number
  /** Optional printable copy count override for this piece family. */
  copyCount?: number
  displayId: number
  name: string
  /** False excludes this printable template from generated pattern sheets. */
  includeInPrint?: boolean
  faceIds: number[]
  colorId: string
  mirrored?: boolean
  rotation: number
  /** Grain/direction indicator, two piece-local UV points. Undefined = no direction. */
  direction?: [Vec2, Vec2]
  /** When set, controls arrow caps: 'stretch' = double-headed ↔, 'nap' = single-headed →. Undefined defaults to 'nap'. */
  directionType?: 'stretch' | 'nap'
}


export interface FabricColor {
  id: string
  name: string
  value: string
  /** Optional fur simulation settings; missing = FabricFurSettings defaults. */
  fur?: FabricFurSettings
}

/** Per-fabric fur simulation inputs. All fields have reference defaults when absent. */
export interface FabricFurSettings {
  /** Length of the longer fur strands in centimeters (0–1.6; reference free limit ~1.3). */
  pileLengthCm: number
  /** Percentage of longest strands rendered, 0–100. Default 100 (a full coat, matching the clone). */
  density: number
  /** Strand clumping, -2..2 (higher = clumped "wet" look). Default 0. */
  structure: number
  /** Bend angle of strands towards fur direction, 0–90 degrees. Default 45. */
  bendDeg: number
  /** Fake directional lighting baked into the coat (NdotL into vertex colour). Default true; false renders a flat, unlit coat. */
  lighting?: boolean
}

/** Display fallback when a fabric has no fur yet. Density 100 renders a full coat (the clone's no-cut
 *  look); the reference product's 75 now reads as a deliberately thinner coat via the percentile cut. */
export const DEFAULT_FUR_SETTINGS: FabricFurSettings = { pileLengthCm: 0, density: 100, structure: 0, bendDeg: 45, lighting: true }

export interface DecorationAsset {
  id: string
  name: string
  image: string
  width: number
  height: number
}

export interface DecorationElement {
  id: string
  assetId: string
  pieceId: number
  /** Required, authoritative piece-local 2D anchor. */
  position: Vec2
  /** @deprecated Schema-1/2 import alias. Never emitted by schema-3 writers. */
  uv?: Vec2
  scale: number
  rotation: number
  mirrored: boolean
  /** Edit order; highest wins on overlap. Missing = 0. */
  zIndex?: number
  /** False = Exclude From Printed Pattern. Missing = true. */
  showInPattern?: boolean
  /** False = Exclude From 3D Rendering. Missing = true. */
  showIn3D?: boolean
}

/** Freehand ink in piece-local UV space; the reference stores drawings the same way. */
export interface DecorationStroke {
  id: string
  pieceId: number
  points: Vec2[]
  color: string
  /** Reference raw pen size 0–100; clipping belongs at draw time. */
  size: number
  showInPattern?: boolean
  showIn3D?: boolean
}

/** @deprecated Use DecorationAsset. Retained as a source-compatible type name during the schema-3 migration. */
export type MarkingAsset = DecorationAsset
/** @deprecated Use DecorationElement. Retained as a source-compatible type name during the schema-3 migration. */
export type PatternMarking = DecorationElement

export interface ProjectModel {
  vertices: Vec3[]
  uvs: Vec2[]
  faces: MeshFace[]
  originalSize: Vec3
}

export interface CoordinateFrame {
  right: Vec3
  up: Vec3
  front: Vec3
}

export interface SourceMesh {
  model: ProjectModel
  coordinateFrame: CoordinateFrame
  /** Physical centimeters represented by one model-space unit. */
  modelToPhysicalScale: number
  /** Display-only orientation chosen in the calibration rotate mode. */
  previewOrientation?: { up: Vec3; front: Vec3 }
}

export interface CutGraph { edges: string[] }
export interface PieceSet { pieces: PatternPiece[] }
export interface MaterialPlan {
  fabrics: FabricColor[]
  /** When false, painting targets a single piece instead of its whole template family. Missing = true. */
  symmetricAssignment?: boolean
}
export interface DecorationLayer { assets: DecorationAsset[]; elements: DecorationElement[]; strokes?: DecorationStroke[] }
export type PrintOrientation = 'portrait' | 'landscape'
export type PrintLinePattern = 'solid' | 'dashed' | 'dotted'
export type ColorGuideMode = 'swatches' | 'text'
export type ColorSwatchShape = 'triangle' | 'square' | 'circle'
export type ColorTextMode = 'id' | 'name'
export interface PrintLineSettings {
  visible: boolean
  color: string
  widthMm: number
  pattern: PrintLinePattern
}
export interface AdvancedPrintSettings {
  orientation: PrintOrientation
  marginMm: number
  tileOverlapMm: number
  scaleCorrectionPercent: number
  showLabels: boolean
  colorGuideMode: ColorGuideMode
  colorSwatchShape: ColorSwatchShape
  colorTextMode: ColorTextMode
  showSafeArea: boolean
  showPageNumbers: boolean
  /** Master toggle for the copy-plan card; when off, counts and checklist are hidden. */
  copyPlan: boolean
  showCopyPlan: boolean
  showChecklist: boolean
  cutLine: PrintLineSettings
  stitchLine: PrintLineSettings
  tileLine: PrintLineSettings
}
export interface ProductionProfile {
  allowanceMm: number
  paper: 'A4' | 'A3' | 'Letter' | 'Legal'
  /** Bolt width in cm for fabric forecasts. Optional so older schema-3 docs stay compatible. */
  fabricWidthCm?: number
  /** Optional so existing schema-3 documents remain source-compatible. */
  advanced?: AdvancedPrintSettings
}

export const DEFAULT_FABRIC_WIDTH_CM = 150

export const DEFAULT_ADVANCED_PRINT_SETTINGS: AdvancedPrintSettings = {
  orientation: 'portrait',
  marginMm: 8,
  tileOverlapMm: 6,
  scaleCorrectionPercent: 100,
  showLabels: true,
  colorGuideMode: 'swatches',
  colorSwatchShape: 'circle',
  colorTextMode: 'id',
  showSafeArea: true,
  showPageNumbers: true,
  copyPlan: true,
  showCopyPlan: true,
  showChecklist: false,
  cutLine: { visible: true, color: '#111111', widthMm: 0.45, pattern: 'solid' },
  stitchLine: { visible: true, color: '#555555', widthMm: 0.25, pattern: 'dashed' },
  tileLine: { visible: true, color: '#d25f47', widthMm: 0.35, pattern: 'dashed' },
}

export type ImportDraftStatus = 'queued' | 'analyzing' | 'needs-attention' | 'ready' | 'converted' | 'failed'
export type ImportTool = 'diagnostics' | 'coordinate-frame' | 'cut-graph' | 'piece-families' | 'metadata'

export interface ImportDraft {
  schemaVersion: 1
  id: string
  sourceName: string
  sourceBytes: number
  sourceHash?: string
  createdAt: string
  updatedAt: string
  status: ImportDraftStatus
  activeTool: ImportTool
  sourceText?: string
  processed?: {
    model: ProjectModel
    unreducedModel: ProjectModel
    pieces: PatternPiece[]
    diagnostics: unknown
  }
  issueIds: string[]
  coordinateFrame?: { up: Vec3; front: Vec3; scale: number }
  usePieceFamilies: boolean
  projectName: string
  convertedProjectId?: string
  error?: string
}

export function createImportDraft(sourceName: string, sourceText: string): ImportDraft {
  const now = new Date().toISOString()
  return {
    schemaVersion: 1,
    id: crypto.randomUUID(),
    sourceName,
    sourceBytes: new Blob([sourceText]).size,
    createdAt: now,
    updatedAt: now,
    status: 'queued',
    activeTool: 'diagnostics',
    sourceText,
    issueIds: [],
    usePieceFamilies: false,
    projectName: sourceName.replace(/\.obj$/i, '') || 'Untitled model',
  }
}

/**
 * A scene package owned by the project — the Blender add-on's zip (scene.json + scene.glb) kept as a
 * data URL, the same way decoration artwork is kept, so it travels with the document: snapshots,
 * undo, duplicate and both `.riverify` containers carry it without a second store to keep in sync.
 *
 * ponytail: the document is what autosave rewrites, so a multi-megabyte scene costs base64 on every
 * save and is cloned by each snapshot. Upgrade path is a blob row keyed by `id` plus nothing but a
 * reference here, at the price of a store to keep in sync.
 */
export interface ProjectScene {
  id: string
  name: string
  /** `data:application/zip;base64,…` — the exact scene package the add-on wrote. */
  package: string
  createdAt: string
}

export interface StoredStudioDocument {
  schemaVersion: 3
  id: string
  name: string
  createdAt: string
  updatedAt: string
  sourceMesh: SourceMesh
  cutGraph: CutGraph
  pieceSet: PieceSet
  materialPlan: MaterialPlan
  decorationLayer: DecorationLayer
  productionProfile: ProductionProfile
  /** PNG data URL of the 3D model snapshot, captured by ModelSnapshot and used as the dashboard thumbnail. */
  thumbnail?: string
  /** Scene packages imported into this project; the Size workspace loads one of them by default. */
  scenes?: ProjectScene[]
  /** The scene the viewport shows, or null for none. Missing means the first, so an older project picks one up. */
  sceneId?: string | null
}

/** The sole application document shape. Schema-1/2 DTOs stay in persistence adapters. */
export type StudioDocument = StoredStudioDocument
export type CurrentStudioDocument = StudioDocument

export function createProject(name: string, model: ProjectModel, pattern: PatternPiece[]): CurrentStudioDocument {
  const now = new Date().toISOString()
  const ranges = model.originalSize?.every((value) => Number.isFinite(value) && value > 0) ? model.originalSize : [1, 1, 1]
  return {
    schemaVersion: 3,
    id: crypto.randomUUID(),
    name,
    createdAt: now,
    updatedAt: now,
    sourceMesh: {
      model,
      coordinateFrame: { right: [1, 0, 0], up: [0, 1, 0], front: [0, 0, 1] },
      modelToPhysicalScale: 50 / Math.max(...ranges),
    },
    cutGraph: { edges: seamEdgesFromModel(model) },
    pieceSet: { pieces: pattern },
    materialPlan: { fabrics: [{ id: 'fabric-1', name: 'Main fabric', value: '#d96b4f' }], symmetricAssignment: true },
    decorationLayer: { assets: [], elements: [] },
    productionProfile: { allowanceMm: 6, paper: 'A4', fabricWidthCm: DEFAULT_FABRIC_WIDTH_CM, advanced: structuredClone(DEFAULT_ADVANCED_PRINT_SETTINGS) },
  }
}

export function meshEdgeKey(a: number, b: number): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`
}

export function seamEdgesFromModel(model: ProjectModel): string[] {
  const edges = new Set<string>()
  model.faces.forEach((face) => {
    for (let edge = 0; edge < 3; edge++) {
      if (face.seamMask & (1 << edge)) edges.add(meshEdgeKey(face.vertices[edge], face.vertices[(edge + 1) % 3]))
    }
  })
  return [...edges].sort()
}

export function representativePieceId(pattern: PatternPiece[], pieceId: number): number {
  // Resolve chained templateId links to the root printable template.
  const seen = new Set<number>()
  let current = pieceId
  while (!seen.has(current)) {
    seen.add(current)
    const next = pattern.find((candidate) => candidate.id === current)?.templateId
    if (next === undefined || seen.has(next)) break
    current = next
  }
  return current
}

export function isPatternTemplate(piece: PatternPiece): boolean { return (piece.templateId ?? piece.id) === piece.id }

export function pieceCutCount(pattern: PatternPiece[], pieceId: number): number {
  const representativeId = representativePieceId(pattern, pieceId)
  return pattern.filter((piece) => (piece.templateId ?? piece.id) === representativeId).length
}

export function pieceCopyPlan(pattern: PatternPiece[], pieceId: number): { copies: number; flippedCopies: number; label: string } {
  const representativeId = representativePieceId(pattern, pieceId)
  const pieces = pattern.filter((piece) => (piece.templateId ?? piece.id) === representativeId)
  const override = pattern.find((piece) => piece.id === representativeId)?.copyCount
  if (typeof override === 'number' && Number.isInteger(override) && override >= 0) {
    const count = override
    const copies = count
    const flippedCopies = pieces.some((piece) => piece.mirrored) ? count : 0
    const parts = [copies ? `copy ${copies}` : '', flippedCopies ? `flip-copy ${flippedCopies}` : ''].filter(Boolean)
    return { copies, flippedCopies, label: parts.join(', ') }
  }
  const flippedCopies = pieces.filter((piece) => piece.mirrored).length
  const copies = pieces.length - flippedCopies
  const parts = [copies ? `copy ${copies}` : '', flippedCopies ? `flip-copy ${flippedCopies}` : ''].filter(Boolean)
  return { copies, flippedCopies, label: parts.join(', ') }
}