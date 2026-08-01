import type { PatternPiece, ProjectModel } from '../../types/project'
import { downloadCurrentObj } from '../../geometry/objExport'

interface Props {
  documentName: string
  model: ProjectModel
  pieces: PatternPiece[]
  savedEdges: string[]
  draft: string[]
  canUndo: boolean
  canRedo: boolean
  applying: boolean
  mirrorEnabled: boolean
  unmatchedMirrorEdges: number
  pathStarted: boolean
  pathStatus?: string
  error?: string
  onUndo: () => void
  onRedo: () => void
  onReset: () => void
  onApply: () => void
  onToggleMirror: () => void
  onCancelPath: () => void
}

export function SeamEditor({ documentName, model, pieces, savedEdges, draft, canUndo, canRedo, applying, mirrorEnabled, unmatchedMirrorEdges, pathStarted, pathStatus, error, onUndo, onRedo, onReset, onApply, onToggleMirror, onCancelPath }: Props) {
  const changed = draft.join('|') !== savedEdges.join('|')
  return <div className="seam-editor">
    <div className="seam-tools">
      <button className={mirrorEnabled ? 'mirror active' : 'mirror'} type="button" aria-pressed={mirrorEnabled} onClick={onToggleMirror}><span>Mirror X</span><small>{mirrorEnabled ? 'Linked editing on' : 'Edit both sides'}</small></button>
    </div>
    <div className={`path-tool-status${pathStarted ? ' active' : ''}`}><span>{pathStatus ?? (pathStarted ? 'Choose the destination vertex.' : 'Choose the first vertex.')}</span>{pathStarted && <button type="button" onClick={onCancelPath}>Cancel</button>}</div>
    {mirrorEnabled && <p className={unmatchedMirrorEdges ? 'mirror-status warning' : 'mirror-status'}>{unmatchedMirrorEdges ? `${unmatchedMirrorEdges} mesh edge${unmatchedMirrorEdges === 1 ? '' : 's'} lack reliable mirror partners. They will edit alone.` : 'Every mesh edge has a reliable mirror partner.'}</p>}
    <div className="seam-history"><button type="button" aria-label="Undo" title="Undo" disabled={!canUndo || applying} onClick={onUndo}><HistoryIcon direction="undo" /></button><button type="button" aria-label="Redo" title="Redo" disabled={!canRedo || applying} onClick={onRedo}><HistoryIcon direction="redo" /></button><button type="button" aria-label="Reset seams" title="Reset seams" disabled={!changed || applying} onClick={onReset}><ResetIcon /></button></div>
    {error && <div className="error" role="alert">{error}</div>}
    <button className="primary seam-apply" disabled={!changed || applying} onClick={onApply}>{applying ? 'Calculating pattern...' : 'Calculate pattern'} <span>→</span></button>
    <button className="seam-export" type="button" onClick={() => downloadCurrentObj(documentName, model, pieces)}>Export OBJ <span>.obj</span></button>
  </div>
}

function HistoryIcon({ direction }: { direction: 'undo' | 'redo' }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={direction === 'undo' ? 'M9 7 4 12l5 5M5 12h8a6 6 0 0 1 6 6' : 'm15 7 5 5-5 5m4-5h-8a6 6 0 0 0-6 6'} /></svg>
}

function ResetIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8v5h5M5.6 16a8 8 0 1 0 .3-8.4L4 10" /></svg>
}