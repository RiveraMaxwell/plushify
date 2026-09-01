import type { ProcessedObj } from '../../geometry/obj'
import type { ImportDraft, ImportTool } from '../../types/project'

const TOOLS: Array<{ id: ImportTool; label: string }> = [
  { id: 'diagnostics', label: 'Diagnostics' },
  { id: 'metadata', label: 'Piece families & metadata' },
]

interface PreparationPanelProps {
  draft?: ImportDraft
  result?: ProcessedObj
  processing: boolean
  error: string
  onChooseFile: (file?: File) => void
  onChange: (changes: Partial<ImportDraft>) => void
  onCreate: () => void
  onRetry: () => void
}

export function PreparationPanel({ draft, result, processing, error, onChooseFile, onChange, onCreate, onRetry }: PreparationPanelProps) {
  const score = result?.diagnostics.stretch.score ?? 0
  const scoreState = score < .2 ? 'pass' : score < 1 ? 'warning' : 'fail'
  const uniquePieces = result?.pieces.filter((piece) => (piece.templateId ?? piece.id) === piece.id).length ?? 0
  const repeatedPieces = (result?.pieces.length ?? 0) - uniquePieces
  const activeTool = draft?.activeTool === 'cut-graph' || draft?.activeTool === 'piece-families' || draft?.activeTool === 'coordinate-frame' ? 'metadata' : draft?.activeTool
  const activeIndex = TOOLS.findIndex((tool) => tool.id === activeTool)
  const canGoBack = activeIndex > 0
  const canGoNext = activeIndex >= 0 && activeIndex < TOOLS.length - 1
  const goTo = (index: number) => onChange({ activeTool: TOOLS[index].id })
  return <section className="import-panel"><h2>{draft?.projectName ?? (processing ? 'Saving draft...' : 'Choose your model')}</h2>
    {!draft && <><p className="support">Choose a UV-mapped Wavefront OBJ. A resumable local draft is created immediately.</p><label className="dropzone" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); onChooseFile(event.dataTransfer.files[0]) }}><input type="file" accept=".obj" disabled={processing} onChange={(event) => onChooseFile(event.target.files?.[0])} /><span className="drop-icon">{processing ? '...' : 'OBJ'}</span><strong>Drop or select an .obj file</strong><small>Private · local · processed off-thread</small></label></>}
    {error && <div className="error" role="alert">{error}</div>}
    {draft?.error && <div className="error" role="alert">{draft.error} <button type="button" disabled={processing} onClick={onRetry}>Retry analysis</button></div>}
    {draft && result && <><nav className="wizard-progress" aria-label="Preparation tools">{TOOLS.map((tool, index) => <button key={tool.id} className={activeTool === tool.id ? 'active' : ''} onClick={() => onChange({ activeTool: tool.id })}><b>{index + 1}</b><span>{tool.label}</span></button>)}</nav>
      {activeTool === 'diagnostics' && <Diagnostics result={result} score={score} scoreState={scoreState} />}
      {activeTool === 'metadata' && <><p className="support">Equivalent pieces are reversible suggestions, never a prerequisite for document creation.</p><div className="piece-summary"><div><strong>{result.pieces.length}</strong><span>physical pieces</span></div><i>→</i><div><strong>{draft.usePieceFamilies ? uniquePieces : result.pieces.length}</strong><span>templates</span></div></div><label className="reduction-toggle"><input type="checkbox" checked={draft.usePieceFamilies} onChange={(event) => onChange({ usePieceFamilies: event.target.checked })} /><span><b>Use suggested template families</b><small>{repeatedPieces ? `${repeatedPieces} possible matches; change this choice at any time before conversion` : 'No equivalent pieces detected'}</small></span></label><label className="project-name"><span>Document name</span><input value={draft.projectName} onChange={(event) => onChange({ projectName: event.target.value })} /></label><button className="primary create-button" onClick={onCreate}>Create working document <span>→</span></button></>}
      <div className="wizard-actions"><button className="primary create-button" type="button" disabled={!canGoBack} onClick={() => goTo(activeIndex - 1)}>← Back</button><button className="primary create-button" type="button" disabled={!canGoNext} onClick={() => goTo(activeIndex + 1)}>Next <span>→</span></button></div>
    </>}
  </section>
}

function Diagnostics({ result, score, scoreState }: { result: ProcessedObj; score: number; scoreState: 'pass' | 'warning' | 'fail' }) {
  return <><p className="support">Findings are evidence for preparation decisions, not gates in a fixed sequence.</p><div className="criteria-list"><Criterion state="pass" title="Geometry loaded" detail={`${result.model.vertices.length.toLocaleString()} vertices`} /><Criterion state="pass" title="UV coordinates" detail={`${result.model.uvs.length.toLocaleString()} coordinates`} /><Criterion state={result.diagnostics.objectCount === 1 && result.diagnostics.groupCount <= 1 ? 'pass' : 'warning'} title="Mesh structure" detail={`${result.diagnostics.objectCount} objects · ${result.diagnostics.groupCount} groups`} /><Criterion state={scoreState} title="Surface distortion" detail={`Score ${Number.isFinite(score) ? score.toPrecision(3) : 'invalid'}`} /></div></>
}

function Criterion({ state, title, detail }: { state: 'pass' | 'warning' | 'fail'; title: string; detail: string }) {
  return <div className={`criterion ${state}`}><i>{state === 'pass' ? '✓' : state === 'warning' ? '!' : '×'}</i><span><b>{title}</b><small>{detail}</small></span></div>
}
