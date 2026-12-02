import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { representativePieceId, type DecorationAsset, type DecorationElement, type DecorationStroke, type PatternPiece, type ProjectModel, type Vec2 } from '../types/project'
import { buildUvMapGeometry } from '../geometry/uvMap'
import { MapViewport } from '../pattern/MapViewport'

interface Props {
  model: ProjectModel; pieces: PatternPiece[]; assets: DecorationAsset[]; elements: DecorationElement[]; strokes: DecorationStroke[]
  selectedId?: string; selectedStrokeId?: string; placing: boolean
  drawMode?: boolean; penSize?: number; penColor?: string
  onPlace: (pieceId: number, uv: Vec2) => void
  onSelect: (id?: string) => void; onChange: (id: string, changes: Partial<DecorationElement>) => void; onRemove: (id: string) => void
  onStroke: (stroke: DecorationStroke) => void; onSelectStroke: (id?: string) => void; onRemoveStroke: (id: string) => void
  onClearStrokes: () => void
}
type Drag = { id: string; mode: 'move' | 'transform'; start: Vec2; marking: DecorationElement }
type Ink = { pieceId: number; points: Vec2[] }

export function MarkingsWorkspace({ model, pieces, assets, elements, strokes, selectedId, selectedStrokeId, placing, drawMode = false, penSize = 30, penColor = '#000000', onPlace, onSelect, onChange, onRemove, onStroke, onSelectStroke, onRemoveStroke }: Props) {
  const svgRef = useRef<SVGSVGElement>(null), dragRef = useRef<Drag | undefined>(undefined), inkRef = useRef<Ink | undefined>(undefined)
  const [inProgress, setInProgress] = useState<Ink | undefined>(undefined)
  const layout = useMemo(() => buildUvMapGeometry(model, pieces), [model, pieces])
  useEffect(() => { const listener = (event: KeyboardEvent) => {
    if (!(event.target instanceof HTMLInputElement) && (event.key === 'Delete' || event.key === 'Backspace')) {
      if (selectedStrokeId) { event.preventDefault(); onRemoveStroke(selectedStrokeId); return }
      if (selectedId) { event.preventDefault(); onRemove(selectedId) }
    }
  }; window.addEventListener('keydown', listener); return () => window.removeEventListener('keydown', listener) }, [onRemove, onRemoveStroke, selectedId, selectedStrokeId])
  function uvPoint(event: { clientX: number; clientY: number }): Vec2 | undefined {
    const matrix = typeof svgRef.current?.getScreenCTM === 'function' ? svgRef.current.getScreenCTM() : undefined
    if (matrix) { const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()); return [point.x, layout.flipY - point.y] }
    // jsdom has no SVG CTM; use viewBox coordinates directly so pointer logic stays testable.
    const [, , width, height] = layout.viewBox.split(' ').map(Number)
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect || !rect.width || !rect.height) return undefined
    return [(event.clientX - rect.left) / rect.width * width, layout.flipY - (event.clientY - rect.top) / rect.height * height]
  }
  function place(event: ReactPointerEvent<SVGPathElement>, pieceId: number) { event.stopPropagation(); const position = uvPoint(event); if (placing && position) onPlace(representativePieceId(pieces, pieceId), position) }
  function start(event: ReactPointerEvent<SVGGElement>, marking: DecorationElement, mode: Drag['mode']) { if (drawMode) return; event.stopPropagation(); const point = uvPoint(event); if (!point) return; event.currentTarget.setPointerCapture(event.pointerId); dragRef.current = { id: marking.id, mode, start: point, marking }; onSelect(marking.id) }
  function startInk(event: ReactPointerEvent<SVGPathElement>, pieceId: number) {
    if (!drawMode) { place(event, pieceId); return }
    event.stopPropagation()
    const point = uvPoint(event)
    if (!point) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    inkRef.current = { pieceId: representativePieceId(pieces, pieceId), points: [point] }
    setInProgress(inkRef.current)
    onSelectStroke(undefined)
  }
  function moveInk(event: ReactPointerEvent<SVGSVGElement>) {
    const ink = inkRef.current, point = uvPoint(event)
    if (!ink || !point) return
    const last = ink.points[ink.points.length - 1]
    if (Math.hypot(point[0] - last[0], point[1] - last[1]) < .001) return
    ink.points.push(point)
    setInProgress({ pieceId: ink.pieceId, points: [...ink.points] })
  }
  function endInk() {
    const ink = inkRef.current
    inkRef.current = undefined
    setInProgress(undefined)
    if (!ink || ink.points.length < 2) return
    onStroke({ id: crypto.randomUUID(), pieceId: ink.pieceId, points: ink.points, color: penColor, size: penSize })
  }
  function inkPath(stroke: Ink): string {
    return stroke.points.map((uv, index) => `${index ? 'L' : 'M'}${layout.point(uv).join(' ')}`).join('')
  }
  function move(event: ReactPointerEvent<SVGGElement>) {
    const drag = dragRef.current, point = uvPoint(event); if (!drag || !point) return
    if (drag.mode === 'move') onChange(drag.id, { position: [drag.marking.position[0] + point[0] - drag.start[0], drag.marking.position[1] + point[1] - drag.start[1]] })
    else { const a0 = Math.atan2(drag.start[1] - drag.marking.position[1], drag.start[0] - drag.marking.position[0]), a1 = Math.atan2(point[1] - drag.marking.position[1], point[0] - drag.marking.position[0]); const d0 = Math.hypot(drag.start[0] - drag.marking.position[0], drag.start[1] - drag.marking.position[1]), d1 = Math.hypot(point[0] - drag.marking.position[0], point[1] - drag.marking.position[1]); onChange(drag.id, { scale: Math.max(.05, drag.marking.scale * d1 / Math.max(d0, .001)), rotation: drag.marking.rotation + (a1 - a0) * 180 / Math.PI }) }
  }
  return <MapViewport className={`markings-workspace${placing ? ' placing' : ''}${drawMode ? ' drawing' : ''}`} title="UV artwork map" hint={placing ? 'Click inside a piece to place' : drawMode ? 'Drag on a piece to draw · Ctrl+wheel changes pen size' : 'Drag image · corner transforms · double-click mirrors'} legend={<><span><i className="legend-marking" /> Printed artwork</span><span><i className="legend-ink" /> Drawing</span><span><i className="legend-selected-marking" /> Transform handle</span></>}><svg ref={svgRef} viewBox={layout.viewBox} aria-label="Pattern marking placement map" onPointerMove={moveInk} onPointerUp={() => { dragRef.current = undefined; endInk() }} onPointerCancel={() => { dragRef.current = undefined; inkRef.current = undefined; setInProgress(undefined) }} onClick={(event) => { if (event.target === event.currentTarget) { onSelect(undefined); onSelectStroke(undefined) } }}>
    {layout.pieces.map((piece) => <path key={piece.id} d={piece.path} className="pattern-face" onPointerDown={(event) => startInk(event, piece.id)} />)}
    {layout.pieces.map((piece) => piece.seamPath && <path key={`seams-${piece.id}`} d={piece.seamPath} className="seam marking-seam" />)}
    {[...strokes.filter((stroke) => stroke.showInPattern !== false), ...(inProgress ? [{ id: '__ink__', pieceId: inProgress.pieceId, points: inProgress.points, color: penColor, size: penSize }] : [])].map((stroke) => <path key={stroke.id} d={inkPath(stroke)} className={`map-ink${stroke.id === selectedStrokeId ? ' selected' : ''}${stroke.id === '__ink__' ? ' in-progress' : ''}`} stroke={stroke.color} strokeWidth={stroke.size / 1000} fill="none" strokeLinecap="round" strokeLinejoin="round" pointerEvents={stroke.id === '__ink__' ? 'none' : 'stroke'} onPointerDown={(event) => { if (drawMode) return; event.stopPropagation(); onSelectStroke(stroke.id) }} />)}
    {elements.filter((marking) => marking.showInPattern !== false).map((marking) => { const asset = assets.find((candidate) => candidate.id === marking.assetId); return asset ? <MarkingImage key={marking.id} marking={marking} asset={asset} selected={marking.id === selectedId} point={layout.point(marking.position)} onStart={start} onMove={move} onMirror={() => onChange(marking.id, { mirrored: !marking.mirrored })} /> : null })}
  </svg></MapViewport>
}

