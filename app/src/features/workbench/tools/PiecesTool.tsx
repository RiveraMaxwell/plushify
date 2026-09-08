import { createContext, useContext, useEffect, useRef, useState, type ComponentType, type PointerEvent as ReactPointerEvent } from 'react'


import { isPatternTemplate, pieceCopyPlan, type FabricColor, type PatternPiece, type ProjectModel, type Vec2 } from '../../../types/project'
import type { PieceFocusRequest } from './usePiecesToolController'

interface PatternPreview { id: number; viewBox: string; path: string; seamPath?: string; direction?: [Vec2, Vec2]; directionType?: 'stretch' | 'nap' }

export function PiecesToolInspector({ pieces, openPieceId, previews, flipY = 0, onToggle, onChangeName, onChangeIncludeInPrint, onChangeCopyCount = () => {}, onChangeDirection = () => {}, onChangeDirectionType = () => {}, onFinishName, onMovePiece, onBulkUpdate }: { pieces: PatternPiece[]; openPieceId?: number; previews?: PatternPreview[]; flipY?: number; onToggle: (id: number) => void; onChangeName: (name: string) => void; onChangeIncludeInPrint: (includeInPrint: boolean) => void; onChangeCopyCount?: (copyCount: number | undefined) => void; onChangeDirection?: (direction: [Vec2, Vec2] | undefined) => void; onChangeDirectionType?: (type: 'stretch' | 'nap') => void; onFinishName: (piece: PatternPiece) => void; onMovePiece?: (fromTemplateId: number, toTemplateId: number) => void; onBulkUpdate?: (templateIds: number[], changes: Partial<Pick<PatternPiece, 'includeInPrint' | 'directionType'>>) => void }) {
  const openMenu = useRef<HTMLElement>(null)
  // Showcase's rename pattern: plain text until clicked, then a focused draft input.
  const [editing, setEditing] = useState<'name' | 'copies' | undefined>(undefined)
  const [draft, setDraft] = useState('')
  const [bulkSelected, setBulkSelected] = useState<ReadonlySet<number>>(new Set())
  const dragTemplate = useRef<number | undefined>(undefined)
  const reps = pieces.filter(isPatternTemplate)

  useEffect(() => {
    openMenu.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [openPieceId])

  // Collapsing or switching rows abandons any in-progress edit.
  useEffect(() => { setEditing(undefined) }, [openPieceId])

  // Bulk selections must not keep references to pieces that were removed or re-cut away.
  useEffect(() => {
    const alive = new Set(reps.map((piece) => piece.id))
    setBulkSelected((current) => {
      const next = new Set([...current].filter((id) => alive.has(id)))
      return next.size === current.size ? current : next
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pieces])

  return <div className="piece-form">
    {bulkSelected.size > 0 && <div className="piece-bulk-bar" role="toolbar" aria-label="Bulk piece actions">
      <span>{bulkSelected.size} selected</span>
      <button type="button" onClick={() => onBulkUpdate?.([...bulkSelected], { includeInPrint: true })}>Include in print</button>
      <button type="button" onClick={() => onBulkUpdate?.([...bulkSelected], { includeInPrint: false })}>Exclude from print</button>
      <button type="button" onClick={() => { onBulkUpdate?.([...bulkSelected], { directionType: 'nap' }); setBulkSelected(new Set()) }}>Set nap</button>
      <button type="button" onClick={() => { onBulkUpdate?.([...bulkSelected], { directionType: 'stretch' }); setBulkSelected(new Set()) }}>Set stretch</button>
      <button type="button" className="piece-bulk-clear" onClick={() => setBulkSelected(new Set())}>Clear</button>
    </div>}
    <div className="piece-list">{reps.map((piece, rowIndex) => {
    const open = piece.id === openPieceId, panelId = `piece-panel-${piece.id}`, preview = previews?.find((candidate) => candidate.id === piece.id)
    const copyPlan = pieceCopyPlan(pieces, piece.id), hasMirror = copyPlan.flippedCopies > 0 || pieces.some((candidate) => (candidate.templateId ?? candidate.id) === piece.id && candidate.mirrored)
    const copies = piece.copyCount ?? (hasMirror ? Math.max(copyPlan.copies, copyPlan.flippedCopies) : copyPlan.copies)
    const copyLabel = hasMirror ? 'copy&flip' : 'copy'
    const commitName = () => {
      const name = draft.trim()
      setEditing(undefined)
      if (name && name !== piece.name) onChangeName(name)
      onFinishName({ ...piece, name: name || piece.name })
    }
    const commitCopies = () => {
      setEditing(undefined)
      onChangeCopyCount(/^\d+$/.test(draft) ? Number(draft) : undefined)
    }
    return <section ref={open ? openMenu : undefined} className={open ? 'piece-menu open' : 'piece-menu'} key={piece.id}
      onDragOver={(event) => { if (dragTemplate.current !== undefined) { event.preventDefault(); event.currentTarget.classList.add('drag-over') } }}
      onDragLeave={(event) => event.currentTarget.classList.remove('drag-over')}
      onDrop={(event) => {
        event.preventDefault()
        event.currentTarget.classList.remove('drag-over')
        const from = dragTemplate.current
        dragTemplate.current = undefined
        if (from !== undefined && from !== piece.id) onMovePiece?.(from, piece.id)
      }}>
      <div className="piece-row-actions">
        <span className="piece-drag" draggable title="Drag to reorder pieces" aria-hidden="true"
          onClick={(event) => event.stopPropagation()}
          onDragStart={(event) => { dragTemplate.current = piece.id; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(piece.id)) }}
          onDragEnd={() => { dragTemplate.current = undefined }}>⠿</span>
        <button type="button" className="piece-move" aria-label={`Move ${piece.name} up`} title="Move up"
          disabled={rowIndex === 0} onClick={(event) => { event.stopPropagation(); const previous = reps[rowIndex - 1]; if (previous) onMovePiece?.(piece.id, previous.id) }}>↑</button>
        <button type="button" className="piece-move" aria-label={`Move ${piece.name} down`} title="Move down"
          disabled={rowIndex === reps.length - 1} onClick={(event) => { event.stopPropagation(); const next = reps[rowIndex + 1]; if (next) onMovePiece?.(piece.id, next.id) }}>↓</button>
        <input type="checkbox" className="piece-bulk-check" aria-label={`Select ${piece.name} for bulk edit`}
          checked={bulkSelected.has(piece.id)} onChange={() => setBulkSelected((current) => { const next = new Set(current); if (next.has(piece.id)) next.delete(piece.id); else next.add(piece.id); return next })} />
      </div>
      <div className="piece-menu-head">
        <button className="piece-menu-trigger" type="button" aria-expanded={open} aria-controls={panelId} onClick={() => onToggle(piece.id)}><span>{open ? 'v' : piece.name}</span></button>
        {open && <button type="button" className={piece.includeInPrint !== false ? 'piece-include-toggle active' : 'piece-include-toggle'} aria-pressed={piece.includeInPrint !== false} aria-label={`Include piece ${piece.displayId} in printing`} title="Include in printing" onClick={() => onChangeIncludeInPrint(piece.includeInPrint === false)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9V4h12v5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /><path d="M6 18H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-1" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /><rect x="7" y="14" width="10" height="6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>
        </button>}
      </div>
      {open && <div className="piece-menu-panel" id={panelId}>
        <div className="piece-id-row">
          <strong>#{piece.displayId}</strong>
          {editing === 'name'
            ? <input className="piece-name-input" aria-label={`Piece ${piece.displayId} name`} autoFocus size={Math.max(draft.length, 1)} value={draft} onChange={(event) => setDraft(event.target.value)} onBlur={commitName} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); if (event.key === 'Escape') setEditing(undefined) }} />
            : <button className="piece-name-button" type="button" title="Click to rename piece" aria-label={`Piece ${piece.displayId} name`} onClick={() => { setDraft(piece.name); setEditing('name') }}>{piece.name}</button>}
          {editing === 'copies'
            ? <input className="piece-copy-input" aria-label={`Piece ${piece.displayId} copy count`} type="text" inputMode="numeric" autoFocus size={Math.max(draft.length, 1)} value={draft} onChange={(event) => setDraft(event.target.value.replace(/\D/g, ''))} onBlur={commitCopies} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); if (event.key === 'Escape') setEditing(undefined) }} />
            : <button className="piece-copy-button" type="button" title="Click to change copy count" aria-label={`Piece ${piece.displayId} copy count`} onClick={() => { setDraft(String(copies)); setEditing('copies') }}><span className="piece-copy-count-label">{copyLabel}</span><span aria-hidden="true">×</span>{copies}</button>}
        </div>
        {preview && <PiecePreview key={piece.id} piece={piece} preview={preview} flipY={flipY} onChangeDirection={onChangeDirection} onChangeDirectionType={onChangeDirectionType} />}
      </div>}
    </section>
  })}</div></div>
}

