import type { ComponentType } from 'react'
import type { ProcessedObj } from '../../geometry/obj'
import type { ImportDraft, ProjectModel } from '../../types/project'

type StandRotation = [number, number, number, number]
type PreviewProps = { model?: ProjectModel; hideCameraPanel?: boolean; standRotation?: StandRotation }

interface PreparationPanelProps {
  draft?: ImportDraft
  result?: ProcessedObj
  processing: boolean
  error: string
  onChooseFile: (file?: File) => void
  onChange: (changes: Partial<ImportDraft>) => void
  onCreate: () => void
  onRetry: () => void
  PreviewComponent: ComponentType<PreviewProps>
  standRotation?: StandRotation
}

export function PreparationPanel({ draft, result, processing, error, onChooseFile, onChange, onCreate, onRetry, PreviewComponent, standRotation }: PreparationPanelProps) {
  const messages = <>
    {error && <div className="error" role="alert">{error}</div>}
    {draft?.error && <div className="error" role="alert">{draft.error} <button type="button" disabled={processing} onClick={onRetry}>Retry analysis</button></div>}
  </>

  if (!draft || !result) return <section className="import-panel"><h2>{processing ? 'Reading file...' : 'Select a file'}</h2>
    <label className="dropzone" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); onChooseFile(event.dataTransfer.files[0]) }}><input type="file" accept=".obj" disabled={processing} onChange={(event) => onChooseFile(event.target.files?.[0])} /><span className="drop-icon">{processing ? '...' : 'OBJ'}</span><strong>Drop or select an .obj file</strong></label>
    {messages}
  </section>

  const score = result.diagnostics.stretch.score
  const uniquePieces = result.pieces.filter((piece) => (piece.templateId ?? piece.id) === piece.id).length
  const repeatedPieces = result.pieces.length - uniquePieces
  return <div className="import-review-content preparation-review">
    <header className="import-review-header"><h2>{draft.projectName || 'Untitled model'}</h2><p className="support import-file-name">{draft.sourceName}</p></header>
    {messages}
    <div className="import-preview-grid one"><PreviewComponent model={result.model} hideCameraPanel standRotation={standRotation} /></div>
    <div className="criteria-list"><Criterion state="pass" title="Geometry loaded" detail={`${result.model.vertices.length.toLocaleString()} vertices`} /><Criterion state="pass" title="UV coordinates" detail={`${result.model.uvs.length.toLocaleString()} coordinates`} /><Criterion state={result.diagnostics.objectCount === 1 && result.diagnostics.groupCount <= 1 ? 'pass' : 'warning'} title="Mesh structure" detail={`${result.diagnostics.objectCount} objects · ${result.diagnostics.groupCount} groups`} /><Criterion state={score < .2 ? 'pass' : score < 1 ? 'warning' : 'fail'} title="Surface distortion" detail={`Score ${Number.isFinite(score) ? score.toPrecision(3) : 'invalid'}`} /></div>
    <div className="piece-summary"><div><strong>{result.pieces.length}</strong><span>physical pieces</span></div><i>→</i><div><strong>{draft.usePieceFamilies ? uniquePieces : result.pieces.length}</strong><span>templates</span></div></div>
    <label className="reduction-toggle"><input type="checkbox" checked={draft.usePieceFamilies} onChange={(event) => onChange({ usePieceFamilies: event.target.checked })} /><span><b>Use suggested template families</b><small>{repeatedPieces ? `${repeatedPieces} possible matches` : 'No equivalent pieces detected'}</small></span></label>
    <label className="project-name"><span>Document name</span><input value={draft.projectName} onChange={(event) => onChange({ projectName: event.target.value })} /></label>
    <button className="primary create-button" type="button" onClick={onCreate}>Create working document <span>→</span></button>
  </div>
}

function Criterion({ state, title, detail }: { state: 'pass' | 'warning' | 'fail'; title: string; detail: string }) {
  return <div className={`criterion ${state}`}><i>{state === 'pass' ? '✓' : state === 'warning' ? '!' : '×'}</i><span><b>{title}</b><small>{detail}</small></span></div>
}
