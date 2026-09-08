import { useCallback, useState } from 'react'
import type { DocumentCommand } from '../../../hooks/useDocumentSession'
import type { FabricColor, PatternPiece } from '../../../types/project'
import { paintPiece } from '../../colors/fabricActions'

/** Owns the active paint brush and applies it to pieces in the 3D preview. */
export function useMaterialsToolController(colors: FabricColor[] | undefined, pieces: PatternPiece[] | undefined, dispatchSoon: (command: DocumentCommand) => void, symmetricAssignment = true) {
  const [activeColorId, setActiveColorId] = useState<string>()

  const paint = useCallback((pieceId: number) => {
    if (!activeColorId || !pieces || !colors) return
    const next = paintPiece(pieces, pieceId, activeColorId, symmetricAssignment)
    if (next.every((piece, index) => piece.colorId === pieces[index].colorId)) return
    dispatchSoon({ type: 'replace-materials', fabrics: colors, pieces: next })
  }, [activeColorId, colors, dispatchSoon, pieces, symmetricAssignment])

  return { activeColorId, setActiveColorId, paint }
}