/** Draw a grain/direction line by dragging inside the preview; endpoints are stored in piece-local UV. */
function PiecePreview({ piece, preview, flipY, onChangeDirection, onChangeDirectionType: _onChangeDirectionType }: { piece: PatternPiece; preview: PatternPreview; flipY: number; onChangeDirection: (direction: [Vec2, Vec2] | undefined) => void; onChangeDirectionType?: (type: 'stretch' | 'nap') => void }) {
  const svgRef = useRef<SVGSVGElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<{ w: number; h: number } | undefined>(undefined)
  // The direction field must span the whole preview box, not the letterboxed SVG viewBox.
  useEffect(() => {
    const element = boxRef.current
    if (!element) return
    const measure = () => setBox({ w: element.clientWidth, h: element.clientHeight })
    measure()
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure)
      observer.observe(element)
      return () => observer.disconnect()
    }
  }, [])
  // Every stroke/arrow size is a fraction of the piece's own viewBox span, so small
  // pieces get the same apparent weight as large ones instead of being swamped.
  const span = Math.max(...preview.viewBox.split(' ').slice(2).map(Number))
  const [drag, setDrag] = useState<{ start: Vec2; end: Vec2 } | undefined>(undefined)


  // Screen point -> preview (flipped display) coordinates via the SVG's own transform.
  function displayPoint(event: ReactPointerEvent<SVGSVGElement>): Vec2 | undefined {
    const svg = svgRef.current
    const ctm = svg?.getScreenCTM()
    if (!svg || !ctm) return undefined
    const local = new DOMPoint(event.clientX, event.clientY).matrixTransform(ctm.inverse())
    return [local.x, local.y]
  }

  // While dragging: show the arrow being determined. The set grain field is drawn as a
  // separate full-box overlay below, so it stays visible while dragging.
  const dragArrow = drag ? arrowHead(drag.start, drag.end, span) : undefined
  const seamWidth = span * .012, directionWidth = span * .016


  return <>
    <div ref={boxRef} className="piece-pattern-preview">
      <svg ref={svgRef} viewBox={preview.viewBox} preserveAspectRatio="xMidYMid meet" role="img" aria-label={`Pattern preview for ${piece.name}. Drag to set direction.`}
        onPointerDown={(event) => { const point = displayPoint(event); if (!point) return; event.currentTarget.setPointerCapture(event.pointerId); setDrag({ start: point, end: point }) }}
        onPointerMove={(event) => { if (!drag) return; const point = displayPoint(event); if (point) setDrag({ start: drag.start, end: point }) }}
        onPointerUp={(event) => {
          if (!drag) return
          const point = displayPoint(event) ?? drag.end
          setDrag(undefined)
          // Ignore taps: require a visible drag relative to the piece size.
          const span = Math.max(...preview.viewBox.split(' ').slice(2).map(Number))
          if (Math.hypot(point[0] - drag.start[0], point[1] - drag.start[1]) < span * 0.05) return
          // point(uv) = [x, flipY - y] is its own inverse, so display -> UV is the same map.
          onChangeDirection([[drag.start[0], flipY - drag.start[1]], [point[0], flipY - point[1]]])
        }}>
        <path className="piece-preview-face" d={preview.path} />
        {preview.seamPath && <path className="piece-preview-seam" d={preview.seamPath} style={{ strokeWidth: seamWidth }} />}
        {drag && <g className="piece-preview-drag" style={{ strokeWidth: directionWidth }}><line x1={drag.start[0]} y1={drag.start[1]} x2={drag.end[0]} y2={drag.end[1]} />{dragArrow && <polyline points={dragArrow} fill="none" />}</g>}

      </svg>
      {preview.direction && box && box.w > 0 && box.h > 0 && <svg className="piece-preview-direction-field" viewBox={`0 0 ${box.w} ${box.h}`} aria-hidden="true"><CoordinateIndicator direction={preview.direction} width={box.w} height={box.h} strokeWidth={Math.max(box.w, box.h) * .016} /></svg>}
    </div>
    {piece.direction && <button type="button" className="piece-direction-reset" aria-label="Clear direction" title="Clear direction" onClick={() => onChangeDirection(undefined)}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-8 0v12a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>}
  </>
}

