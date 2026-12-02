import type { ProjectModel, Vec2 } from '../../types/project'

/**
 * Prototype measurement types for Stretch lab 2. Sketch signatures from
 * `docs/fabric-stretch-heatmap-integration-design.md` (Phase 6), section 3.
 * Pure data â€” no React, no three.
 */

export const LAB2_EPS = 1e-12

/** Per-face classification (math spec section 1). Order = severity. */
export type FaceClass =
  | 'measurable'
  | 'degenerate3d'
  | 'singularChart'
  | 'unmeasurable'
  | 'extreme'

export type GroupMode = 'piece' | 'component'

/**
 * Group table â€” which label owns each face. `piece` = the imported `pieceId`
 * (UV islands), `component` = `faceComponents` over the current seam graph.
 */
export interface GroupTable {
  mode: GroupMode
  keyOf: (faceId: number) => number | undefined
}

/**
 * Per-face edge/vertex tables (3 corners) used by the measurement engine.
 * Corner `k` of face `i` is at `positions[9i + 3k]` / `uvs[6i + 2k]`.
 */
export interface FaceTables {
  faceIds: number[]
  positions: number[]
  uvs: number[]
  groups: GroupTable
  flags: FaceClass[]
}

export interface GeometryInput {
  model: ProjectModel
  tables: FaceTables
}

export type ReferenceKind = 'uv-chart' | 'flat-pattern'
export type CalibrationKind = 'similarity' | 'scale-unit' | 'none'

/** Reference identity (integration design section 3). Provenance travels with every result. */
export interface ReferenceDef {
  kind: ReferenceKind
  id: string
  basis: 'uv-chart' | 'pattern-coords'
  calibration: CalibrationKind
  note?: string
}

/** Mode B reference data (math spec section 9). Not present in plushify â€” reported, never synthesized. */
export interface FlatPatternReference {
  id: string
  label: string
  vertices: Vec2[]
  faces: { vertices: [number, number, number] }[]
  scaleToUnits: 'uv-chart' | 'cm' | 'unknown'
}

export type ChannelId = 'length' | 'area' | 'angle' | 'directional' | 'shear'

/** One measured channel per face, with its classification. */
export interface ChannelMeasurement {
  values: number[]
  flags: FaceClass[]
  worst?: number
  unit: 'dimensionless' | 'radians' | 'log'
}

export interface FaceMeasurements {
  reference: ReferenceDef
  faceCount: number
  flags: FaceClass[]
  channels: Record<ChannelId, ChannelMeasurement>
  coverage: { faceCount: number; flagged: number; measurable: number }
}

export interface CalibrationResult {
  definitionId: string
  mode: 'none' | 'per-group-scale' | 'global-scale'
  scales: Map<number, number> // group key -> scale (group median of measured scale)
  params: Record<string, number>
}

export type CalibrationDefinition = 'none' | 'per-group-scale'

