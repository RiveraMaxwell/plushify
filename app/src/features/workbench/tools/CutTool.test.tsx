import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CutToolViewport } from './CutTool'
import type { FabricColor, PatternPiece, ProjectModel } from '../../../types/project'

const model: ProjectModel = { vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], uvs: [[0, 0], [1, 0], [0, 1]], faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 4, seamMask: 0 }], originalSize: [1, 1, 1] }
const pieces: PatternPiece[] = [{ id: 4, displayId: 1, name: 'Ear', faceIds: [0], colorId: 'pink', rotation: 0 }]
const fabrics: FabricColor[] = [{ id: 'pink', name: 'Pink', value: '#f9a' }]

afterEach(cleanup)

describe('CutToolViewport', () => {
  it('owns cut-path preview composition and its contextual hint', () => {
    const Preview = vi.fn(() => <div>Cut preview</div>)
    render(<CutToolViewport Preview={Preview} model={model} pieces={pieces} fabrics={fabrics} seamEdges={['0:1']} pathPreviewRemove={false} unfoldTrigger={0} onChoosePathVertex={vi.fn()} onHoverPathVertex={vi.fn()} onReady={vi.fn()} />)
    expect(screen.getByText('Cut preview')).toBeInTheDocument()
    expect(Preview).toHaveBeenCalledWith(expect.objectContaining({ model, pattern: pieces, fabrics, seamEdges: ['0:1'], neutralColor: '#c9c9c9', unfoldTrigger: 0, hint: 'Click a vertex to start a cut path' }), undefined)
  })

  it('switches picking callbacks and hint text when knife mode is enabled', () => {
    const Preview = vi.fn(() => <div>Cut preview</div>)
    render(<CutToolViewport Preview={Preview} model={model} pieces={pieces} fabrics={fabrics} seamEdges={['0:1']} pathPreviewRemove={false} unfoldTrigger={0} knifeEnabled onKnifeClick={vi.fn()} onKnifeHover={vi.fn()} onChoosePathVertex={vi.fn()} onHoverPathVertex={vi.fn()} onReady={vi.fn()} />)
    expect(Preview).toHaveBeenCalledWith(expect.objectContaining({ hint: 'Knife: click the first point on the surface', onKnifeClick: expect.any(Function), onKnifeHover: expect.any(Function) }), undefined)
  })
})
