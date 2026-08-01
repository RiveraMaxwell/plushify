import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PiecesToolViewport } from './PiecesTool'
import { piecesPatternLayout } from './piecesPatternLayout'
import type { FabricColor, PatternPiece, ProjectModel } from '../../../types/project'

const model: ProjectModel = { vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], uvs: [[0, 0], [1, 0], [0, 1]], faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 4, seamMask: 0 }], originalSize: [1, 1, 1] }
const pieces: PatternPiece[] = [{ id: 4, displayId: 1, name: 'Ear', faceIds: [0], colorId: 'pink', rotation: 0 }]
const fabrics: FabricColor[] = [{ id: 'pink', name: 'Pink', value: '#f9a' }]

afterEach(cleanup)

describe('PiecesToolViewport', () => {
  it('owns canonical piece-preview composition outside the root editor', () => {
    const Preview = vi.fn(() => <div>Pieces preview</div>)
    render(<PiecesToolViewport Preview={Preview} model={model} pieces={pieces} fabrics={fabrics} selectedPieceId={4} focusRequest={{ id: 1, pieceId: 4 }} onSelect={vi.fn()} onReady={vi.fn()} />)
    expect(screen.getByText('Pieces preview')).toBeInTheDocument()
    expect(Preview).toHaveBeenCalledWith(expect.objectContaining({ model, pattern: pieces, fabrics, selectedPieceId: 4, showPieceInfoControl: true, enablePan: true }), undefined)
  })
})

describe('piecesPatternLayout', () => {
  it('builds previews only when canonical model and pieces are available', () => {
    expect(piecesPatternLayout(undefined, pieces)).toBeUndefined()
    expect(piecesPatternLayout(model, pieces)?.pieces).toHaveLength(1)
  })
})