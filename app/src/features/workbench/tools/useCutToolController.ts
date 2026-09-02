import { useEffect, useMemo, useState } from 'react'
import { calculateStretch, type ImportDiagnostics } from '../../../geometry/obj'
import { buildMirrorEdgeMap } from '../../../geometry/mirror'
import { shortestMeshEdgePath } from '../../../geometry/seamPath'
import { applyKnifeStroke, reflectSurfacePoint, type SurfacePoint } from '../../../geometry/knifeCut'
import type { DocumentCommand } from '../../../hooks/useDocumentSession'
import type { ProjectModel, StudioDocument, Vec3 } from '../../../types/project'
import { rebuildPattern } from '../../../workers/processModel'

/** One undo step of the cut tool: selected edge keys plus the (possibly knife-spliced) mesh they refer to. */
interface DraftState { model: ProjectModel; edges: string[] }

/** Owns the transient cut draft and turns a confirmed draft into a named document command. */
export function useCutToolController(project: StudioDocument | null | undefined, active: boolean, dispatch: (command: DocumentCommand) => void, onApplied: () => void) {
  // ponytail: each step snapshots the whole model; fine at plush-mesh sizes (thousands of faces),
  // upgrade path is storing inverse operations instead of snapshots.
  const [history, setHistory] = useState<DraftState[]>([])
  const [historyIndex, setHistoryIndex] = useState(0)
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState('')
  const [mirrorEnabled, setMirrorEnabled] = useState(true)
  const [knifeEnabled, setKnifeEnabled] = useState(false)
  const [pathStartVertex, setPathStartVertex] = useState<number>()
  const [pathHoverVertex, setPathHoverVertex] = useState<number>()
  const [pathStatus, setPathStatus] = useState<string>()
  const [knifeStart, setKnifeStart] = useState<SurfacePoint>()
  const [knifeHover, setKnifeHover] = useState<Vec3>()
  const [autoSeam, setAutoSeam] = useState(true)
  const [playAnimation, setPlayAnimation] = useState(false)
  const [unfoldTrigger, setUnfoldTrigger] = useState(0)
  const savedCutGraph = project?.cutGraph
  const savedEdges = savedCutGraph?.edges ?? []
  const savedModel = project?.sourceMesh?.model
  const savedDraft = useMemo<DraftState | undefined>(() => savedModel ? { model: savedModel, edges: savedCutGraph?.edges ?? [] } : undefined, [savedModel, savedCutGraph])
  const draft = history[historyIndex] ?? savedDraft
  const model = draft?.model
  const changed = Boolean(draft && savedDraft && (draft.edges.join('|') !== savedDraft.edges.join('|') || draft.model !== savedDraft.model))
  const mirrorMap = useMemo(() => active && mirrorEnabled && model ? buildMirrorEdgeMap(model) : undefined, [active, mirrorEnabled, model])
  const stretchDiagnostics = useMemo<ImportDiagnostics['stretch'] | undefined>(() => active && model ? calculateStretch(model.vertices, model.uvs, model.faces) : undefined, [active, model])
  const pathPreviewEdges = pathStartVertex !== undefined && pathHoverVertex !== undefined && model ? shortestMeshEdgePath(model, pathStartVertex, pathHoverVertex) : undefined
  const pathPreviewRemove = Boolean(pathPreviewEdges?.length && draft && pathPreviewEdges.every((edge) => draft.edges.includes(edge)))
  const knifeSegment = knifeStart && knifeHover ? [knifeStart.position, knifeHover] as [Vec3, Vec3] : undefined

  function cancelPath() { setPathStartVertex(undefined); setPathHoverVertex(undefined); setPathStatus(undefined) }
  function cancelKnife() { setKnifeStart(undefined); setKnifeHover(undefined) }
  /** Knife-mode activity log (browser console only). */
  function logKnife(kind: 'info' | 'success' | 'error', message: string) {
    const line = `[knife] ${message}`
    if (kind === 'error') console.error(line)
    else if (kind === 'success') console.log(line)
    else console.info(line)
  }
  useEffect(() => {
    const cancel = (event: KeyboardEvent) => { if (event.key === 'Escape') { cancelPath(); cancelKnife() } }
    window.addEventListener('keydown', cancel)
    return () => window.removeEventListener('keydown', cancel)
  }, [])

  function pushDraft(entry: DraftState) {
    const nextHistory = [...history.slice(0, historyIndex + 1), entry]
    setHistory(nextHistory); setHistoryIndex(nextHistory.length - 1)
  }

  function choosePathVertex(vertexId: number) {
    if (knifeEnabled || !draft) return
    if (pathStartVertex === undefined) { setPathStartVertex(vertexId); setPathHoverVertex(vertexId); setPathStatus(undefined); setError(''); return }
    if (!model) return
    const path = shortestMeshEdgePath(model, pathStartVertex, vertexId)
    if (!path) { setPathStatus('No connected mesh-edge path. Choose another vertex.'); return }
    if (!path.length) { setPathStatus('Choose a different destination vertex.'); return }
    const next = new Set(draft.edges), shouldRemove = path.every((edge) => next.has(edge)), affected = new Set(path)
    if (mirrorEnabled) path.forEach((edge) => { const partner = mirrorMap?.edgePartners.get(edge); if (partner) affected.add(partner) })
    affected.forEach((edge) => { if (shouldRemove) next.delete(edge); else next.add(edge) })
    pushDraft({ model: draft.model, edges: [...next].sort() })
    setError(''); cancelPath()
  }

  /** First click arms the knife; the second cuts a straight segment through the surface. */
  function confirmKnife(position: Vec3, faceId: number) {
    if (!knifeEnabled || !draft || !model) return
    if (!knifeStart) { setKnifeStart({ position, faceId }); logKnife('info', 'Picked the first cut point.'); setError(''); return }
    const startPoint = knifeStart
    cancelKnife()
    try {
      let result = applyKnifeStroke(model, startPoint, { position, faceId })
      let mirrored = false
      const axis = mirrorEnabled ? mirrorMap?.axis : undefined
      if (axis !== undefined) {
        // Skip the twin stroke when the first point sits on the symmetry plane itself.
        const drift = Math.max(...model.originalSize.map((size) => Math.abs(size)), 1e-9) * 1e-4
        const twinStart = reflectSurfacePoint(result.model, startPoint, axis)
        if (Math.hypot(twinStart.position[0] - startPoint.position[0], twinStart.position[1] - startPoint.position[1], twinStart.position[2] - startPoint.position[2]) > drift) {
          const twinEnd = reflectSurfacePoint(result.model, { position, faceId }, axis)
          const twin = applyKnifeStroke(result.model, twinStart, twinEnd)
          result = { model: twin.model, newEdges: [...new Set([...result.newEdges, ...twin.newEdges])].sort() }
          mirrored = true
        }
      }
      // Auto-seam on: new edges join the cut graph (they separate pieces). Off:
      // geometry-only subdivision — the mesh is split but nothing becomes a seam.
      pushDraft({
        model: result.model,
        edges: autoSeam ? [...new Set([...draft.edges, ...result.newEdges])].sort() : draft.edges,
      })
      logKnife('success', `Cut ${result.newEdges.length} new edge${result.newEdges.length === 1 ? '' : 's'}${mirrored ? ' + mirrored twin' : ''}${autoSeam ? '' : ' (geometry only, no seam)'}.`)
      setError('')
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'The knife cut could not be made.'
      logKnife('error', message)
      setError(message)
    }
  }

  function toggleKnife() {
    setKnifeEnabled((enabled) => {
      if (enabled) cancelKnife()
      else cancelPath()
      return !enabled
    })
    setError('')
  }

  function reset() { cancelPath(); cancelKnife(); setHistory(savedDraft ? [savedDraft] : []); setHistoryIndex(0); setError('') }
  async function apply() {
    if (!project?.sourceMesh || !project.cutGraph || !project.pieceSet || !project.materialPlan || !project.decorationLayer || !draft) return
    setApplying(true); setError('')
    try {
      const rebuilt = await rebuildPattern({ sourceMesh: { ...project.sourceMesh, model: draft.model }, cutGraph: project.cutGraph, pieceSet: project.pieceSet, materialPlan: project.materialPlan, decorationLayer: project.decorationLayer }, draft.edges)
      dispatch({ type: 'replace-cut-result', model: rebuilt.model, edges: rebuilt.seamEdges, pieces: rebuilt.pattern, elements: rebuilt.markings })
      setHistory([{ model: rebuilt.model, edges: rebuilt.seamEdges }]); setHistoryIndex(0); onApplied()
      if (playAnimation) setUnfoldTrigger((count) => count + 1)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'The pattern could not be rebuilt.') } finally { setApplying(false) }
  }

  return { savedEdges, draft, changed, canUndo: historyIndex > 0, canRedo: historyIndex < history.length - 1, applying, error, mirrorEnabled, setMirrorEnabled, mirrorMap, pathStartVertex, pathStatus, pathPreviewEdges, pathPreviewRemove, stretchDiagnostics, playAnimation, setPlayAnimation, unfoldTrigger, knifeEnabled, toggleKnife, knifePending: knifeStart !== undefined, knifeSegment, autoSeam, setAutoSeam, confirmKnife, hoverKnife: setKnifeHover, choosePathVertex, setPathHoverVertex, cancelPath, reset, apply, undo: () => setHistoryIndex((index) => Math.max(0, index - 1)), redo: () => setHistoryIndex((index) => Math.min(history.length - 1, index + 1)) }
}
