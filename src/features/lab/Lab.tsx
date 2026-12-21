import { useEffect, useMemo, useReducer, useState } from 'react'
import { Link } from 'react-router-dom'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { BufferAttribute, BufferGeometry, DoubleSide, Float32BufferAttribute, Object3D, Vector3 } from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { getProject, listProjects } from '../../persistence/database'
import { executeDocumentCommand, type DocumentCommand } from '../../hooks/useDocumentSession'
import { CutToolInspector } from '../workbench/tools/CutTool'
import { useCutToolController } from '../workbench/tools/useCutToolController'
import { modelIntersectionPoint } from '../../geometry/edgePicking'
import { nearestFaceVertex } from '../../geometry/seamPath'
import { rebuildFromSeams, reprojectAll, projectComponent, flattenComponent } from '../../geometry/seams'
import { DEFAULT_FABRIC_WIDTH_CM } from '../../types/project'
import { PatternWorkspace } from '../pattern/PatternWorkspace'
import { meshEdgeKey, type PatternPiece, type ProjectModel, type StudioDocument, type Vec3 } from '../../types/project'
import { calculateLabStretch, calculateLabStretchForGroups, type LabStretchMode, type LabStretchResult } from './labStretch'
import { heatmapColor } from './labColor'
import { fixtureNames, fixtureSource, type LabSource } from './labFixtures'
import { LabSizePanel, computeSizeReadout } from './LabSize'

/** The lab: the real interactive CutTool (knife + vertex-path + Apply → real rebuildPattern) running
 *  on a `test_file` fixture or a saved project, entirely in memory. The mesh is colored by the lab
 *  stretch heatmap so you can watch a cut + recalculate break (or fix) the flattening live. */
