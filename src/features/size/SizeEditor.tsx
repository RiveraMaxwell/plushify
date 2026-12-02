import { useEffect, useMemo, useRef, useState } from 'react'
import type { CoordinateFrame, FabricColor, PatternPiece, ProjectModel } from '../../types/project'
import type { ProductionDocument } from '../print/printLayout'
import { dimensionsFromFrameScale, pieceAreaDrift, scaleForDimension, type DimensionAxis } from './sizeMath'
import { getBakedEstimates, type ForecastInputs } from './forecastBake'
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
  // Read-only accuracy check: the fabric forecast sizes every piece with one mesh-wide scale, so a
  // piece whose flattening distorted its area gets a forecast drifted from reality. This surfaces
  // that inaccuracy rather than silently trusting the number. Changes no output.
  const areaDrift = useMemo(() => pieceAreaDrift(model, pattern), [model, pattern])
  const forecastInputs = useMemo(() => ({ model, pattern, colors, modelToPhysicalScale, seamAllowanceMm, fabricWidthCm, previewProject }),
    [model, pattern, colors, modelToPhysicalScale, seamAllowanceMm, fabricWidthCm, previewProject])
  const [estimates, setEstimates] = useState<Awaited<ReturnType<typeof getBakedEstimates>>>([])
  const [computing, setComputing] = useState(true)
  const [secondsLeft, setSecondsLeft] = useState(20)
  const calculatedInputs = useRef<ForecastInputs | undefined>(undefined)
  const initialInputs = useRef(forecastInputs)
  const initialCalculationStarted = useRef(false)
  const stale = !calculatedInputs.current || Object.keys(forecastInputs).some((key) =>
    calculatedInputs.current?.[key as keyof ForecastInputs] !== forecastInputs[key as keyof ForecastInputs])
  const recalculate = () => {
    const inputs = forecastInputs
    setComputing(true)
    setSecondsLeft(20)
    void getBakedEstimates(inputs)
      .then((result) => { setEstimates(result); calculatedInputs.current = inputs })
      .catch((error: unknown) => { console.error('Fabric forecast failed.', error) })
      .finally(() => setComputing(false))
  }
  useEffect(() => {
    if (initialCalculationStarted.current) return
    initialCalculationStarted.current = true
    const inputs = initialInputs.current
    void getBakedEstimates(inputs)
      .then((result) => { setEstimates(result); calculatedInputs.current = inputs })
      .catch((error: unknown) => { console.error('Fabric forecast failed.', error) })
      .finally(() => setComputing(false))
  }, [])
  useEffect(() => {
    if (!computing) return
    const timer = window.setInterval(() => setSecondsLeft((seconds) => Math.max(0, seconds - 1)), 1000)
    return () => window.clearInterval(timer)
  }, [computing])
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
    <div className="fabric-estimates"><div className="estimate-head"><span>Fabric forecast</span><label><small>bolt width</small><input aria-label={`Fabric width in ${unit === 'cm' ? 'centimeters' : 'inches'}`} type="number" min="1" max={unit === 'cm' ? '1000' : '393.7'} step="1" value={displaySize(fromCentimeters(fabricWidthCm, unit), rounded)} onChange={(event) => { const centimeters = toCentimeters(Number(event.target.value), unit); if (Number.isFinite(centimeters) && centimeters > 0) onFabricWidthChange(Math.min(centimeters, 1000)) }} /> <small>{unitLabel(unit)}</small></label></div>{areaDrift.unreliableCount > 0 && <p role="status" className="estimate-warn">Fabric forecast may be inaccurate: {areaDrift.unreliableCount} piece{areaDrift.unreliableCount === 1 ? '' : 's'} flattened with significant distortion (worst: {areaDrift.worstName}). Consider adjusting seams.</p>}{computing && <p role="status">{secondsLeft ? `Recalculating… left: ${secondsLeft}s` : 'Recalculating… taking longer than 20s'}</p>}{stale && !computing && <><p role="status">{estimates.length ? 'Forecast inputs changed. Recalculate the fabric forecast.' : 'Fabric forecast unavailable. Recalculate to try again.'}</p><button type="button" className="forecast-recalculate" onClick={recalculate}>Recalculate fabric forecast</button></>}{estimates.map((estimate) => <article key={estimate.colorId}><i style={{ background: estimate.value }} /><div><strong>{estimate.name}</strong></div><b>{estimate.yards} {estimate.yards === 1 ? 'yard' : 'yards'}</b><button type="button" aria-label={`Inspect ${estimate.name}`} title={`Cutting preview for ${estimate.name}`} onClick={() => setPreviewId(estimate.colorId)}>⌕</button></article>)}</div>
    {preview && <CuttingPreview estimate={preview} fabricWidthCm={fabricWidthCm} unit={unit} rounded={rounded} project={previewProject} onClose={() => setPreviewId(undefined)} />}
  </div>
}
