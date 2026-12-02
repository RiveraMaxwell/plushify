import { useMemo, type ComponentType } from 'react'
import { SizeEditor } from '../../size/SizeEditor'
import type { ProductionDocument } from '../../print/printLayout'
import { DEFAULT_FABRIC_WIDTH_CM, type CoordinateFrame, type FabricColor, type PatternPiece, type ProjectModel, type StudioDocument, type Vec2, type Vec3 } from '../../../types/project'
import type { SizeUnit } from '../../size/sizeUnits'
import type { useCalibrationToolController } from './useCalibrationToolController'

export interface CalibrationPreviewProps {
  model: ProjectModel
  pattern: PatternPiece[]
  fabrics: FabricColor[]
  onReady: () => void
  compareScale: number
  humanHeightCm: number
  onHumanHeightChange: (height: number) => void
  boundsScale: number
  coordinateFrame: CoordinateFrame
  sizeUnit: SizeUnit
  roundedSize: boolean
  measurementPoints?: Vec3[]
  onSurfaceClick?: (pieceId: number, uv: Vec2, point: Vec3) => void
  onSurfaceMove?: (pieceId: number, uv: Vec2, point: Vec3) => void
  enablePan: boolean
  showRotateMode: boolean
  hint?: string
  standRotation?: [number, number, number, number]
}

export function CalibrationToolInspector({ project, measurement, measureActive, measuring, unit, rounded, onUnitChange, onRoundedChange, onToggleMeasurement, onScaleChange, onFabricWidthChange }: { project: StudioDocument; measurement?: number; measureActive: boolean; measuring: boolean; unit: SizeUnit; rounded: boolean; onUnitChange: (unit: SizeUnit) => void; onRoundedChange: (rounded: boolean) => void; onToggleMeasurement: () => void; onScaleChange: (scale: number) => void; onFabricWidthChange: (fabricWidthCm: number) => void }) {
  // Stable identity: SizeEditor's forecast memo misses on every render if this is rebuilt.
  // Hook before the early return; undefined until all slices exist.
  const previewProject = useMemo<ProductionDocument | undefined>(() => {
    if (!project.sourceMesh || !project.pieceSet || !project.materialPlan || !project.productionProfile) return undefined
    const { sourceMesh, pieceSet, materialPlan, productionProfile } = project
    return { name: project.name, sourceMesh, pieceSet, materialPlan, productionProfile }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- slices are structurally immutable; identity change = data change.
  }, [project.name, project.sourceMesh, project.pieceSet, project.materialPlan, project.productionProfile])
  if (!project.sourceMesh || !project.pieceSet || !project.materialPlan || !project.productionProfile || !previewProject) return <section className="tool-empty-state"><strong>Calibration unavailable</strong><p>This project needs schema-3 source, piece, material, and production data before it can be calibrated.</p></section>
  return <SizeEditor model={project.sourceMesh.model} pattern={project.pieceSet.pieces} colors={project.materialPlan.fabrics} modelToPhysicalScale={project.sourceMesh.modelToPhysicalScale} coordinateFrame={project.sourceMesh.coordinateFrame} seamAllowanceMm={project.productionProfile.allowanceMm} fabricWidthCm={project.productionProfile.fabricWidthCm ?? DEFAULT_FABRIC_WIDTH_CM} previewProject={previewProject} measurement={measurement} measureActive={measureActive} measuring={measuring} unit={unit} rounded={rounded} onUnitChange={onUnitChange} onRoundedChange={onRoundedChange} onToggleMeasurement={onToggleMeasurement} onScaleChange={onScaleChange} onFabricWidthChange={onFabricWidthChange} />
}

export function CalibrationToolViewport({ project, controller, Preview, onReady }: { project: StudioDocument; controller: ReturnType<typeof useCalibrationToolController>; Preview: ComponentType<CalibrationPreviewProps>; onReady: () => void }) {
  if (!project.sourceMesh || !project.pieceSet || !project.materialPlan) return null
  const { sourceMesh } = project
  return <Preview model={sourceMesh.model} pattern={project.pieceSet.pieces} fabrics={project.materialPlan.fabrics} onReady={onReady} enablePan showRotateMode compareScale={sourceMesh.modelToPhysicalScale} humanHeightCm={controller.humanHeightCm} onHumanHeightChange={controller.setHumanHeightCm} boundsScale={sourceMesh.modelToPhysicalScale} coordinateFrame={sourceMesh.coordinateFrame} sizeUnit={controller.unit} roundedSize={controller.rounded} measurementPoints={controller.measurementPoints} onSurfaceClick={controller.measureActive ? controller.chooseMeasurePoint : undefined} onSurfaceMove={controller.measureActive ? controller.previewMeasurement : undefined} hint={controller.hint} />
}