export function Lab() {
  const [sources, setSources] = useState<LabSource[]>([])
  const [selectedId, setSelectedId] = useState('')
  type LabAction = { type: 'load'; document: StudioDocument } | DocumentCommand
  const [doc, dispatch] = useReducer((current: StudioDocument | undefined, action: LabAction) =>
    action.type === 'load' ? action.document : current ? executeDocumentCommand(current, action) : current, undefined)
  const [baseline, setBaseline] = useState<ProjectModel | undefined>()
  const [mode, setMode] = useState<LabStretchMode>('median')
  const [showHeatmap, setShowHeatmap] = useState(true)
  // When on, the UV pane force-re-flattens EVERY piece through LSCM instead of keeping
  // authored UV islands that are still usable, so the two flattenings can be compared.
  const [flattenWithLscm, setFlattenWithLscm] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    Promise.all([fixtureNames(), listProjects().catch(() => [])])
      .then(([fixtures, saved]) => {
        if (cancelled) return
        const rows = [...fixtures.map(fixtureSource), ...saved.map((project) => ({
          id: project.id, name: project.name, group: 'Saved' as const,
          load: async () => {
            const loaded = await getProject(project.id)
            if (!loaded) throw new Error('No longer saved in this browser.')
            return loaded
          },
        }))]
        setSources(rows)
        setSelectedId((current) => current || rows[0]?.id || '')
      })
      .catch(() => { if (!cancelled) setError('Could not list documents.') })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    const source = sources.find((candidate) => candidate.id === selectedId)
    if (!source) return
    let cancelled = false
    setError('')
    source.load()
      .then((loaded) => { if (!cancelled) { dispatch({ type: 'load', document: loaded }); setBaseline(loaded.sourceMesh?.model); setMode('median'); setShowHeatmap(true) } })
      .catch((reason) => { if (!cancelled) setError(reason instanceof Error ? reason.message : 'Could not load that document.') })
    return () => { cancelled = true }
  }, [sources, selectedId])

  const cut = useCutToolController(doc, true, dispatch, () => {})
  const model = cut.draft?.model
  // Keyed on the immutable `pieceSet` (not `?? []`, which is a fresh array every render) so the
  // `preview` memo below only recomputes when the document's pieces actually change.
  const pieces = useMemo(() => doc?.pieceSet?.pieces ?? [], [doc?.pieceSet])
  const markings = useMemo(() => doc?.decorationLayer?.elements ?? [], [doc?.decorationLayer])
  const draftEdges = cut.draft?.edges
  // The UV pane shows the **real** `rebuildFromSeams`: pieces still UV-connected keep their
  // authored UV shape (rescaled to model units), and pieces that lose their island are
  // re-flattened with LSCM. With the toggle on, it instead force-re-flattens EVERY piece
  // through LSCM (`reprojectAll`) so the authored UVs can be compared against a fresh
  // conformal unfold of the whole mesh. In-memory lab preview; nothing is saved.
  const preview = useMemo(() => {
    if (!baseline || !draftEdges) return undefined
    if (flattenWithLscm) return { model: reprojectAll(baseline, flattenComponent), pattern: pieces, markings }
    return rebuildFromSeams({ model: baseline, pattern: pieces, markings }, draftEdges)
  }, [baseline, draftEdges, pieces, markings, flattenWithLscm])
  // The heatmap scores the SAME rebuilt model the UV pane displays, grouped by the
  // rebuilt pattern's pieces. Scoring the imported UVs regrouped by the draft cut graph
  // (the old behaviour) meant a small seam edit changed group medians and repainted the
  // mesh even though no flattening had happened yet.
  // "Before" is the imported model, kept across draft edits AND Apply.
  const before = useMemo(() => (baseline ? calculateLabStretch(baseline, mode) : undefined), [baseline, mode])
  const projectedLab = useMemo(
    () => (preview ? calculateLabStretchForGroups(preview.model, preview.pattern.map((piece) => piece.faceIds), mode) : undefined),
    [preview, mode],
  )
  // Fabric forecast on imported vs. current UVs — the same `fabricEstimatesFromScale` Size uses, so
  // the numbers match the real Size panel. In-memory only; lets you see a cut's size cost here.
  const sizeBefore = useMemo(() => {
    if (!doc || !baseline) return undefined
    const { sourceMesh, materialPlan, productionProfile } = doc
    return computeSizeReadout(baseline, pieces, materialPlan.fabrics, sourceMesh.modelToPhysicalScale ?? 1, productionProfile.allowanceMm, productionProfile.fabricWidthCm ?? DEFAULT_FABRIC_WIDTH_CM)
  }, [doc, baseline, pieces])
  const sizeAfter = useMemo(() => {
    if (!doc || !preview) return undefined
    const { sourceMesh, materialPlan, productionProfile } = doc
    return computeSizeReadout(preview.model, preview.pattern, materialPlan.fabrics, sourceMesh.modelToPhysicalScale ?? 1, productionProfile.allowanceMm, productionProfile.fabricWidthCm ?? DEFAULT_FABRIC_WIDTH_CM)
  }, [doc, preview])
  // Flattener A/B: force-re-flatten EVERY piece through each projector alone, then score.
  // This isolates the projector's own distortion from the authored UVs. In-memory only.
  const flattenerCompare = useMemo(() => {
    if (!baseline) return undefined
    const score = (build: (m: ProjectModel) => ProjectModel) => calculateLabStretch(build(baseline), mode)
    return { planar: score((m) => reprojectAll(m, projectComponent)), lscm: score((m) => reprojectAll(m, flattenComponent)) }
  }, [baseline, mode])

  if (!doc || !model) {
    return <main className="workspace lab">
      <header className="lab-head"><Link className="lab-back" to="/">← Projects</Link><h1>Cut lab</h1></header>
      {error && <div className="error" role="alert">{error}</div>}
      <p className="lab-empty">Loading document…</p>
    </main>
  }

  return <main className="workspace lab">
    <header className="lab-head">
      <Link className="lab-back" to="/">← Projects</Link>
      <h1>Cut lab</h1>
      <label>Document <select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
        {(['test_file', 'Saved'] as const).map((group) => {
          const rows = sources.filter((source) => source.group === group)
          return rows.length ? <optgroup key={group} label={group === 'test_file' ? 'test_file (.riverify)' : 'Saved projects'}>
            {rows.map((source) => <option key={source.id} value={source.id}>{source.name}</option>)}
          </optgroup> : null
        })}
      </select></label>
      <label>Heatmap
        <select value={mode} onChange={(event) => setMode(event.target.value as LabStretchMode)}>
          <option value="median">Shape distortion (per-piece calibrated)</option>
          <option value="twolayer">Shape + piece scale mismatch</option>
          <option value="cv">Global mean CV (old, all-red)</option>
        </select>
      </label>
      <button type="button" onClick={() => setShowHeatmap((value) => !value)} aria-pressed={showHeatmap}>Heatmap {showHeatmap ? 'on' : 'off'}</button>
      <label title="On: force-re-flatten every piece with LSCM instead of keeping authored UV islands where they are still usable.">
        <input type="checkbox" checked={flattenWithLscm} onChange={(event) => setFlattenWithLscm(event.target.checked)} /> Force LSCM on all pieces
      </label>
    </header>
    {error && <div className="error" role="alert">{error}</div>}
    <StretchStats before={before} after={projectedLab} />
    <FlattenerCompare compare={flattenerCompare} />
    <LabSizePanel before={sizeBefore} after={sizeAfter} />
    <div className="lab-cut">
      <aside className="lab-inspector">
        <CutToolInspector
          documentName={doc.name}
          model={model}
          pieces={pieces}
          savedEdges={cut.savedEdges}
          draft={cut.draft?.edges ?? []}
          changed={cut.changed}
          canUndo={cut.canUndo}
          canRedo={cut.canRedo}
          applying={cut.applying}
          error={cut.error}
          playAnimation={cut.playAnimation}
          knifeEnabled={cut.knifeEnabled}
          autoSeam={cut.autoSeam}
          onUndo={cut.undo}
          onRedo={cut.redo}
          onReset={cut.reset}
          onApply={() => void cut.apply()}
          onTogglePlayAnimation={() => cut.setPlayAnimation((on) => !on)}
          onToggleKnife={cut.toggleKnife}
          onToggleAutoSeam={(checked) => cut.setAutoSeam(checked)}
        />
      </aside>
      <div className="lab-stage">
        <div className="lab-pane lab-pane-3d">
          <span className="lab-pane-label">3D mesh</span>
          <LabViewport
            model={model}
            seamEdges={cut.draft?.edges ?? []}
            pathStartVertex={cut.pathStartVertex}
            pathPreviewEdges={cut.pathPreviewEdges}
            pathPreviewRemove={cut.pathPreviewRemove}
            knifeEnabled={cut.knifeEnabled}
            knifePending={cut.knifePending}
            knifeSegment={cut.knifeSegment}
            onChoosePathVertex={cut.choosePathVertex}
            onHoverPathVertex={cut.setPathHoverVertex}
            onKnifeClick={cut.confirmKnife}
            onKnifeHover={cut.hoverKnife}
            lab={projectedLab}
            labShowHeatmap={showHeatmap}
          />
        </div>
        {preview && <div className="lab-pane lab-pane-uv">
          <span className="lab-pane-label">UV flat (rebuilt pattern)</span>
          <LabUvView model={preview.model} pattern={preview.pattern} />
        </div>}
      </div>
    </div>
    <p className="lab-note">Heatmap scores the <strong>rebuilt pattern shown in the UV pane</strong>, calibrated per piece so atlas packing scale is not painted as distortion. Piece scale mismatch is reported separately above. In-memory — nothing is saved.</p>
  </main>
}

