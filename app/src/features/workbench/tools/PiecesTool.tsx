import type { ComponentType } from 'react'
import type { FabricColor, PatternPiece, ProjectModel } from '../../../types/project'
import type { PieceFocusRequest } from './usePiecesToolController'

interface PatternPreview { id: number; viewBox: string; path: string; seamPath?: string }

export function PiecesToolInspector({ pieces, openPieceId, previews, onToggle, onChangeName, onFinishName }: { pieces: PatternPiece[]; openPieceId?: number; previews?: PatternPreview[]; onToggle: (id: number) => void; onChangeName: (name: string) => void; onFinishName: (piece: PatternPiece) => void }) {
  return <div className="piece-form"><div className="piece-list">{pieces.map((piece) => {
    const open = piece.id === openPieceId, panelId = `piece-panel-${piece.id}`, preview = previews?.find((candidate) => candidate.id === piece.id)
    return <section className={open ? 'piece-menu open' : 'piece-menu'} key={piece.id}><button className="piece-menu-trigger" type="button" aria-expanded={open} aria-controls={panelId} onClick={() => onToggle(piece.id)}><span>{piece.name}</span></button>{open && <div className="piece-menu-panel" id={panelId}><strong>#{piece.displayId}</strong><div className="piece-pattern-preview">{preview && <svg viewBox={preview.viewBox} preserveAspectRatio="xMidYMid meet" role="img" aria-label={`Pattern preview for ${piece.name}`}><path className="piece-preview-face" d={preview.path} />{preview.seamPath && <path className="piece-preview-seam" d={preview.seamPath} />}</svg>}</div><input aria-label={`Piece ${piece.displayId} name`} value={piece.name} onChange={(event) => onChangeName(event.target.value)} onBlur={() => onFinishName(piece)} /></div>}</section>
  })}</div></div>
}

interface PiecesPreviewProps { model: ProjectModel; pattern: PatternPiece[]; fabrics: FabricColor[]; selectedPieceId: number; focusRequest?: PieceFocusRequest; enablePan: boolean; showPieceInfoControl: boolean; onSelect: (id: number) => void; onReady: () => void }

export function PiecesToolViewport({ Preview, model, pieces, fabrics, selectedPieceId, focusRequest, onSelect, onReady }: { Preview: ComponentType<PiecesPreviewProps>; model: ProjectModel; pieces: PatternPiece[]; fabrics: FabricColor[]; selectedPieceId: number; focusRequest?: PieceFocusRequest; onSelect: (id: number) => void; onReady: () => void }) {
  return <Preview model={model} pattern={pieces} fabrics={fabrics} selectedPieceId={selectedPieceId} focusRequest={focusRequest} enablePan showPieceInfoControl onSelect={onSelect} onReady={onReady} />
}
