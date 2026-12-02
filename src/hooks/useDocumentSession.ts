import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { getProject, saveProject } from '../persistence/database'
import { captureSnapshot } from '../persistence/documentHistory'
import type { CoordinateFrame, DecorationAsset, DecorationElement, FabricColor, PatternPiece, ProductionProfile, ProjectModel, ProjectScene, StudioDocument } from '../types/project'
import { pushHistory } from './historyStack'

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
  | { type: 'replace-scenes'; scenes: ProjectScene[]; sceneId: string | null }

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
  if (command.type === 'replace-scenes') return { ...current, scenes: command.scenes, sceneId: command.sceneId }
  return { ...current, productionProfile: command.profile }
}

export type SaveState = 'saving' | 'saved' | 'dirty'

const SAVE_DEBOUNCE_MS = 180
const HISTORY_BURST_MS = 400
const AUTO_SNAPSHOT_INTERVAL_MS = 60_000
// Module-level so the capture cadence survives remounts of the hook within one tab.
const lastAutoSnapshotAt = new Map<string, number>()

export function useDocumentSession(documentId?: string) {
  const [document, setDocument] = useState<StudioDocument | null | undefined>()
  const documentRef = useRef<StudioDocument | null | undefined>(undefined)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const pendingSave = useRef<StudioDocument | undefined>(undefined)
  const saveQueue = useRef(Promise.resolve())
  const writesInFlight = useRef(0)
  const lastPersisted = useRef<StudioDocument | undefined>(undefined)
  const burstTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const burstOpen = useRef(false)
  const past = useRef<StudioDocument[]>([])
  const future = useRef<StudioDocument[]>([])
  const [, bump] = useReducer((count: number) => count + 1, 0)
  const [saveState, setSaveState] = useState<SaveState>('saved')

  function commit(next: StudioDocument) {
    documentRef.current = next
    setDocument(next)
  }

  function reflectSaveState() {
    setSaveState(writesInFlight.current > 0 || saveTimer.current !== undefined || pendingSave.current !== undefined
      ? 'saving'
      : lastPersisted.current === documentRef.current ? 'saved' : 'dirty')
  }

  useEffect(() => {
    setDocument(undefined)
    documentRef.current = undefined
    lastPersisted.current = undefined
    writesInFlight.current = 0
    pendingSave.current = undefined
    past.current = []
    future.current = []
    burstOpen.current = false
    if (saveTimer.current) clearTimeout(saveTimer.current)
    if (burstTimer.current) clearTimeout(burstTimer.current)
    setSaveState('saved')
    if (documentId) void getProject(documentId).then((value) => {
      documentRef.current = value ?? null
      lastPersisted.current = value
      setDocument(value ?? null)
      bump()
    })
  }, [documentId])

  const persist = useCallback((next: StudioDocument) => {
    writesInFlight.current += 1
    setSaveState('saving')
    saveQueue.current = saveQueue.current.then(async () => {
      try {
        await saveProject(next)
        lastPersisted.current = next
        const now = Date.now()
        const last = lastAutoSnapshotAt.get(next.id) ?? 0
        if (now - last >= AUTO_SNAPSHOT_INTERVAL_MS) {
          lastAutoSnapshotAt.set(next.id, now)
          void captureSnapshot(next, 'auto').catch(() => { /* non-fatal: snapshots must never break autosave */ })
        }
      }
      catch { /* a failed write surfaces as the dirty state below */ }
      finally { writesInFlight.current -= 1 }
    })
    void saveQueue.current.then(() => reflectSaveState())
  }, [])

  const apply = useCallback((command: DocumentCommand, deferred = false) => {
    const current = documentRef.current
    if (!current) return
    if (!burstOpen.current) {
      burstOpen.current = true
      past.current = pushHistory(past.current, current)
      future.current = []
      bump()
    }
    if (burstTimer.current) clearTimeout(burstTimer.current)
    burstTimer.current = setTimeout(() => { burstOpen.current = false }, HISTORY_BURST_MS)
    const next = executeDocumentCommand(current, command)
    commit(next)
    if (deferred) {
      pendingSave.current = next
      if (saveTimer.current) clearTimeout(saveTimer.current)
      saveTimer.current = setTimeout(() => {
        saveTimer.current = undefined
        const latest = pendingSave.current
        pendingSave.current = undefined
        if (latest) persist(latest)
      }, SAVE_DEBOUNCE_MS)
      setSaveState('saving')
    } else {
      pendingSave.current = undefined
      if (saveTimer.current) { clearTimeout(saveTimer.current); saveTimer.current = undefined }
      persist(next)
    }
  }, [persist])

  function cancelPendingWrites() {
    if (burstTimer.current) { clearTimeout(burstTimer.current); burstTimer.current = undefined }
    if (saveTimer.current) { clearTimeout(saveTimer.current); saveTimer.current = undefined }
    pendingSave.current = undefined
    burstOpen.current = false
  }

  const undo = useCallback(() => {
    const current = documentRef.current
    const prev = past.current[past.current.length - 1]
    if (!current || !prev) return
    cancelPendingWrites()
    past.current = past.current.slice(0, -1)
    future.current = pushHistory(future.current, current)
    commit(prev)
    persist(prev)
    bump()
  }, [persist])

  const redo = useCallback(() => {
    const current = documentRef.current
    const next = future.current[future.current.length - 1]
    if (!current || !next) return
    cancelPendingWrites()
    future.current = future.current.slice(0, -1)
    past.current = pushHistory(past.current, current)
    commit(next)
    persist(next)
    bump()
  }, [persist])

  const loadSnapshotDocument = useCallback((snapshotDoc: StudioDocument) => {
    lastAutoSnapshotAt.set(snapshotDoc.id, Date.now()) // don't immediately re-capture what we just restored
    cancelPendingWrites()
    past.current = []
    future.current = []
    commit(snapshotDoc)
    persist(snapshotDoc)
    bump()
  }, [persist])

  useEffect(() => () => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    if (burstTimer.current) clearTimeout(burstTimer.current)
    const latest = pendingSave.current
    if (latest) saveQueue.current = saveQueue.current.then(() => saveProject(latest))
  }, [])

  return {
    document,
    dispatch: useCallback((command: DocumentCommand) => apply(command), [apply]),
    dispatchSoon: useCallback((command: DocumentCommand) => apply(command, true), [apply]),
    undo,
    redo,
    loadSnapshotDocument,
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
    saveState,
    isDirty: saveState !== 'saved',
  }
}
