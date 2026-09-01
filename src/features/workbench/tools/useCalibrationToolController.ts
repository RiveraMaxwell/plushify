import { useState } from 'react'
import { scaledModelDistance } from '../../size/sizeMath'
import type { StudioDocument, Vec2, Vec3 } from '../../../types/project'
import type { DocumentCommand } from '../../../hooks/useDocumentSession'
import type { SizeUnit } from '../../size/sizeUnits'

type MeasurementPoint = { pieceId: number; uv: Vec2; point: Vec3 }
type MeasurementEnd = { uv: Vec2; point: Vec3 }

export function useCalibrationToolController(sourceMesh: StudioDocument['sourceMesh'] | undefined, dispatchSoon: (command: DocumentCommand) => void) {
  const [measureActive, setMeasureActive] = useState(false)
  const [unit, setUnit] = useState<SizeUnit>('cm')
  const [rounded, setRounded] = useState(false)
  const [humanHeightCm, setHumanHeightCm] = useState(180)
  const [measureStart, setMeasureStart] = useState<MeasurementPoint>()
  const [measureEnd, setMeasureEnd] = useState<MeasurementEnd>()
  const [measureHover, setMeasureHover] = useState<MeasurementEnd>()
  const clearMeasurement = () => { setMeasureStart(undefined); setMeasureEnd(undefined); setMeasureHover(undefined) }
  const toggleMeasurement = () => setMeasureActive((active) => { if (active) clearMeasurement(); return !active })
  const chooseMeasurePoint = (pieceId: number, uv: Vec2, point: Vec3) => {
    if (!measureStart || measureEnd) { setMeasureStart({ pieceId, uv, point }); setMeasureEnd(undefined); setMeasureHover(undefined); return }
    setMeasureEnd({ uv, point }); setMeasureHover(undefined)
  }
  const previewMeasurement = (_pieceId: number, uv: Vec2, point: Vec3) => { if (measureStart && !measureEnd) setMeasureHover({ uv, point }) }
  const measurementTarget = measureEnd ?? measureHover
  const measurement = measureStart && measurementTarget && sourceMesh
    ? scaledModelDistance({ modelToPhysicalScale: sourceMesh.modelToPhysicalScale }, measureStart.point, measurementTarget.point)
    : undefined
  return { measureActive, unit, rounded, humanHeightCm, measurement, measuring: Boolean(measureStart && !measureEnd), setUnit, setRounded, setHumanHeightCm, clearMeasurement, toggleMeasurement, chooseMeasurePoint, previewMeasurement, setScale: (modelToPhysicalScale: number) => dispatchSoon({ type: 'set-scale', modelToPhysicalScale }), measurementPoints: measureActive && measureStart ? [measureStart.point, ...(measurementTarget ? [measurementTarget.point] : [])] : undefined, hint: measureActive ? measureStart && !measureEnd ? 'Choose another model point' : 'Click the model to begin calibration measurement' : undefined }
}