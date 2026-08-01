import { useEffect, useMemo, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { representativePieceId, type DecorationAsset, type DecorationElement, type PatternPiece, type ProjectModel, type Vec2 } from '../../types/project'
import { buildUvMapGeometry } from '../../geometry/uvMap'
import { MapViewport } from '../pattern/MapViewport'

interface Props { model: ProjectModel; pieces: PatternPiece[]; assets: DecorationAsset[]; elements: DecorationElement[]; selectedId?: string; placing: boolean; onPlace: (pieceId: number, uv: Vec2) => void; onSelect: (id?: string) => void; onChange: (id: string, changes: Partial<DecorationElement>) => void; onRemove: (id: string) => void }
type Drag = { id: string; mode: 'move' | 'transform'; start: Vec2; marking: DecorationElement }

export function MarkingsWorkspace({ model, pieces, assets, elements, selectedId, placing, onPlace, onSelect, onChange, onRemove }: Props) {
  const svgRef = useRef<SVGSVGElement>(null), dragRef = useRef<Drag | undefined>(undefined)
  const layout = useMemo(() => buildUvMapGeometry(model, pieces), [model, pieces])
  useEffect(() => { const listener = (event: KeyboardEvent) => { if (selectedId && (event.key === 'Delete' || event.key === 'Backspace') && !(event.target instanceof HTMLInputElement)) { event.preventDefault(); onRemove(selectedId) } }; window.addEventListener('keydown', listener); return () => window.removeEventListener('keydown', listener) }, [onRemove, selectedId])
  function uvPoint(event: { clientX: number; clientY: number }): Vec2 | undefined { const matrix = svgRef.current?.getScreenCTM(); if (!matrix) return; const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()); return [point.x, layout.flipY - point.y] }
  function place(event: ReactPointerEvent<SVGPathElement>, pieceId: number) { event.stopPropagation(); const position = uvPoint(event); if (placing && position) onPlace(representativePieceId(pieces, pieceId), position) }
  function start(event: ReactPointerEvent<SVGGElement>, marking: DecorationElement, mode: Drag['mode']) { event.stopPropagation(); const point = uvPoint(event); if (!point) return; event.currentTarget.setPointerCapture(event.pointerId); dragRef.current = { id: marking.id, mode, start: point, marking }; onSelect(marking.id) }
  function move(event: ReactPointerEvent<SVGGElement>) {
    const drag = dragRef.current, point = uvPoint(event); if (!drag || !point) return
    if (drag.mode === 'move') onChange(drag.id, { position: [drag.marking.position[0] + point[0] - drag.start[0], drag.marking.position[1] + point[1] - drag.start[1]] })
    else { const a0 = Math.atan2(drag.start[1] - drag.marking.position[1], drag.start[0] - drag.marking.position[0]), a1 = Math.atan2(point[1] - drag.marking.position[1], point[0] - drag.marking.position[0]); const d0 = Math.hypot(drag.start[0] - drag.marking.position[0], drag.start[1] - drag.marking.position[1]), d1 = Math.hypot(point[0] - drag.marking.position[0], point[1] - drag.marking.position[1]); onChange(drag.id, { scale: Math.max(.05, drag.marking.scale * d1 / Math.max(d0, .001)), rotation: drag.marking.rotation + (a1 - a0) * 180 / Math.PI }) }
  }
  return <MapViewport className={placing ? 'markings-workspace placing' : 'markings-workspace'} title="UV artwork map" hint={placing ? 'Click inside a piece to place' : 'Drag image · corner transforms · double-click mirrors'} legend={<><span><i className="legend-marking" /> Printed artwork</span><span><i className="legend-selected-marking" /> Transform handle</span></>}><svg ref={svgRef} viewBox={layout.viewBox} aria-label="Pattern marking placement map" onPointerUp={() => { dragRef.current = undefined }} onPointerCancel={() => { dragRef.current = undefined }} onClick={(event) => { if (event.target === event.currentTarget) onSelect(undefined) }}>
    {layout.pieces.map((piece) => <path key={piece.id} d={piece.path} className="pattern-face" onPointerDown={(event) => place(event, piece.id)} />)}
    {layout.pieces.map((piece) => piece.seamPath && <path key={`seams-${piece.id}`} d={piece.seamPath} className="seam marking-seam" />)}
    {elements.map((marking) => { const asset = assets.find((candidate) => candidate.id === marking.assetId); return asset ? <MarkingImage key={marking.id} marking={marking} asset={asset} selected={marking.id === selectedId} point={layout.point(marking.position)} onStart={start} onMove={move} onMirror={() => onChange(marking.id, { mirrored: !marking.mirrored })} /> : null })}
  </svg></MapViewport>
}

function MarkingImage({ marking, asset, selected, point, onStart, onMove, onMirror }: { marking: DecorationElement; asset: DecorationAsset; selected: boolean; point: Vec2; onStart: (event: ReactPointerEvent<SVGGElement>, marking: DecorationElement, mode: Drag['mode']) => void; onMove: (event: ReactPointerEvent<SVGGElement>) => void; onMirror: () => void }) {
  const width = asset.width * marking.scale, height = asset.height * marking.scale
  return <g className={selected ? 'map-marking selected' : 'map-marking'} transform={`translate(${point[0]} ${point[1]}) rotate(${-marking.rotation}) scale(${marking.mirrored ? -1 : 1} 1)`} onPointerDown={(event) => onStart(event, marking, 'move')} onPointerMove={onMove} onDoubleClick={(event) => { event.stopPropagation(); onMirror() }}><image href={asset.image} x={-width / 2} y={-height / 2} width={width} height={height} preserveAspectRatio="none" />{selected && <><rect className="marking-bounds" x={-width / 2} y={-height / 2} width={width} height={height} /><circle className="marking-handle" cx={width / 2} cy={height / 2} r={Math.max(Math.min(width, height) * .1, .009)} onPointerDown={(event) => onStart(event, marking, 'transform')} /></>}</g>
}