import { useId, useMemo } from 'react'
import type { PatternPiece, ProjectModel } from '../../types/project'
import { buildUvMapGeometry } from '../../geometry/uvMap'
import { MapViewport } from './MapViewport'

interface PatternWorkspaceProps {
  model: ProjectModel
  pieces: PatternPiece[]
  selectedPieceId?: number
  onSelect?: (pieceId: number) => void
  showLabels?: boolean
  showControls?: boolean
  presentation?: 'pattern' | 'seams'
}

export function PatternWorkspace({ model, pieces, selectedPieceId, onSelect, presentation = 'pattern', showLabels = presentation !== 'seams', showControls = true }: PatternWorkspaceProps) {
  const layout = useMemo(() => buildUvMapGeometry(model, pieces), [model, pieces])
  const clipPrefix = useId().replace(/:/g, '')
  return <MapViewport className={presentation === 'seams' ? 'seam-pattern-workspace' : ''} showControls={showControls}>
    <svg viewBox={layout.viewBox} role="img" aria-label="Two-dimensional sewing pattern pieces">
      {showLabels && <defs>{layout.pieces.map((piece) => <clipPath id={`${clipPrefix}-piece-${piece.id}`} key={piece.id}><path d={piece.path} /></clipPath>)}</defs>}
      {layout.pieces.map((piece) => <path key={`piece-${piece.id}`} d={piece.path} data-piece-group={piece.id} className={`${piece.id === selectedPieceId ? 'pattern-face selected' : 'pattern-face'} piece-group-${piece.id}`} onClick={() => onSelect?.(piece.id)} />)}
      {layout.pieces.map((piece) => piece.seamPath && <path key={`seams-${piece.id}`} d={piece.seamPath} className={piece.id === selectedPieceId ? 'seam selected' : 'seam'} onClick={() => onSelect?.(piece.id)} />)}
      {showLabels && layout.pieces.map((piece) => <text key={piece.id} x={piece.center[0]} y={piece.center[1]} fontSize={piece.labelFontSize} clipPath={`url(#${clipPrefix}-piece-${piece.id})`} data-piece-group={piece.id} className={piece.id === selectedPieceId ? 'piece-label selected' : 'piece-label'}><tspan x={piece.center[0]} dy="-.2em">{piece.name}</tspan><tspan x={piece.center[0]} dy="1.15em">#{piece.displayId}</tspan></text>)}
    </svg>
  </MapViewport>
}