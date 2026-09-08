import { useCallback, useEffect, useRef, useState } from 'react'
import { getProject, saveProject } from '../persistence/database'
import type { CoordinateFrame, DecorationAsset, DecorationElement, FabricColor, PatternPiece, ProductionProfile, ProjectModel, StudioDocument } from '../types/project'

export type DocumentCommand =
  | { type: 'rename-document'; name: string }
  | { type: 'update-piece'; pieceId: number; changes: Partial<PatternPiece> }
  | { type: 'replace-pieces'; pieces: PatternPiece[] }
  | { type: 'replace-materials'; fabrics: FabricColor[]; pieces?: PatternPiece[] }
  | { type: 'set-material-symmetry'; enabled: boolean }
  | { type: 'replace-decoration'; assets: DecorationAsset[]; elements: DecorationElement[] }
  | { type: 'replace-cut-result'; model: ProjectModel; edges: string[]; pieces: PatternPiece[]; elements: DecorationElement[] }
  | { type: 'set-scale'; modelToPhysicalScale: number }
  | { type: 'set-coordinate-frame'; coordinateFrame: CoordinateFrame }
  | { type: 'set-preview-orientation'; previewOrientation: { up: CoordinateFrame['up']; front: CoordinateFrame['front'] } }
  | { type: 'set-production-profile'; profile: ProductionProfile }
  | { type: 'set-thumbnail'; thumbnail: string }

export function executeDocumentCommand(current: StudioDocument, command: DocumentCommand): StudioDocument {
  if (command.type === 'rename-document') return { ...current, name: command.name }
  if (command.type === 'update-piece') {
    const pieces = current.pieceSet.pieces.map((piece) => piece.id === command.pieceId ? { ...piece, ...command.changes, id: piece.id } : piece)
    return { ...current, pieceSet: { pieces } }
  }
  if (command.type === 'replace-pieces') return { ...current, pieceSet: { pieces: command.pieces } }
  if (command.type === 'replace-materials') return { ...current, materialPlan: { ...current.materialPlan, fabrics: command.fabrics }, ...(command.pieces ? { pieceSet: { pieces: command.pieces } } : {}) }
  if (command.type === 'set-material-symmetry') return { ...current, materialPlan: { ...current.materialPlan, symmetricAssignment: command.enabled } }
  if (command.type === 'replace-decoration') return { ...current, decorationLayer: { assets: command.assets, elements: command.elements } }
  if (command.type === 'replace-cut-result') return { ...current, sourceMesh: { ...current.sourceMesh, model: command.model }, cutGraph: { edges: command.edges }, pieceSet: { pieces: command.pieces }, decorationLayer: { ...current.decorationLayer, elements: command.elements } }
  if (command.type === 'set-scale') return { ...current, sourceMesh: { ...current.sourceMesh, modelToPhysicalScale: command.modelToPhysicalScale } }
  if (command.type === 'set-coordinate-frame') return { ...current, sourceMesh: { ...current.sourceMesh, coordinateFrame: command.coordinateFrame } }
  if (command.type === 'set-preview-orientation') return { ...current, sourceMesh: { ...current.sourceMesh, previewOrientation: command.previewOrientation } }
  if (command.type === 'set-thumbnail') return { ...current, thumbnail: command.thumbnail }
  return { ...current, productionProfile: command.profile }
}

export function useDocumentSession(documentId?: string) {
  const [document, setDocument] = useState<StudioDocument | null>()
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const pendingSave = useRef<StudioDocument | undefined>(undefined)
  const saveQueue = useRef(Promise.resolve())

  useEffect(() => {
    setDocument(undefined)
    if (documentId) void getProject(documentId).then((value) => setDocument(value ?? null))
  }, [documentId])

  const enqueue = useCallback((next: StudioDocument) => {
    pendingSave.current = undefined
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveQueue.current = saveQueue.current.then(() => saveProject(next))
  }, [])

  const enqueueSoon = useCallback((next: StudioDocument) => {
    pendingSave.current = next
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      const latest = pendingSave.current
      pendingSave.current = undefined
      if (latest) saveQueue.current = saveQueue.current.then(() => saveProject(latest))
    }, 180)
  }, [])

  const apply = useCallback((command: DocumentCommand, deferred = false) => {
    setDocument((current) => {
      if (!current) return current
      const next = executeDocumentCommand(current, command)
      if (deferred) enqueueSoon(next)
      else enqueue(next)
      return next
    })
  }, [enqueue, enqueueSoon])

  useEffect(() => () => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    const latest = pendingSave.current
    if (latest) saveQueue.current = saveQueue.current.then(() => saveProject(latest))
  }, [])

  return {
    document,
    dispatch: useCallback((command: DocumentCommand) => apply(command), [apply]),
    dispatchSoon: useCallback((command: DocumentCommand) => apply(command, true), [apply]),
  }
}
