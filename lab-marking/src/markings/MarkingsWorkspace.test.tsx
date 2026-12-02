import { fireEvent, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createProject } from '../types/project'
import { MarkingsWorkspace } from './MarkingsWorkspace'

const project = createProject('Test model', {
  vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
  uvs: [[0, 0], [1, 0], [0, 1]],
  faces: [{ uvs: [0, 1, 2], vertices: [0, 1, 2], pieceId: 0, seamMask: 5 }],
  originalSize: [1, 1, 1],
}, [{ id: 0, displayId: 1, name: 'Body', faceIds: [0], colorId: 'fabric-1', rotation: 0 }])

describe('MarkingsWorkspace', () => {
  it('renders dedicated seams over the UV face without adding edge paths', () => {
    const props = { model: project.sourceMesh!.model, pieces: project.pieceSet!.pieces, assets: project.decorationLayer!.assets, elements: project.decorationLayer!.elements, strokes: [], placing: false, onPlace: vi.fn(), onSelect: vi.fn(), onChange: vi.fn(), onRemove: vi.fn(), onStroke: vi.fn(), onSelectStroke: vi.fn(), onRemoveStroke: vi.fn(), onClearStrokes: vi.fn() }
    const { container } = render(<MarkingsWorkspace {...props} />)

    expect(container.querySelectorAll('.pattern-face')).toHaveLength(1)
    expect(container.querySelectorAll('.marking-seam')).toHaveLength(1)
    expect(container.querySelector('.marking-seam')?.getAttribute('d')?.match(/M/g)).toHaveLength(2)
  })

  it('draws a stroke from a pointer drag on a piece', () => {
    const onStroke = vi.fn()
    const props = { model: project.sourceMesh!.model, pieces: project.pieceSet!.pieces, assets: project.decorationLayer!.assets, elements: project.decorationLayer!.elements, strokes: [], placing: false, drawMode: true, penSize: 30, penColor: '#ff0000', onPlace: vi.fn(), onSelect: vi.fn(), onChange: vi.fn(), onRemove: vi.fn(), onStroke, onSelectStroke: vi.fn(), onRemoveStroke: vi.fn(), onClearStrokes: vi.fn() }
    const { container } = render(<MarkingsWorkspace {...props} />)
    const face = container.querySelector('.pattern-face')!
    const svg = container.querySelector('svg')!
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0, toJSON: () => ({}) } as DOMRect)
    fireEvent.pointerDown(face, { clientX: 10, clientY: 10, pointerId: 1 })
    fireEvent.pointerMove(svg, { clientX: 30, clientY: 10 })
    fireEvent.pointerMove(svg, { clientX: 50, clientY: 30 })
    fireEvent.pointerUp(svg, { clientX: 50, clientY: 30 })

    expect(onStroke).toHaveBeenCalledTimes(1)
    expect(onStroke.mock.calls[0][0]).toMatchObject({ pieceId: 0, color: '#ff0000', size: 30 })
    expect(onStroke.mock.calls[0][0].points.length).toBeGreaterThanOrEqual(2)
    expect(container.querySelectorAll('.map-ink')).toHaveLength(0)
  })
})