import { useEffect, useMemo, useState } from 'react'
import { calculateStretch, type ImportDiagnostics } from '../../../geometry/obj'
import { buildMirrorEdgeMap } from '../../../geometry/mirror'
import { shortestMeshEdgePath } from '../../../geometry/seamPath'
import type { DocumentCommand } from '../../../hooks/useDocumentSession'
import type { StudioDocument } from '../../../types/project'
import { rebuildPattern } from '../../../workers/processModel'

/** Owns the transient cut-path draft and turns a confirmed draft into a named document command. */
export function useCutToolController(project: StudioDocument | null | undefined, active: boolean, dispatch: (command: DocumentCommand) => void, onApplied: () => void) {
  const [history, setHistory] = useState<string[][]>([])
  const [historyIndex, setHistoryIndex] = useState(0)
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState('')
  const [mirrorEnabled, setMirrorEnabled] = useState(true)
  const [pathStartVertex, setPathStartVertex] = useState<number>()
  const [pathHoverVertex, setPathHoverVertex] = useState<number>()
  const [pathStatus, setPathStatus] = useState<string>()
  const savedEdges = project?.cutGraph?.edges ?? []
  const draft = history[historyIndex] ?? savedEdges
  const model = project?.sourceMesh?.model
  const mirrorMap = useMemo(() => active && mirrorEnabled && model ? buildMirrorEdgeMap(model) : undefined, [active, mirrorEnabled, model])
  const stretchDiagnostics = useMemo<ImportDiagnostics['stretch'] | undefined>(() => active && model ? calculateStretch(model.vertices, model.uvs, model.faces) : undefined, [active, model])
  const pathPreviewEdges = pathStartVertex !== undefined && pathHoverVertex !== undefined && model ? shortestMeshEdgePath(model, pathStartVertex, pathHoverVertex) : undefined
  const pathPreviewRemove = Boolean(pathPreviewEdges?.length && pathPreviewEdges.every((edge) => draft.includes(edge)))

  function cancelPath() { setPathStartVertex(undefined); setPathHoverVertex(undefined); setPathStatus(undefined) }
  useEffect(() => {
    const cancel = (event: KeyboardEvent) => { if (event.key === 'Escape') cancelPath() }
    window.addEventListener('keydown', cancel)
    return () => window.removeEventListener('keydown', cancel)
  }, [])

  function choosePathVertex(vertexId: number) {
    if (pathStartVertex === undefined) { setPathStartVertex(vertexId); setPathHoverVertex(vertexId); setPathStatus(undefined); setError(''); return }
    if (!model) return
    const path = shortestMeshEdgePath(model, pathStartVertex, vertexId)
    if (!path) { setPathStatus('No connected mesh-edge path. Choose another vertex.'); return }
    if (!path.length) { setPathStatus('Choose a different destination vertex.'); return }
    const next = new Set(draft), shouldRemove = path.every((edge) => next.has(edge)), affected = new Set(path)
    if (mirrorEnabled) path.forEach((edge) => { const partner = mirrorMap?.edgePartners.get(edge); if (partner) affected.add(partner) })
    affected.forEach((edge) => { if (shouldRemove) next.delete(edge); else next.add(edge) })
    const nextHistory = [...history.slice(0, historyIndex + 1), [...next].sort()]
    setHistory(nextHistory); setHistoryIndex(nextHistory.length - 1); setError(''); cancelPath()
  }

  function reset() { cancelPath(); setHistory([savedEdges]); setHistoryIndex(0); setError('') }
  async function apply() {
    if (!project?.sourceMesh || !project.cutGraph || !project.pieceSet || !project.materialPlan || !project.decorationLayer) return
    setApplying(true); setError('')
    try {
      const rebuilt = await rebuildPattern({ sourceMesh: project.sourceMesh, cutGraph: project.cutGraph, pieceSet: project.pieceSet, materialPlan: project.materialPlan, decorationLayer: project.decorationLayer }, draft)
      dispatch({ type: 'replace-cut-result', model: rebuilt.model, edges: rebuilt.seamEdges, pieces: rebuilt.pattern, elements: rebuilt.markings })
      setHistory([rebuilt.seamEdges]); setHistoryIndex(0); onApplied()
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'The pattern could not be rebuilt.') } finally { setApplying(false) }
  }

  return { savedEdges, draft, canUndo: historyIndex > 0, canRedo: historyIndex < history.length - 1, applying, error, mirrorEnabled, setMirrorEnabled, mirrorMap, pathStartVertex, pathStatus, pathPreviewEdges, pathPreviewRemove, stretchDiagnostics, choosePathVertex, setPathHoverVertex, cancelPath, reset, apply, undo: () => setHistoryIndex((index) => Math.max(0, index - 1)), redo: () => setHistoryIndex((index) => Math.min(history.length - 1, index + 1)) }
}