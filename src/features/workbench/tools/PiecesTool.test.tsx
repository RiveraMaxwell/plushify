import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PiecesToolInspector, PiecesToolViewport } from './PiecesTool'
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

describe('PiecesToolInspector', () => {
  it('reveals the opened menu and enables printing by default', () => {
    const scrollIntoView = vi.fn()
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView })

    render(<PiecesToolInspector pieces={pieces} openPieceId={4} onToggle={vi.fn()} onChangeName={vi.fn()} onChangeIncludeInPrint={vi.fn()} onFinishName={vi.fn()} />)

    expect(screen.getByRole('button', { name: 'Include piece 1 in printing' })).toHaveAttribute('aria-pressed', 'true')
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', behavior: 'smooth' })
  })

  it('edits the piece name as plain text that becomes an input on click', () => {
    const onChangeName = vi.fn()
    render(<PiecesToolInspector pieces={pieces} openPieceId={4} onToggle={vi.fn()} onChangeName={onChangeName} onChangeIncludeInPrint={vi.fn()} onFinishName={vi.fn()} />)

    // Plain text first: no textbox until the label is clicked.
    expect(screen.queryByRole('textbox', { name: 'Piece 1 name' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Piece 1 name' }))

    const input = screen.getByRole('textbox', { name: 'Piece 1 name' })
    fireEvent.change(input, { target: { value: 'Left ear' } })
    fireEvent.blur(input)
    expect(onChangeName).toHaveBeenCalledWith('Left ear')
  })

  it('accepts only digits in the copy-count editor', () => {
    const onChangeCopyCount = vi.fn()
    render(<PiecesToolInspector pieces={pieces} openPieceId={4} onToggle={vi.fn()} onChangeName={vi.fn()} onChangeIncludeInPrint={vi.fn()} onChangeCopyCount={onChangeCopyCount} onFinishName={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: 'Piece 1 copy count' }))
    const input = screen.getByRole('textbox', { name: 'Piece 1 copy count' })
    fireEvent.change(input, { target: { value: '4a2' } })
    expect(input).toHaveValue('42')
    fireEvent.blur(input)
    expect(onChangeCopyCount).toHaveBeenCalledWith(42)
  })
})

describe('piecesPatternLayout', () => {
  it('builds previews only when canonical model and pieces are available', () => {
    expect(piecesPatternLayout(undefined, pieces)).toBeUndefined()
    expect(piecesPatternLayout(model, pieces)?.pieces).toHaveLength(1)
  })
})