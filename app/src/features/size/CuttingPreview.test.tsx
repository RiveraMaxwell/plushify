import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CuttingPreview } from './CuttingPreview'
import type { ProductionDocument } from '../print/printLayout'

function project(): ProductionDocument {
  const model = {
    vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]] as [number, number, number][],
    uvs: [[0, 0], [10, 0], [0, 10]] as [number, number][],
    faces: [{ vertices: [0, 1, 2] as [number, number, number], uvs: [0, 1, 2] as [number, number, number], pieceId: 0, seamMask: 7 }],
    originalSize: [1, 1, 1] as [number, number, number],
  }
  return {
    name: 'Preview test',
    sourceMesh: { model, coordinateFrame: { right: [1, 0, 0], up: [0, 1, 0], front: [0, 0, 1] }, modelToPhysicalScale: 1 },
    pieceSet: { pieces: [{ id: 0, displayId: 1, name: 'Body', faceIds: [0], colorId: 'main', rotation: 0, direction: [[0, 0], [1, 0]] as [[number, number], [number, number]] }] },
    materialPlan: { fabrics: [{ id: 'main', name: 'Main', value: '#c55' }] },
    productionProfile: { allowanceMm: 6, paper: 'A4' },
  }
}

afterEach(cleanup)

describe('CuttingPreview', () => {
  it('renders yard sheet with dimension arrows, yard count, and grain', async () => {
    render(<CuttingPreview estimate={{ colorId: 'main', name: 'Main', value: '#c55', areaCm2: 100, lengthCm: 77, yards: 1 }} fabricWidthCm={150} unit="cm" rounded={false} project={project()} onClose={vi.fn()} />)
    expect(screen.getByRole('dialog', { name: 'Cutting layout for Main' })).toBeInTheDocument()
    expect(await screen.findByRole('img', { name: 'Cutting layout for Main, 1 yard' })).toBeInTheDocument()
    expect(screen.getByText('91.4 cm')).toBeInTheDocument()
    expect(screen.queryByText(/<---/)).toBeNull()
    expect(screen.getByText('NAP')).toBeInTheDocument()
    expect(screen.getByTestId('yard-arrows')).toBeInTheDocument()
    expect(screen.queryByTestId('cutting-ruler')).not.toBeInTheDocument()
  })

  it('labels the yard arrow in inches in inch mode', async () => {
    render(<CuttingPreview estimate={{ colorId: 'main', name: 'Main', value: '#c55', areaCm2: 100, lengthCm: 77, yards: 2 }} fabricWidthCm={150} unit="in" rounded={false} project={project()} onClose={vi.fn()} />)
    expect(await screen.findByText('2 × 36 inch (2 yards)')).toBeInTheDocument()
    expect(screen.getByText('59.1 in')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Cutting layout for Main, 2 yards' })).toBeInTheDocument()
  })

  it('closes on Escape and shows empty fabrics', async () => {
    const onClose = vi.fn()
    render(<CuttingPreview estimate={{ colorId: 'missing', name: 'Missing', value: '#555', areaCm2: 10, lengthCm: 8, yards: 1 }} fabricWidthCm={150} unit="cm" rounded={false} project={project()} onClose={onClose} />)
    expect(await screen.findByText('No printable pieces use this fabric.')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalled()
  })

  it('auto-expands yards until every piece fits', async () => {
    const many = project()
    // Narrow bolt + many copies: 1 yard tall (91cm) can't stack them, 2+ yards can.
    many.pieceSet.pieces[0].copyCount = 100
    render(<CuttingPreview estimate={{ colorId: 'main', name: 'Main', value: '#c55', areaCm2: 400, lengthCm: 77, yards: 1 }} fabricWidthCm={10} unit="cm" rounded={false} project={many} onClose={vi.fn()} />)
    expect(await screen.findByRole('img', { name: 'Cutting layout for Main, 2 yards' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText(/Show \d+ yards/)).not.toBeInTheDocument()
  })

  it('flags pieces that truly overflow even with more yards', async () => {
    const big = project()
    // Narrow bolt: piece never fits width-wise, so extra yards can't help.
    big.pieceSet.pieces[0].copyCount = 30
    render(<CuttingPreview estimate={{ colorId: 'main', name: 'Main', value: '#c55', areaCm2: 400, lengthCm: 77, yards: 1 }} fabricWidthCm={1} unit="cm" rounded={false} project={big} onClose={vi.fn()} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('piece(s) wider than the')
    expect(screen.queryByText(/Show \d+ yards/)).not.toBeInTheDocument()
  })

  it('flags pieces wider than the bolt without a yard bump', async () => {
    render(<CuttingPreview estimate={{ colorId: 'main', name: 'Main', value: '#c55', areaCm2: 100, lengthCm: 77, yards: 1 }} fabricWidthCm={1} unit="cm" rounded={false} project={project()} onClose={vi.fn()} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('wider than the')
    expect(screen.queryByText(/Show \d+ yards/)).not.toBeInTheDocument()
  })

  it('renders no summary grid; yard svg shows every copy instance', async () => {
    const multi = project()
    multi.pieceSet.pieces.push(
      { id: 1, displayId: 1, name: 'Body copy', faceIds: [], colorId: 'main', templateId: 0, rotation: 0 },
      { id: 2, displayId: 1, name: 'Body flip', faceIds: [0], colorId: 'main', templateId: 0, mirrored: true, rotation: 0 },
      { id: 3, displayId: 1, name: 'Body flip 2', faceIds: [0], colorId: 'main', templateId: 0, mirrored: true, rotation: 0 },
    )
    render(<CuttingPreview estimate={{ colorId: 'main', name: 'Main', value: '#c55', areaCm2: 400, lengthCm: 77, yards: 4 }} fabricWidthCm={150} unit="cm" rounded={false} project={multi} onClose={vi.fn()} />)
    expect(document.querySelector('.export-summary')).toBeNull()
    expect(await screen.findByRole('img', { name: 'Cutting layout for Main, 4 yards' })).toBeInTheDocument()
  })

  it('paints pieces gray with upright print-matching IDs', async () => {
    const multi = project()
    multi.pieceSet.pieces.push(
      { id: 1, displayId: 1, name: 'Body flip', faceIds: [0], colorId: 'main', templateId: 0, mirrored: true, rotation: 0 },
    )
    render(<CuttingPreview estimate={{ colorId: 'main', name: 'Main', value: '#c55', areaCm2: 400, lengthCm: 77, yards: 4 }} fabricWidthCm={150} unit="cm" rounded={false} project={multi} onClose={vi.fn()} />)
    await waitFor(() => expect(document.querySelector('path[fill="#D6D6D6"]')).not.toBeNull())
    expect(screen.getAllByText('ID#1').length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText('(flipped)')).toBeInTheDocument()
    for (const label of screen.getAllByText('ID#1')) {
      const transform = label.parentElement?.getAttribute('transform') ?? ''
      expect(transform).toMatch(/^translate\(.*\) scale\(.*\) translate\(.*\)$/)
      expect(transform).not.toContain('scale(-')
    }
  })
})
