import { useMemo, useState } from 'react'
import type { DocumentCommand } from '../../../hooks/useDocumentSession'
import type { PatternPiece } from '../../../types/project'

export interface PieceFocusRequest { id: number; pieceId?: number }

/** Owns piece selection, inspector expansion, and named piece-update commands. */
export function usePiecesToolController(pieces: PatternPiece[] | undefined, dispatch: (command: DocumentCommand) => void) {
  const [selectedPieceId, setSelectedPieceId] = useState(0)
  const [openPieceId, setOpenPieceId] = useState<number>()
  const [focusRequest, setFocusRequest] = useState<PieceFocusRequest>()
  const representatives = useMemo(() => pieces?.filter((piece) => (piece.templateId ?? piece.id) === piece.id) ?? [], [pieces])
  const selectedPiece = representatives.find((piece) => piece.id === selectedPieceId) ?? representatives[0]

  function focusPiece(pieceId: number) {
    setSelectedPieceId(pieceId)
    setFocusRequest((current) => ({ id: Date.now(), ...(current?.pieceId === pieceId ? {} : { pieceId }) }))
  }

  function openPieceFromPreview(pieceId: number) { focusPiece(pieceId); setOpenPieceId(pieceId) }

  function togglePieceMenu(pieceId: number) {
    if (openPieceId === pieceId) { setOpenPieceId(undefined); setFocusRequest({ id: Date.now() }); return }
    setOpenPieceId(pieceId); setSelectedPieceId(pieceId); setFocusRequest({ id: Date.now(), pieceId })
  }

  function updatePiece(pieceId: number, changes: Partial<PatternPiece>) { dispatch({ type: 'update-piece', pieceId, changes }) }
  function updateCopyCount(copyCount: number | undefined) { if (selectedPiece) updatePiece(selectedPiece.id, { copyCount }) }
  function finishPieceName(piece: PatternPiece) {
    const name = piece.name.trim() || `Piece ${piece.displayId}`
    if (name !== piece.name) updatePiece(piece.id, { name })
  }
  function resetSelection() { setSelectedPieceId(0); setOpenPieceId(undefined); setFocusRequest(undefined) }

  return { representatives, selectedPiece, selectedPieceId, openPieceId, focusRequest, focusPiece, openPieceFromPreview, togglePieceMenu, updatePiece, updateCopyCount, finishPieceName, resetSelection }
}