/** Two short strokes forming an arrowhead at `end` (and at `start` when `type` is stretch), sized to the preview span. */
function arrowHead(start: Vec2, end: Vec2, span: number, type: 'stretch' | 'nap' = 'nap'): string | undefined {
  const dx = end[0] - start[0], dy = end[1] - start[1], length = Math.hypot(dx, dy)
  if (!length) return undefined
  const size = span * 0.06, angle = Math.atan2(dy, dx)

  const wing = (offset: number): Vec2 => [end[0] - size * Math.cos(angle - offset), end[1] - size * Math.sin(angle - offset)]
  const [lx, ly] = wing(Math.PI / 6), [rx, ry] = wing(-Math.PI / 6)
  if (type === 'stretch') {
    const tailWing = (offset: number): Vec2 => [start[0] + size * Math.cos(angle - offset), start[1] + size * Math.sin(angle - offset)]
    const [ltx, lty] = tailWing(Math.PI / 6), [rtx, rty] = tailWing(-Math.PI / 6)
    return `${ltx} ${lty} ${start[0]} ${start[1]} ${rtx} ${rty} ${start[0]} ${start[1]} ${end[0]} ${end[1]} ${lx} ${ly} ${end[0]} ${end[1]} ${rx} ${ry}`
  }
  return `${lx} ${ly} ${end[0]} ${end[1]} ${rx} ${ry}`
}

