import type { ProcessedObj } from '../../geometry/obj'
import type { ImportDraft, ImportTool, Vec3 } from '../../types/project'

const TOOLS: Array<{ id: ImportTool; label: string }> = [
  { id: 'diagnostics', label: 'Diagnostics' },
  { id: 'coordinate-frame', label: 'Coordinate frame' },
  { id: 'cut-graph', label: 'Cut graph' },
  { id: 'piece-families', label: 'Piece families' },
  { id: 'metadata', label: 'Metadata' },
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
  return <section className="import-panel"><h2>{draft?.projectName ?? (processing ? 'Saving draft...' : 'Choose your model')}</h2>
    {!draft && <><p className="support">Choose a UV-mapped Wavefront OBJ. A resumable local draft is created immediately.</p><label className="dropzone" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); onChooseFile(event.dataTransfer.files[0]) }}><input type="file" accept=".obj" disabled={processing} onChange={(event) => onChooseFile(event.target.files?.[0])} /><span className="drop-icon">{processing ? '...' : 'OBJ'}</span><strong>Drop or select an .obj file</strong><small>Private · local · processed off-thread</small></label></>}
    {error && <div className="error" role="alert">{error}</div>}
    {draft?.error && <div className="error" role="alert">{draft.error} <button type="button" disabled={processing} onClick={onRetry}>Retry analysis</button></div>}
    {draft && result && <><nav className="wizard-progress" aria-label="Preparation tools">{TOOLS.map((tool) => <button key={tool.id} className={draft.activeTool === tool.id ? 'active' : ''} onClick={() => onChange({ activeTool: tool.id })}><span>{tool.label}</span></button>)}</nav>
      {draft.activeTool === 'diagnostics' && <Diagnostics result={result} score={score} scoreState={scoreState} />}
      {draft.activeTool === 'coordinate-frame' && <CoordinateFrame draft={draft} onChange={onChange} />}
      {draft.activeTool === 'cut-graph' && <><p className="support">Boundary seams are a starting point. Continue into the cut workspace after creating the document.</p><strong>{result.model.faces.length.toLocaleString()} faces available for cut-graph authoring</strong></>}
      {draft.activeTool === 'piece-families' && <><p className="support">Equivalent pieces are reversible suggestions, never a prerequisite for document creation.</p><div className="piece-summary"><div><strong>{result.pieces.length}</strong><span>physical pieces</span></div><i>→</i><div><strong>{draft.usePieceFamilies ? uniquePieces : result.pieces.length}</strong><span>templates</span></div></div><label className="reduction-toggle"><input type="checkbox" checked={draft.usePieceFamilies} onChange={(event) => onChange({ usePieceFamilies: event.target.checked })} /><span><b>Use suggested template families</b><small>{repeatedPieces ? `${repeatedPieces} possible matches; change this choice at any time before conversion` : 'No equivalent pieces detected'}</small></span></label></>}
      {draft.activeTool === 'metadata' && <><label className="project-name"><span>Document name</span><input value={draft.projectName} onChange={(event) => onChange({ projectName: event.target.value })} /></label><button className="primary create-button" onClick={onCreate}>Create working document <span>→</span></button></>}
    </>}
  </section>
}

function Diagnostics({ result, score, scoreState }: { result: ProcessedObj; score: number; scoreState: 'pass' | 'warning' | 'fail' }) {
  return <><p className="support">Findings are evidence for preparation decisions, not gates in a fixed sequence.</p><div className="criteria-list"><Criterion state="pass" title="Geometry loaded" detail={`${result.model.vertices.length.toLocaleString()} vertices`} /><Criterion state="pass" title="UV coordinates" detail={`${result.model.uvs.length.toLocaleString()} coordinates`} /><Criterion state={result.diagnostics.objectCount === 1 && result.diagnostics.groupCount <= 1 ? 'pass' : 'warning'} title="Mesh structure" detail={`${result.diagnostics.objectCount} objects · ${result.diagnostics.groupCount} groups`} /><Criterion state={scoreState} title="Surface distortion" detail={`Score ${Number.isFinite(score) ? score.toPrecision(3) : 'invalid'}`} /></div></>
}

function CoordinateFrame({ draft, onChange }: { draft: ImportDraft; onChange: (changes: Partial<ImportDraft>) => void }) {
  const choices: Array<[string, Vec3, Vec3]> = [['Y up / Z front', [0,1,0], [0,0,1]], ['Z up / Y front', [0,0,1], [0,1,0]], ['Y up / X front', [0,1,0], [1,0,0]]]
  return <><p className="support">Define document directions explicitly without mutating imported geometry.</p><div className="orientation-grid">{choices.map(([label, up, front]) => <button key={label} onClick={() => onChange({ coordinateFrame: { up, front, scale: draft.coordinateFrame?.scale ?? 1 } })}>{label}</button>)}</div><p>{draft.coordinateFrame ? `Up [${draft.coordinateFrame.up.join(', ')}] · Front [${draft.coordinateFrame.front.join(', ')}]` : 'No coordinate frame selected yet.'}</p></>
}

function Criterion({ state, title, detail }: { state: 'pass' | 'warning' | 'fail'; title: string; detail: string }) {
  return <div className={`criterion ${state}`}><i>{state === 'pass' ? '✓' : state === 'warning' ? '!' : '×'}</i><span><b>{title}</b><small>{detail}</small></span></div>
}