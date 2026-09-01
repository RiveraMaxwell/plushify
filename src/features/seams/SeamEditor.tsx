import type { PatternPiece, ProjectModel } from '../../types/project'
import { downloadCurrentObj } from '../../geometry/objExport'

interface Props {
  documentName: string
  model: ProjectModel
  pieces: PatternPiece[]
  savedEdges: string[]
  draft: string[]
  changed?: boolean
  canUndo: boolean
  canRedo: boolean
  applying: boolean
  error?: string
  playAnimation: boolean
  knifeEnabled?: boolean
  autoSeam?: boolean
  onUndo: () => void
  onRedo: () => void
  onReset: () => void
  onApply: () => void
  onTogglePlayAnimation: () => void
  onToggleKnife?: () => void
  onToggleAutoSeam?: (checked: boolean) => void
}

export function SeamEditor({ documentName, model, pieces, savedEdges, draft, changed: changedOverride, canUndo, canRedo, applying, error, playAnimation, knifeEnabled, autoSeam, onUndo, onRedo, onReset, onApply, onTogglePlayAnimation, onToggleKnife, onToggleAutoSeam }: Props) {
  const changed = changedOverride ?? draft.join('|') !== savedEdges.join('|')
  return <div className="seam-editor">
    <div className="mode-switch" role="group" aria-label="Cut mode">
      <button className={knifeEnabled ? '' : 'active'} type="button" aria-label="Vertex mode" title="Vertex mode" aria-pressed={!knifeEnabled} onClick={() => { if (knifeEnabled) onToggleKnife?.() }}><VertexIcon /></button>
      <button className={knifeEnabled ? 'active' : ''} type="button" aria-label="Knife mode" title="Knife mode" aria-pressed={Boolean(knifeEnabled)} onClick={() => { if (!knifeEnabled) onToggleKnife?.() }}><KnifeIcon /></button>
    </div>
    {knifeEnabled && <label className="check knife-auto-seam"><input type="checkbox" checked={Boolean(autoSeam)} onChange={(event) => onToggleAutoSeam?.(event.target.checked)} />Auto-seam</label>}
    <div className="seam-history"><button type="button" aria-label="Undo" title="Undo" disabled={!canUndo || applying} onClick={onUndo}><HistoryIcon direction="undo" /></button><button type="button" aria-label="Redo" title="Redo" disabled={!canRedo || applying} onClick={onRedo}><HistoryIcon direction="redo" /></button><button type="button" aria-label="Reset seams" title="Reset seams" disabled={!changed || applying} onClick={onReset}><ResetIcon /></button></div>
    {error && <div className="error" role="alert">{error}</div>}
    <button className="primary seam-apply" disabled={!changed || applying} onClick={onApply}>{applying ? 'Calculating pattern...' : 'Calculate pattern'} <span>→</span></button>
    <label className="check seam-play-animation"><input type="checkbox" checked={playAnimation} onChange={onTogglePlayAnimation} />Play animation</label>
    <button className="seam-export" type="button" onClick={() => downloadCurrentObj(documentName, model, pieces)}>Export OBJ <span>.obj</span></button>
  </div>
}

function VertexIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="18.5" r="2.3" /><circle cx="12" cy="7.5" r="2.3" /><circle cx="18.5" cy="15.5" r="2.3" /><path d="M7 16.8l3.6-7.4M13.8 9l3.4 4.9" /></svg>
}

function KnifeIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.8 4.2a2.2 2.2 0 0 0-3.1 0L8 12.9V17h4.1l7.7-7.7a2.2 2.2 0 0 0 0-3.1z" /><path d="M4 20l4-3" /></svg>
}

function HistoryIcon({ direction }: { direction: 'undo' | 'redo' }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={direction === 'undo' ? 'M9 7 4 12l5 5M5 12h8a6 6 0 0 1 6 6' : 'm15 7 5 5-5 5m4-5h-8a6 6 0 0 0-6 6'} /></svg>
}

function ResetIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8v5h5M5.6 16a8 8 0 1 0 .3-8.4L4 10" /></svg>
}