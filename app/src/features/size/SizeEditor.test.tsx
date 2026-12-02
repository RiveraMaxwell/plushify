import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FabricEstimate } from './sizeMath'
import type { ForecastInputs } from './forecastBake'
import type { ProductionDocument } from '../print/printLayout'
import type { CoordinateFrame, FabricColor, PatternPiece, ProjectModel } from '../../types/project'
import { SizeEditor } from './SizeEditor'

const estimate: FabricEstimate = { colorId: 'main', name: 'Main', value: '#c55', areaCm2: 100, lengthCm: 100, yards: 1 }
const runEstimate = vi.fn<(inputs: ForecastInputs) => Promise<FabricEstimate[]>>()
vi.mock('./forecastBake', () => ({ getBakedEstimates: (inputs: ForecastInputs) => runEstimate(inputs) }))

const model: ProjectModel = { vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], uvs: [[0, 0], [1, 0], [0, 1]], faces: [], originalSize: [1, 1, 1] }
const pattern: PatternPiece[] = [{ id: 0, displayId: 1, name: 'Body', faceIds: [], colorId: 'main', rotation: 0 }]
const colors: FabricColor[] = [{ id: 'main', name: 'Main', value: '#c55' }]
const frame: CoordinateFrame = { right: [1, 0, 0], up: [0, 1, 0], front: [0, 0, 1] }
const project: ProductionDocument = {
  name: 'test',
  sourceMesh: { model, coordinateFrame: frame, modelToPhysicalScale: 10 },
  pieceSet: { pieces: pattern },
  materialPlan: { fabrics: colors },
  productionProfile: { allowanceMm: 6, paper: 'A4' },
}

const props = { model, pattern, colors, modelToPhysicalScale: 10, coordinateFrame: frame, seamAllowanceMm: 6, fabricWidthCm: 150, previewProject: project, onScaleChange: vi.fn(), onFabricWidthChange: vi.fn(), measureActive: false, measuring: false, unit: 'cm' as const, rounded: false, onUnitChange: vi.fn(), onRoundedChange: vi.fn(), onToggleMeasurement: vi.fn() }

afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers() })

describe('SizeEditor forecast recalculation', () => {
  it('shows changed forecast inputs as stale without automatically recalculating', async () => {
    runEstimate.mockResolvedValue([estimate])
    const view = render(<SizeEditor {...props} />)
    await act(async () => {})
    expect(runEstimate).toHaveBeenCalledTimes(1)

    view.rerender(<SizeEditor {...props} pattern={[...pattern]} />)
    expect(screen.getByText('Forecast inputs changed. Recalculate the fabric forecast.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Recalculate fabric forecast' })).toBeInTheDocument()
    expect(runEstimate).toHaveBeenCalledTimes(1)

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Recalculate fabric forecast' })) })
    expect(runEstimate).toHaveBeenCalledTimes(2)
    expect(screen.queryByText('Pattern changed. Recalculate the fabric forecast.')).toBeNull()
  })

  it('shows remaining seconds while recalculating', async () => {
    vi.useFakeTimers()
    let resolve!: (value: FabricEstimate[]) => void
    runEstimate.mockReturnValueOnce(Promise.resolve([estimate])).mockReturnValueOnce(new Promise((done) => { resolve = done }))
    const view = render(<SizeEditor {...props} />)
    await act(async () => {})
    view.rerender(<SizeEditor {...props} pattern={[...pattern]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Recalculate fabric forecast' }))
    expect(screen.getByRole('status')).toHaveTextContent('Recalculating… left: 20s')
    await act(async () => { vi.advanceTimersByTime(3000) })
    expect(screen.getByRole('status')).toHaveTextContent('Recalculating… left: 17s')
    await act(async () => { resolve([estimate]) })
    expect(screen.queryByRole('status')).toBeNull()
  })
})