import type { ComponentType, ReactNode } from 'react'
import type { FabricColor, PatternPiece, ProjectModel, Vec3 } from '../../../types/project'
import { ModelSnapshot } from '../../preview/ModelSnapshot'

interface DocumentInspectorProps {
  documentName: string
  editingName: boolean
  nameDraft: string
  importNotice?: string
  overview: ReactNode
  onNameDraftChange: (name: string) => void
  onBeginRename: () => void
  onSaveName: () => void
  onCancelRename: () => void
  onOpenExport: () => void
  /** CLOUD-SAVES: optional cloud panel, rendered under "Export project". Delete with app/src/cloud/. */
  cloud?: ReactNode
  history?: {
    snapshots: Array<{ id: string; capturedAt: string; reason: 'auto' | 'manual' }>
    busy: boolean
    onCapture: () => void
    onRestore: (id: string) => void
    onRemove: (id: string) => void
  }
}

export function DocumentToolInspector({ documentName, editingName, nameDraft, importNotice, overview, onNameDraftChange, onBeginRename, onSaveName, onCancelRename, onOpenExport, cloud, history }: DocumentInspectorProps) {
  return <div className="editor-info-content">{editingName
    ? <input className="project-title-input" aria-label="Project name" autoFocus value={nameDraft} onChange={(event) => onNameDraftChange(event.target.value)} onBlur={onSaveName} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); if (event.key === 'Escape') onCancelRename() }} />
    : <button className="project-title-button" type="button" title="Click to rename project" onClick={onBeginRename}>{documentName}</button>}
    {importNotice && <div className="import-notice">{importNotice}</div>}
    {overview}
    <button className="project-export" type="button" onClick={onOpenExport}>Export project <span>.riverify</span></button>
    {cloud}
    {history && <section className="document-history">
      <h3>History</h3>
      <button type="button" className="history-checkpoint" disabled={history.busy} onClick={history.onCapture}>Save checkpoint</button>
      {history.snapshots.length === 0
        ? <p className="support">Auto checkpoints appear here as you work; you can also save one now.</p>
        : <ul className="history-list">{history.snapshots.map((entry) => (
          <li key={entry.id}>
            <span>{new Date(entry.capturedAt).toLocaleString()}</span>
            <small>{entry.reason === 'auto' ? 'auto' : 'checkpoint'}</small>
            <button type="button" className="history-restore" disabled={history.busy} onClick={() => history.onRestore(entry.id)}>Restore</button>
            <button type="button" className="history-delete" aria-label="Delete this snapshot" disabled={history.busy} onClick={() => history.onRemove(entry.id)}>×</button>
          </li>
        ))}</ul>}
    </section>}
  </div>
}

interface DocumentPreviewProps {
  model: ProjectModel
  pattern: PatternPiece[]
  fabrics: FabricColor[]
  continuousRotate?: boolean
  hideCameraPanel?: boolean
  onReady: () => void
}

export function DocumentToolViewport({ Preview, model, pieces, fabrics, previewOrientation, thumbnailSignature, onThumbnail, onReady }: { Preview: ComponentType<DocumentPreviewProps>; model: ProjectModel; pieces: PatternPiece[]; fabrics: FabricColor[]; previewOrientation?: { up: Vec3; front: Vec3 }; thumbnailSignature?: string; onThumbnail?: (thumbnail: string) => void; onReady: () => void }) {
  return <>
    <Preview onReady={onReady} model={model} pattern={pieces} fabrics={fabrics} continuousRotate hideCameraPanel />
    {onThumbnail && thumbnailSignature !== undefined && <ModelSnapshot key={thumbnailSignature} model={model} pattern={pieces} fabrics={fabrics} previewOrientation={previewOrientation} onCapture={onThumbnail} />}
  </>
}
