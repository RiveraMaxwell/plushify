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
  displayId: number
  name: string
  faceIds: number[]
  colorId: string
  mirrored?: boolean
  rotation: number
}

export interface FabricColor {
  id: string
  name: string
  value: string
}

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
  zIndex?: number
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
}

export interface CutGraph { edges: string[] }
export interface PieceSet { pieces: PatternPiece[] }
export interface MaterialPlan { fabrics: FabricColor[] }
export interface DecorationLayer { assets: DecorationAsset[]; elements: DecorationElement[] }
export interface ProductionProfile {
  allowanceMm: number
  paper: 'A4' | 'A3' | 'Letter' | 'Legal'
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
    materialPlan: { fabrics: [{ id: 'fabric-1', name: 'Main fabric', value: '#d96b4f' }] },
    decorationLayer: { assets: [], elements: [] },
    productionProfile: { allowanceMm: 6, paper: 'A4' },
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
  const piece = pattern.find((candidate) => candidate.id === pieceId)
  return piece?.templateId ?? piece?.id ?? pieceId
}

export function isPatternTemplate(piece: PatternPiece): boolean { return (piece.templateId ?? piece.id) === piece.id }

export function pieceCutCount(pattern: PatternPiece[], pieceId: number): number {
  const representativeId = representativePieceId(pattern, pieceId)
  return pattern.filter((piece) => (piece.templateId ?? piece.id) === representativeId).length
}

export function pieceCopyPlan(pattern: PatternPiece[], pieceId: number): { copies: number; flippedCopies: number; label: string } {
  const representativeId = representativePieceId(pattern, pieceId)
  const pieces = pattern.filter((piece) => (piece.templateId ?? piece.id) === representativeId)
  const flippedCopies = pieces.filter((piece) => piece.mirrored).length
  const copies = pieces.length - flippedCopies
  const parts = [copies ? `copy ${copies}` : '', flippedCopies ? `flip-copy ${flippedCopies}` : ''].filter(Boolean)
  return { copies, flippedCopies, label: parts.join(', ') }
}