/**
 * Repeated single grain arrows covering the entire piece-pattern-preview box,
 * matching the 3D mesh's direction texture style (density, stroke, single-headed).
 */
function CoordinateIndicator({ direction, width, height, strokeWidth }: { direction: [Vec2, Vec2]; width: number; height: number; strokeWidth: number }) {
  const span = Math.max(width, height)
  if (span <= 0) return null
  const angle = Math.atan2(direction[1][1] - direction[0][1], direction[1][0] - direction[0][0])
  const step = span / 4.5 * .6, len = step * .6 * .6, head = len * .32
  const dx = Math.cos(angle), dy = Math.sin(angle)
  const parts: string[] = []
  for (let y = 0; y <= height + step; y += step) for (let x = 0; x <= width + step; x += step) {
    const tip: Vec2 = [x + dx * len / 2, y + dy * len / 2]
    const wing = (offset: number): Vec2 => [tip[0] - head * Math.cos(angle - offset), tip[1] - head * Math.sin(angle - offset)]
    const [lx, ly] = wing(Math.PI / 6), [rx, ry] = wing(-Math.PI / 6)
    parts.push(`M ${x - dx * len / 2} ${y - dy * len / 2} L ${tip[0]} ${tip[1]} M ${lx} ${ly} L ${tip[0]} ${tip[1]} L ${rx} ${ry}`)
  }
  return <g className="piece-preview-direction" style={{ strokeWidth }}><path d={parts.join(' ')} /></g>
}



interface PiecesPreviewProps { model: ProjectModel; pattern: PatternPiece[]; fabrics: FabricColor[]; selectedPieceId: number; focusRequest?: PieceFocusRequest; enablePan: boolean; showPieceInfoControl: boolean; onSelect: (id: number) => void; onReady: () => void }

/**
 * Opts the shared 3D preview into the grain-arrow overlay. A context keeps the flag out of
 * `Preview`'s prop list, which every other tool shares.
 */
const DirectionOverlayContext = createContext(false)
export function useDirectionOverlay() { return useContext(DirectionOverlayContext) }

export function PiecesToolViewport({ Preview, model, pieces, fabrics, selectedPieceId, focusRequest, onSelect, onReady }: { Preview: ComponentType<PiecesPreviewProps>; model: ProjectModel; pieces: PatternPiece[]; fabrics: FabricColor[]; selectedPieceId: number; focusRequest?: PieceFocusRequest; onSelect: (id: number) => void; onReady: () => void }) {
  return <DirectionOverlayContext.Provider value={true}><Preview model={model} pattern={pieces} fabrics={fabrics} selectedPieceId={selectedPieceId} focusRequest={focusRequest} enablePan showPieceInfoControl onSelect={onSelect} onReady={onReady} /></DirectionOverlayContext.Provider>
}
