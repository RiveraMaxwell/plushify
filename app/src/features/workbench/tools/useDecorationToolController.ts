import { useState } from 'react'
import { representativePieceId, type DecorationAsset, type DecorationElement, type PatternPiece, type Vec2 } from '../../../types/project'
import { createMarking, createMarkingAsset, removeMarking, removeMarkingAsset, updateMarking } from '../../markings/markingActions'
import type { DocumentCommand } from '../../../hooks/useDocumentSession'

/** Owns decoration selection and translates editor gestures into session commands. */
export function useDecorationToolController(pieces: PatternPiece[] | undefined, assets: DecorationAsset[] | undefined, elements: DecorationElement[] | undefined, dispatch: (command: DocumentCommand) => void, dispatchSoon: (command: DocumentCommand) => void) {
  const [selectedId, setSelectedId] = useState<string>()

  function insert(assetId: string, pieceId: number, position: Vec2 = [.5, .5]) {
    if (!pieces || !assets || !elements) return
    const marking = createMarking(assetId, representativePieceId(pieces, pieceId), position)
    setSelectedId(marking.id)
    dispatch({ type: 'replace-decoration', assets, elements: [...elements, marking] })
  }

  function change(markingId: string, changes: Partial<DecorationElement>) {
    if (!assets || !elements) return
    dispatchSoon({ type: 'replace-decoration', assets, elements: updateMarking(elements, markingId, changes) })
  }

  function remove(markingId: string) {
    if (!assets || !elements) return
    if (selectedId === markingId) setSelectedId(undefined)
    dispatch({ type: 'replace-decoration', assets, elements: removeMarking(elements, markingId) })
  }

  async function upload(file: File) {
    if (!assets || !elements) return
    const asset = await createMarkingAsset(file)
    dispatch({ type: 'replace-decoration', assets: [...assets, asset], elements })
  }

  async function removeAsset(assetId: string) {
    if (!assets || !elements) return
    const next = removeMarkingAsset(assets, elements, assetId)
    if (!next.markings.some((marking) => marking.id === selectedId)) setSelectedId(undefined)
    dispatch({ type: 'replace-decoration', assets: next.markingAssets, elements: next.markings })
  }

  return { selectedId, setSelectedId, insert, change, remove, upload, removeAsset }
}