interface LabViewportProps {
  model: ProjectModel
  seamEdges: string[]
  pathStartVertex?: number
  pathPreviewEdges?: string[]
  pathPreviewRemove: boolean
  knifeEnabled?: boolean
  knifePending?: boolean
  knifeSegment?: [Vec3, Vec3]
  onChoosePathVertex: (vertexId: number) => void
  onHoverPathVertex: (vertexId?: number) => void
  onKnifeClick?: (position: Vec3, faceId: number) => void
  onKnifeHover?: (position?: Vec3) => void
  /** Precomputed stretch of the *projected* current cut graph — drives the heatmap. */
  lab?: LabStretchResult
  labShowHeatmap: boolean
}

/** The Cutter viewport, rebuilt standalone: heatmap-colored mesh + seam/path/knife overlays + the
 *  exact picking handlers the real Model uses, so cuts feel identical. */
function LabViewport(props: LabViewportProps) {
  const { model, seamEdges, pathStartVertex, pathPreviewEdges, pathPreviewRemove, knifeEnabled, knifePending, knifeSegment, onChoosePathVertex, onHoverPathVertex, onKnifeClick, onKnifeHover, lab, labShowHeatmap } = props
  const geometry = useMemo(() => {
    const positions: number[] = []
    const colors: number[] = []
    model.faces.forEach((face, faceId) => {
      const color = lab && labShowHeatmap ? heatmapColor(lab.perFace[faceId] ?? 0) : null
      for (const corner of [0, 1, 2]) {
        const vertex = model.vertices[face.vertices[corner]]
        positions.push(vertex[0], vertex[1], vertex[2])
        if (color) colors.push(color.r, color.g, color.b)
      }
    })
    const buffer = new BufferGeometry()
    buffer.setAttribute('position', new Float32BufferAttribute(positions, 3))
    if (labShowHeatmap) buffer.setAttribute('color', new Float32BufferAttribute(colors, 3))
    buffer.computeVertexNormals()
    return buffer
  }, [model, lab, labShowHeatmap])

  const seams = useMemo(() => new Set(seamEdges), [seamEdges])
  const edges = useMemo(() => {
    const regular: number[] = [], marked: number[] = [], seen = new Set<string>()
    model.faces.forEach((face) => face.vertices.forEach((vertexId, slot) => {
      const next = face.vertices[(slot + 1) % 3], key = meshEdgeKey(vertexId, next)
      if (seen.has(key)) return
      seen.add(key)
      const target = seams.has(key) ? marked : regular
      target.push(...model.vertices[vertexId], ...model.vertices[next])
    }))
    const build = (array: number[]) => {
      const geometry = new BufferGeometry()
      geometry.setAttribute('position', new BufferAttribute(new Float32Array(array), 3))
      return geometry
    }
    return { regular: build(regular), marked: build(marked) }
  }, [model, seams])

  const pathPreview = useMemo(() => createEdgeKeysGeometry(model, pathPreviewEdges ?? []), [model, pathPreviewEdges])
  const knifePreview = useMemo(() => {
    const geometry = new BufferGeometry()
    if (knifeSegment) geometry.setAttribute('position', new Float32BufferAttribute([...knifeSegment[0], ...knifeSegment[1]], 3))
    return geometry
  }, [knifeSegment])

  type PickEvent = { object: Object3D; point: Vector3; faceIndex?: number | null }

  function surfacePoint(event: PickEvent) {
    const face = model.faces[Math.floor(event.faceIndex ?? 0)]
    if (!face) return undefined
    return { face, point: modelIntersectionPoint(event.object, event.point) }
  }

  function handleClick(event: ThreeEvent<MouseEvent>) {
    if (event.button !== 0 || event.delta > 4) return
    event.stopPropagation()
    const hit = surfacePoint(event)
    if (!hit) return
    if (knifeEnabled && onKnifeClick) { onKnifeClick(hit.point, Math.floor(event.faceIndex ?? 0)); return }
    if (!knifeEnabled) onChoosePathVertex(nearestFaceVertex(model, hit.face, hit.point))
  }

  function handleMove(event: ThreeEvent<PointerEvent>) {
    const hit = surfacePoint(event)
    if (!hit) return
    if (knifeEnabled && onKnifeHover) onKnifeHover(hit.point)
    else if (!knifeEnabled) onHoverPathVertex(nearestFaceVertex(model, hit.face, hit.point))
  }

  function handleOut() {
    onKnifeHover?.()
    onHoverPathVertex?.()
  }

  const hint = knifeEnabled
    ? (knifePending ? 'Knife armed: click the second point to cut' : 'Knife: click the first point on the surface')
    : pathStartVertex === undefined ? 'Click a vertex to start a cut path' : 'Click another vertex to apply the previewed path'


  return <div className="lab-viewport">
    <div className="lab-hint">{hint}</div>
    <Canvas dpr={[1, 2]} camera={{ position: [1.7, 1.2, 1.7], fov: 42 }}>
      <color attach="background" args={['#050807']} />
      <ambientLight intensity={0.75} />
      <directionalLight position={[3, 5, 4]} intensity={3.4} />
      <directionalLight position={[-3, 1, -2]} intensity={1.2} />
      <mesh geometry={geometry} onClick={handleClick} onPointerMove={handleMove} onPointerOut={handleOut}>
        <meshStandardMaterial vertexColors={labShowHeatmap} color={labShowHeatmap ? '#ffffff' : '#c9c9c9'} side={DoubleSide} />
      </mesh>
      <lineSegments geometry={edges.regular} renderOrder={3}><lineBasicMaterial color="#7a8a85" transparent opacity={0.55} depthWrite={false} /></lineSegments>
      <lineSegments geometry={edges.marked} renderOrder={4}><lineBasicMaterial color="#FF6969" depthWrite={false} /></lineSegments>
      {pathStartVertex !== undefined && <mesh position={model.vertices[pathStartVertex]} renderOrder={7} raycast={() => null}>
        <sphereGeometry args={[0.005, 10, 10]} /><meshBasicMaterial color="#00FF00" depthTest={false} />
      </mesh>}
      {pathPreviewEdges?.length ? <lineSegments geometry={pathPreview} renderOrder={6}><lineBasicMaterial color={pathPreviewRemove ? '#FFB700' : '#00FF00'} depthTest={false} depthWrite={false} /></lineSegments> : null}
      {knifeSegment ? <lineSegments geometry={knifePreview} renderOrder={7}><lineBasicMaterial color="#00FF00" depthTest={false} depthWrite={false} /></lineSegments> : null}
      <OrbitControls enablePan />
    </Canvas>
  </div>
}


