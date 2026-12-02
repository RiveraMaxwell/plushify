import { useMemo, useState } from 'react'
import type { CoordinateFrame, FabricColor, PatternPiece, ProjectModel } from '../../types/project'
import type { ProductionDocument } from '../print/printLayout'
import { dimensionsFromFrameScale, scaleForDimension, type DimensionAxis } from './sizeMath'
import { getBakedEstimates } from './forecastBake'
import { displaySize, fromCentimeters, toCentimeters, unitLabel, type SizeUnit } from './sizeUnits'
import { CuttingPreview } from './CuttingPreview'

interface SizeEditorProps {
  model: ProjectModel
  pattern: PatternPiece[]
  colors: FabricColor[]
  modelToPhysicalScale: number
  coordinateFrame: CoordinateFrame
  seamAllowanceMm: number
  fabricWidthCm: number
  previewProject: ProductionDocument
  onScaleChange: (modelToPhysicalScale: number) => void
  onFabricWidthChange: (fabricWidthCm: number) => void
  measurement?: number
  measureActive: boolean
  measuring: boolean
  unit: SizeUnit
  rounded: boolean
  onUnitChange: (unit: SizeUnit) => void
  onRoundedChange: (rounded: boolean) => void
  onToggleMeasurement: () => void
}

export function SizeEditor({ model, pattern, colors, modelToPhysicalScale, coordinateFrame, seamAllowanceMm, fabricWidthCm, previewProject, onScaleChange, onFabricWidthChange, measurement, measureActive, measuring, unit, rounded, onUnitChange, onRoundedChange, onToggleMeasurement }: SizeEditorProps) {
  const dimensions = useMemo(() => dimensionsFromFrameScale(model, { modelToPhysicalScale }, coordinateFrame),
    [model, modelToPhysicalScale, coordinateFrame])
  // Baked forecast: row yards share the cutting-layout packer (area math alone
  // undercounts, e.g. 3 vs 5). Session cache; any input identity change rebakes.
  const estimates = useMemo(() => getBakedEstimates({ model, pattern, colors, modelToPhysicalScale, seamAllowanceMm, fabricWidthCm, previewProject }),
    [model, pattern, colors, modelToPhysicalScale, seamAllowanceMm, fabricWidthCm, previewProject])
  const [previewId, setPreviewId] = useState<string>()
  const preview = estimates.find((estimate) => estimate.colorId === previewId)
  const updateDimension = (axis: DimensionAxis, raw: string) => {
    const value = Number(raw)
    const centimeters = toCentimeters(value, unit)
    if (Number.isFinite(centimeters) && centimeters > 0) onScaleChange(scaleForDimension(model, axis, Math.min(centimeters, 1000), coordinateFrame).modelToPhysicalScale)
  }
  const stepDimension = (axis: DimensionAxis, direction: -1 | 1) => {
    const value = fromCentimeters(dimensions[axis], unit) + direction
    updateDimension(axis, String(Math.max(1, displaySize(value, false))))
  }
  const displayedMeasurement = measurement === undefined ? undefined : fromCentimeters(measurement, unit)

  return <div className="size-editor">
    <div className="dimension-heading"><strong>Scale calibration</strong><div className="unit-switch" aria-label="Dimension unit">{(['cm', 'in'] as SizeUnit[]).map((option) => <button key={option} className={unit === option ? 'active' : ''} type="button" aria-pressed={unit === option} onClick={() => onUnitChange(option)}>{option === 'in' ? 'inch' : option}</button>)}</div></div>
    <label className="rounded-number"><input type="checkbox" checked={rounded} onChange={(event) => onRoundedChange(event.target.checked)} /><b>Rounded number</b></label>
    <div className="dimension-inputs">
      {(['length', 'width', 'height'] as DimensionAxis[]).map((axis, index) => <div className="dimension-field" key={axis}>{index > 0 && <span className="dimension-multiply" aria-hidden="true">x</span>}<label><div className="dimension-spinbutton"><div className="dimension-spin-value"><input aria-label={`${axis} in ${unit === 'cm' ? 'centimeters' : 'inches'}`} type="number" min="0.1" max={unit === 'cm' ? '1000' : '393.7'} step="1" value={displaySize(fromCentimeters(dimensions[axis], unit), rounded)} onChange={(event) => updateDimension(axis, event.target.value)} /><b>{unitLabel(unit)}</b></div><div className="dimension-spin-actions"><button type="button" aria-label={`Decrease ${axis}`} onClick={() => stepDimension(axis, -1)}>−</button><button type="button" aria-label={`Increase ${axis}`} onClick={() => stepDimension(axis, 1)}>+</button></div></div><span>{axis}</span></label></div>)}
    </div>
    <button type="button" className={measureActive ? 'measure-toggle active' : 'measure-toggle'} aria-pressed={measureActive} onClick={onToggleMeasurement}>{!measureActive ? 'surface measuring' : displayedMeasurement === undefined ? measuring ? 'surface measuring · choose end point' : 'surface measuring · choose two points' : `surface measuring · ${displaySize(displayedMeasurement, rounded)} ${unitLabel(unit)}`}</button>
    <div className="fabric-estimates"><div className="estimate-head"><span>Fabric forecast</span><label><small>bolt width</small><input aria-label={`Fabric width in ${unit === 'cm' ? 'centimeters' : 'inches'}`} type="number" min="1" max={unit === 'cm' ? '1000' : '393.7'} step="1" value={displaySize(fromCentimeters(fabricWidthCm, unit), rounded)} onChange={(event) => { const centimeters = toCentimeters(Number(event.target.value), unit); if (Number.isFinite(centimeters) && centimeters > 0) onFabricWidthChange(Math.min(centimeters, 1000)) }} /> <small>{unitLabel(unit)}</small></label></div>{estimates.map((estimate) => <article key={estimate.colorId}><i style={{ background: estimate.value }} /><div><strong>{estimate.name}</strong></div><b>{estimate.yards} {estimate.yards === 1 ? 'yard' : 'yards'}</b><button type="button" aria-label={`Inspect ${estimate.name}`} title={`Cutting preview for ${estimate.name}`} onClick={() => setPreviewId(estimate.colorId)}>⌕</button></article>)}</div>
    {preview && <CuttingPreview estimate={preview} fabricWidthCm={fabricWidthCm} unit={unit} rounded={rounded} project={previewProject} onClose={() => setPreviewId(undefined)} />}
  </div>
}
