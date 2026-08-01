import { PatternWorkspace } from '../../pattern/PatternWorkspace'
import { SeamEditor } from '../../seams/SeamEditor'
import type { ComponentType } from 'react'
import type { ImportDiagnostics } from '../../../geometry/obj'
import type { FabricColor, PatternPiece, ProjectModel } from '../../../types/project'
import type { PieceFocusRequest } from './usePiecesToolController'

export function CutToolWorkspace({ model, pieces, selectedPieceId, onSelect }: { model: ProjectModel; pieces: PatternPiece[]; selectedPieceId: number; onSelect: (id: number) => void }) {
  return <PatternWorkspace model={model} pieces={pieces} selectedPieceId={selectedPieceId} onSelect={onSelect} presentation="seams" />
}

export function CutToolInspector({ documentName, model, pieces, savedEdges, draft, canUndo, canRedo, applying, mirrorEnabled, unmatchedMirrorEdges, pathStarted, pathStatus, error, onUndo, onRedo, onReset, onApply, onToggleMirror, onCancelPath }: { documentName: string; model: ProjectModel; pieces: PatternPiece[]; savedEdges: string[]; draft: string[]; canUndo: boolean; canRedo: boolean; applying: boolean; mirrorEnabled: boolean; unmatchedMirrorEdges: number; pathStarted: boolean; pathStatus?: string; error: string; onUndo: () => void; onRedo: () => void; onReset: () => void; onApply: () => void; onToggleMirror: () => void; onCancelPath: () => void }) {
  return <SeamEditor documentName={documentName} model={model} pieces={pieces} savedEdges={savedEdges} draft={draft} canUndo={canUndo} canRedo={canRedo} applying={applying} mirrorEnabled={mirrorEnabled} unmatchedMirrorEdges={unmatchedMirrorEdges} pathStarted={pathStarted} pathStatus={pathStatus} error={error} onUndo={onUndo} onRedo={onRedo} onReset={onReset} onApply={onApply} onToggleMirror={onToggleMirror} onCancelPath={onCancelPath} />
}

interface CutPreviewProps { model: ProjectModel; pattern: PatternPiece[]; fabrics: FabricColor[]; focusRequest?: PieceFocusRequest; stretchDiagnostics?: ImportDiagnostics['stretch']; seamEdges: string[]; pathStartVertex?: number; pathPreviewEdges?: string[]; pathPreviewRemove: boolean; neutralColor: string; enablePan: boolean; onChoosePathVertex: (vertexId: number) => void; onHoverPathVertex: (vertexId?: number) => void; hint: string; onReady: () => void }

export function CutToolViewport({ Preview, model, pieces, fabrics, focusRequest, stretchDiagnostics, seamEdges, pathStartVertex, pathPreviewEdges, pathPreviewRemove, onChoosePathVertex, onHoverPathVertex, onReady }: { Preview: ComponentType<CutPreviewProps>; model: ProjectModel; pieces: PatternPiece[]; fabrics: FabricColor[]; focusRequest?: PieceFocusRequest; stretchDiagnostics?: ImportDiagnostics['stretch']; seamEdges: string[]; pathStartVertex?: number; pathPreviewEdges?: string[]; pathPreviewRemove: boolean; onChoosePathVertex: (vertexId: number) => void; onHoverPathVertex: (vertexId?: number) => void; onReady: () => void }) {
  return <Preview model={model} pattern={pieces} fabrics={fabrics} focusRequest={focusRequest} stretchDiagnostics={stretchDiagnostics} seamEdges={seamEdges} pathStartVertex={pathStartVertex} pathPreviewEdges={pathPreviewEdges} pathPreviewRemove={pathPreviewRemove} neutralColor="#c9c9c9" enablePan onChoosePathVertex={onChoosePathVertex} onHoverPathVertex={onHoverPathVertex} hint={pathStartVertex === undefined ? 'Click a vertex to start a cut path' : 'Click another vertex to apply the previewed path'} onReady={onReady} />
}