function createEdgeKeysGeometry(model: ProjectModel, keys: string[]) {
  const positions = keys.flatMap((key) => {
    const [a, b] = key.split(':').map(Number)
    const va = model.vertices[a], vb = model.vertices[b]
    return va && vb ? [...va, ...vb] : []
  })
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  return geometry
}

function StretchStats({ before, after }: { before: ReturnType<typeof calculateLabStretch> | undefined; after: ReturnType<typeof calculateLabStretch> | undefined }) {
  if (!after) return null
  const degenerate = (result: ReturnType<typeof calculateLabStretch>) => result.perFace.filter((value) => !Number.isFinite(value)).length
  const pct = (value: number) => (Number.isFinite(value) ? (value * 100).toFixed(1) + '%' : '∞')
  return <div className="lab-legend lab-diff">
    <span>current (rebuilt) · shape {pct(after.score)} · scale mismatch {pct(after.maxScaleMismatch)} · pieces {after.pieceCount} · degenerate {degenerate(after)}</span>
    {before && <span>imported · {pct(before.score)} · degenerate {degenerate(before)}</span>}
  </div>
}

/** The workspace's own flat-pattern (UV) view — the exact `PatternWorkspace` + `buildUvMapGeometry`
 *  the Cutter's Pattern tab uses — pointed at the projected current cut graph, so what you see is
 *  the layout the seams would actually produce. */
