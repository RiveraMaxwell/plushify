import { useEffect, useId, useMemo, useReducer, useState, type ComponentType } from 'react'
type PreviewComponent = typeof import('../../App').Preview
import { Link } from 'react-router-dom'
import { MarkingsEditor } from '@lab-marking/markings/MarkingsEditor'
import { MarkingsWorkspace } from '@lab-marking/markings/MarkingsWorkspace'
import { bringToFront, createMarkingAsset, createMarkingFamily, updateMarking, withSymmetry } from '@lab-marking/markings/markingActions'
import { bakeDecorationCanvas, loadDecorationImages } from '@lab-marking/markings/decorationBake'
import { buildUvMapGeometry } from '@lab-marking/geometry/uvMap'
import { getProject, listProjects } from '../../persistence/database'
import { executeDocumentCommand, type DocumentCommand } from '../../hooks/useDocumentSession'
import { fixtureNames, fixtureSource, type LabSource } from '../lab/labFixtures'
import type { DecorationStroke } from '@lab-marking/types/project'
import type { StudioDocument } from '../../types/project'

type Action = { type: 'load'; document: StudioDocument } | DocumentCommand

export function LabMarkingPage() {
  const [sources, setSources] = useState<LabSource[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [doc, dispatch] = useReducer((current: StudioDocument | undefined, action: Action) =>
    action.type === 'load' ? action.document : current ? executeDocumentCommand(current, action) : current, undefined)
  const [selected, setSelected] = useState<string>()
  const [error, setError] = useState('')
  // Static import would cycle (App imports this page); dynamic resolves after App is loaded.
  const [Preview, setPreview] = useState<PreviewComponent>()

  useEffect(() => {
    let cancelled = false
    import('../../App').then((module) => { if (!cancelled) setPreview(() => module.Preview) })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    let cancelled = false
    Promise.all([fixtureNames(), listProjects().catch(() => [])])
      .then(([fixtures, saved]) => {
        if (cancelled) return
        const rows: LabSource[] = [
          ...fixtures.map(fixtureSource),
          ...saved.map((project) => ({
            id: project.id, name: project.name, group: 'Saved' as const,
            load: async () => {
              const loaded = await getProject(project.id)
              if (!loaded) throw new Error('No longer saved in this browser.')
              return loaded
            },
          })),
        ]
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
    setSelected(undefined)
    source.load()
      .then((loaded) => { if (!cancelled) dispatch({ type: 'load', document: loaded }) })
      .catch((reason) => { if (!cancelled) setError(reason instanceof Error ? reason.message : 'Could not load that document.') })
    return () => { cancelled = true }
  }, [sources, selectedId])

  return <main className="workspace lab lab-marking">
    <header className="lab-head">
      <Link className="lab-back" to="/">← Projects</Link>
      <h1>Marking lab</h1>
      <label>Document <select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
        {(['test_file', 'Saved'] as const).map((group) => {
          const rows = sources.filter((source) => source.group === group)
          return rows.length ? <optgroup key={group} label={group === 'test_file' ? 'test_file (.riverify)' : 'Saved projects'}>
            {rows.map((source) => <option key={source.id} value={source.id}>{source.name}</option>)}
          </optgroup> : null
        })}
      </select></label>
    </header>
    {error && <div className="error" role="alert">{error}</div>}
    {!doc ? <p className="lab-empty">Loading document…</p> : <LabMarkingWorkspace doc={doc} dispatch={dispatch} selected={selected} setSelected={setSelected} Preview={Preview} />}
    <p className="lab-note">Live lab — edits stay in memory, nothing is saved. Source: <code>lab-marking/src</code>.</p>
  </main>
}

type Dispatch = (action: Action) => void

function LabMarkingWorkspace({ doc, dispatch, selected, setSelected, Preview }: { doc: StudioDocument; dispatch: Dispatch; selected?: string; setSelected: (id?: string) => void; Preview?: ComponentType<Parameters<PreviewComponent>[0]> }) {
  const assets = doc.decorationLayer?.assets ?? []
  const elements = doc.decorationLayer?.elements ?? []
  const pattern = doc.pieceSet?.pieces ?? []
  const replace = (nextAssets: typeof assets, nextElements: typeof elements) => dispatch({ type: 'replace-decoration', assets: nextAssets, elements: nextElements })
  const change = (id: string, changes: Partial<(typeof elements)[number]>) => {
    const before = elements
    const after = updateMarking(before, id, changes)
    replace(assets, withSymmetry(before, after, pattern, id))
  }
  const select = (id?: string) => {
    setSelected(id)
    if (id) replace(assets, bringToFront(elements, id))
  }
  const [strokes, setStrokes] = useState<DecorationStroke[]>([])
  const [selectedStroke, setSelectedStroke] = useState<string>()
  const [drawMode, setDrawMode] = useState(false)
  const [penSize, setPenSize] = useState(30)
  const [penColor, setPenColor] = useState('#000000')
  const [strokeShowInPattern, setStrokeShowInPattern] = useState(true)
  const [strokeShowIn3D, setStrokeShowIn3D] = useState(true)
  const remove = (id: string) => replace(assets, elements.filter((element) => element.id !== id))
  const inkProps = {
    strokes, selectedStrokeId: selectedStroke, drawMode, penSize, penColor,
    strokeShowInPattern, strokeShowIn3D,
    onDrawMode: setDrawMode, onPenSize: setPenSize, onPenColor: setPenColor,
    onStrokeShowInPattern: setStrokeShowInPattern, onStrokeShowIn3D: setStrokeShowIn3D,
    onClearStrokes: () => { setStrokes([]); setSelectedStroke(undefined) },
    onSelectStroke: setSelectedStroke,
  }
  const model = doc.sourceMesh!.model
  const uvLayout = useMemo(() => buildUvMapGeometry(model, pattern), [model, pattern])
  const [canvas3D, setCanvas3D] = useState<HTMLCanvasElement>()
  const [canvasPattern, setCanvasPattern] = useState<HTMLCanvasElement>()
  useEffect(() => {
    let cancelled = false
    void loadDecorationImages(assets).then((images) => {
      if (cancelled) return
      setCanvas3D(bakeDecorationCanvas(assets, elements, strokes, 2048, { images }))
      setCanvasPattern(bakeDecorationCanvas(assets, elements, strokes, 2048, { mode: 'pattern', viewBox: uvLayout.viewBox, flipY: uvLayout.flipY, images }))
    })
    return () => { cancelled = true }
  }, [assets, elements, strokes, uvLayout])
  const printImage = useMemo(() => canvasPattern?.toDataURL('image/png'), [canvasPattern])
  const printClipPrefix = useId().replace(/:/g, '')

  return <div className="lab-cut">
    <aside className="lab-inspector">
      <MarkingsEditor
        assets={assets}
        markings={elements}
        pattern={pattern}
        selectedId={selected}
        onUpload={async (file) => replace([...assets, await createMarkingAsset(file)], elements)}
        onInsert={(assetId, pieceId) => replace(assets, [...elements, ...createMarkingFamily(assetId, pattern, pieceId)])}
        onRemoveAsset={(assetId) => replace(assets.filter((asset) => asset.id !== assetId), elements.filter((element) => element.assetId !== assetId))}
        onSelect={select}
        onChange={change}
        onRemove={remove}
        {...inkProps}
      />
    </aside>
    <div className="lab-stage-stack">
    <div className="lab-stage">
      {Preview ? <div className="lab-pane lab-pane-3d">
        <span className="lab-pane-label">3D model — artwork preview</span>
        <Preview model={model} pattern={pattern} fabrics={doc.materialPlan?.fabrics} markingAssets={assets} markings={elements} markingCanvas={canvas3D} enablePan hint="3D preview of the baked artwork; drag empty space to pan" />
      </div> : <div className="lab-pane lab-pane-3d"><span className="lab-pane-label">Loading 3D preview…</span></div>}
      <div className="lab-pane lab-pane-uv">
        <span className="lab-pane-label">2D piece map</span>
        <MarkingsWorkspace
          model={doc.sourceMesh!.model}
          pieces={pattern}
          assets={assets}
          elements={elements}
          selectedId={selected}
          placing={false}
          onPlace={() => undefined}
          onSelect={select}
          onChange={change}
          onRemove={remove}
          onStroke={(stroke) => { setStrokes((current) => [...current, { ...stroke, showInPattern: strokeShowInPattern, showIn3D: strokeShowIn3D }]); setSelectedStroke(stroke.id) }}
          onRemoveStroke={(id) => { setStrokes((current) => current.filter((stroke) => stroke.id !== id)); setSelectedStroke(undefined) }}
          {...inkProps}
        />
      </div>
    </div>
    <details className="lab-print-preview">
      <summary>Baked print preview (lab)</summary>
      {printImage && <div className="lab-print-grid">{uvLayout.pieces.map((piece) => {
        const [x, y, w, h] = piece.viewBox.split(' ').map(Number)
        const clipId = `${printClipPrefix}-${piece.id}`
        return <svg key={piece.id} viewBox={piece.viewBox} role="img" aria-label={`Baked print ${piece.name}`}>
          <defs><clipPath id={clipId}><path d={piece.path} /></clipPath></defs>
          <path d={piece.path} className="lab-print-cut" />
          <image href={printImage} x={x} y={y} width={w} height={h} clipPath={`url(#${clipId})`} preserveAspectRatio="none" />
        </svg>
      })}</div>}
    </details>
    </div>
  </div>
}
