import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CalibrationToolInspector, CalibrationToolViewport, type CalibrationPreviewProps } from './CalibrationTool'
import { createProject, type ProjectModel, type StudioDocument } from '../../../types/project'

// The forecast bakes asynchronously behind the real nester (and jsdom has no Worker). Stub it so the
// row renders a known estimate instead of failing the solve.
vi.mock('../../size/forecastBake', () => ({
  getBakedEstimates: async () => [{ colorId: 'fabric-1', name: 'Fabric', value: '#c55', areaCm2: 100, lengthCm: 100, yards: 1 }],
}))

const model: ProjectModel = {
  vertices: [[0, 0, 0], [2, 0, 0], [0, 3, 0]],
  uvs: [[0, 0], [1, 0], [0, 1]],
  faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 0 }],
  originalSize: [2, 3, 1],
}

function renderInspector(project: StudioDocument, onScaleChange = vi.fn(), onFabricWidthChange = vi.fn()) {
  render(<CalibrationToolInspector project={project} measurement={undefined} measureActive={false} measuring={false} unit="cm" rounded={false} onUnitChange={vi.fn()} onRoundedChange={vi.fn()} onToggleMeasurement={vi.fn()} onScaleChange={onScaleChange} onFabricWidthChange={onFabricWidthChange} />)
  return { onScaleChange, onFabricWidthChange }
}

afterEach(cleanup)

describe('CalibrationToolInspector', () => {
  it('supplies canonical schema-3 subdocuments to the sizing editor', () => {
    const { onScaleChange } = renderInspector(createProject('Fox', model, [{ id: 0, displayId: 1, name: 'Piece 1', faceIds: [0], colorId: 'fabric-1', rotation: 0 }]))

    expect(screen.getByText('Scale calibration')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('width in centimeters'), { target: { value: '20' } })
    expect(onScaleChange).toHaveBeenCalledWith(10)
  })

  it('forwards editable bolt width to the forecast', () => {
    const { onFabricWidthChange } = renderInspector(createProject('Fox', model, [{ id: 0, displayId: 1, name: 'Piece 1', faceIds: [0], colorId: 'fabric-1', rotation: 0 }]))

    fireEvent.change(screen.getByLabelText('Fabric width in centimeters'), { target: { value: '110' } })
    expect(onFabricWidthChange).toHaveBeenCalledWith(110)
  })

  it('shows the yard buy count in the forecast row', async () => {
    renderInspector(createProject('Fox', model, [{ id: 0, displayId: 1, name: 'Piece 1', faceIds: [0], colorId: 'fabric-1', rotation: 0 }]))
    await act(async () => {})

    expect(screen.getByText('1 yard')).toBeInTheDocument()
  })

})

describe('CalibrationToolViewport', () => {
  it('owns canonical calibration preview composition outside the root editor', () => {
    const project = createProject('Fox', model, [{ id: 0, displayId: 1, name: 'Piece 1', faceIds: [0], colorId: 'fabric-1', rotation: 0 }])
    const Preview = vi.fn((_props: CalibrationPreviewProps) => <div>Calibration preview</div>)
    const controller = {
      humanHeightCm: 175, unit: 'cm' as const, rounded: false, measureActive: true,
      setHumanHeightCm: vi.fn(), chooseMeasurePoint: vi.fn(), previewMeasurement: vi.fn(),
      measurementPoints: [[0, 0, 0]] as [number, number, number][], hint: 'Click the model to begin calibration measurement',
    } as never

    render(<CalibrationToolViewport project={project} controller={controller} Preview={Preview} onReady={vi.fn()} />)

    expect(screen.getByText('Calibration preview')).toBeInTheDocument()
    expect(Preview).toHaveBeenCalledWith(expect.objectContaining({
      model: project.sourceMesh!.model,
      pattern: project.pieceSet!.pieces,
      fabrics: project.materialPlan!.fabrics,
      compareScale: project.sourceMesh!.modelToPhysicalScale,
      coordinateFrame: project.sourceMesh!.coordinateFrame,
      measurementPoints: [[0, 0, 0]],
    }), undefined)
  })
})