function LabUvView({ model, pattern }: { model: ProjectModel; pattern: PatternPiece[] }) {
  return <div className="lab-uv"><PatternWorkspace model={model} pieces={pattern} showLabels={false} /></div>
}

/**
 * Side-by-side score of the two flatteners on the same mesh (planar axis-drop fallback
 * vs shipped LSCM), each measured by force-re-flattening every piece through that
 * projector. In-memory only; lab diagnostics only.
 */
function FlattenerCompare({ compare }: { compare: { planar: LabStretchResult; lscm: LabStretchResult } | undefined }) {
  if (!compare) return null
  const pct = (value: number) => (Number.isFinite(value) ? (value * 100).toFixed(1) + '%' : '∞')
  const collapse = (result: LabStretchResult) => result.perFace.filter((value) => !Number.isFinite(value)).length
  const lower = compare.lscm.score < compare.planar.score
  return <div className="lab-legend lab-diff" title="Each flattener force-re-flattening every piece of the imported mesh, scored by the same calibrated metric.">
    <span>planar axis-drop (fallback) · {pct(compare.planar.score)} · degenerate {collapse(compare.planar)}</span>
    <span>LSCM (shipped) · {pct(compare.lscm.score)} · degenerate {collapse(compare.lscm)}{lower ? '  ← lower' : ''}</span>
  </div>
}
