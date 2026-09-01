import type { CoordinateFrame, FabricColor, PatternPiece, ProjectModel } from '../../types/project'
import { dimensionsFromFrameScale, fabricEstimatesFromScale, scaleForDimension, type DimensionAxis } from './sizeMath'
import { areaUnitLabel, displaySize, fromCentimeters, fromSquareCentimeters, toCentimeters, unitLabel, type SizeUnit } from './sizeUnits'

interface SizeEditorProps {
  model: ProjectModel
  pattern: PatternPiece[]
  colors: FabricColor[]
  modelToPhysicalScale: number
  coordinateFrame: CoordinateFrame
  seamAllowanceMm: number
  onScaleChange: (modelToPhysicalScale: number) => void
  measurement?: number
  measureActive: boolean
  measuring: boolean
  unit: SizeUnit
  rounded: boolean
  onUnitChange: (unit: SizeUnit) => void
  onRoundedChange: (rounded: boolean) => void
  onToggleMeasurement: () => void
  onClearMeasurement: () => void
}

export function SizeEditor({ model, pattern, colors, modelToPhysicalScale, coordinateFrame, seamAllowanceMm, onScaleChange, measurement, measureActive, measuring, unit, rounded, onUnitChange, onRoundedChange, onToggleMeasurement, onClearMeasurement }: SizeEditorProps) {
  const calibration = { modelToPhysicalScale }
  const dimensions = dimensionsFromFrameScale(model, calibration, coordinateFrame)
  const estimates = fabricEstimatesFromScale(model, pattern, colors, calibration, seamAllowanceMm)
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
    <p className="support">Set any measured bounding dimension or measure two model points. One axis-neutral scale factor drives every physical output.</p>
    <label className="rounded-number"><input type="checkbox" checked={rounded} onChange={(event) => onRoundedChange(event.target.checked)} /><span><b>Rounded number</b><small>Display measurements as whole numbers</small></span></label>
    <div className="dimension-inputs">
      {(['length', 'width', 'height'] as DimensionAxis[]).map((axis, index) => <div className="dimension-field" key={axis}>{index > 0 && <span className="dimension-multiply" aria-hidden="true">x</span>}<label><div className="dimension-spinbutton"><div className="dimension-spin-value"><input aria-label={`${axis} in ${unit === 'cm' ? 'centimeters' : 'inches'}`} type="number" min="0.1" max={unit === 'cm' ? '1000' : '393.7'} step="1" value={displaySize(fromCentimeters(dimensions[axis], unit), rounded)} onChange={(event) => updateDimension(axis, event.target.value)} /><b>{unitLabel(unit)}</b></div><div className="dimension-spin-actions"><button type="button" aria-label={`Decrease ${axis}`} onClick={() => stepDimension(axis, -1)}>−</button><button type="button" aria-label={`Increase ${axis}`} onClick={() => stepDimension(axis, 1)}>+</button></div></div><span>{axis}</span></label></div>)}
    </div>
    <div className={measureActive ? 'measurement-card active' : 'measurement-card'} role="switch" aria-checked={measureActive} tabIndex={0} onClick={onToggleMeasurement} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onToggleMeasurement() } }}><div><span>Surface measure</span><strong>{!measureActive ? 'Inactive' : displayedMeasurement === undefined ? measuring ? 'Choose end point' : 'Choose two points' : `${displaySize(displayedMeasurement, rounded)} ${unitLabel(unit)}`}</strong></div><div className="measurement-actions"><button type="button" disabled={measurement === undefined && !measuring} onClick={(event) => { event.stopPropagation(); onClearMeasurement() }} onKeyDown={(event) => event.stopPropagation()}>Clear</button></div><p>{measureActive ? 'Click any two points on the model. Move between clicks for a live reading.' : 'Click this card to activate surface measuring.'}</p></div>
    <div className="fabric-estimates"><div className="estimate-head"><span>Fabric forecast</span><small>{displaySize(fromCentimeters(140, unit), rounded)} {unitLabel(unit)} bolt width</small></div>{estimates.map((estimate) => <article key={estimate.colorId}><i style={{ background: estimate.value }} /><div><strong>{estimate.name}</strong><small>{displaySize(fromSquareCentimeters(estimate.areaCm2, unit), rounded).toLocaleString()} {areaUnitLabel(unit)} pattern area</small></div><b>{displaySize(fromCentimeters(estimate.lengthCm, unit), rounded)} {unitLabel(unit)}</b></article>)}</div>
  </div>
}