function MarkingImage({ marking, asset, selected, point, onStart, onMove, onMirror }: { marking: DecorationElement; asset: DecorationAsset; selected: boolean; point: Vec2; onStart: (event: ReactPointerEvent<SVGGElement>, marking: DecorationElement, mode: Drag['mode']) => void; onMove: (event: ReactPointerEvent<SVGGElement>) => void; onMirror: () => void }) {
  const width = asset.width * marking.scale, height = asset.height * marking.scale
  return <g className={selected ? 'map-marking selected' : 'map-marking'} transform={`translate(${point[0]} ${point[1]}) rotate(${-marking.rotation}) scale(${marking.mirrored ? -1 : 1} 1)`} onPointerDown={(event) => onStart(event, marking, 'move')} onPointerMove={onMove} onDoubleClick={(event) => { event.stopPropagation(); onMirror() }}><image href={asset.image} x={-width / 2} y={-height / 2} width={width} height={height} preserveAspectRatio="none" />{selected && <><rect className="marking-bounds" x={-width / 2} y={-height / 2} width={width} height={height} /><circle className="marking-handle" cx={width / 2} cy={height / 2} r={Math.max(Math.min(width, height) * .1, .009)} onPointerDown={(event) => onStart(event, marking, 'transform')} /></>}</g>
}