import { useEffect, useState } from 'react'
import { DIRECTION_ARROW, nestYardSheet, YARD_ID_FLIP_DY, YARD_ID_FONT, yardIdLabel, yardLabelTransform, type PrintPiece, type ProductionDocument, type YardSheet } from '../print/printLayout'
import { YARD_CM, type FabricEstimate } from './sizeMath'
import { displaySize, fromCentimeters, unitLabel, type SizeUnit } from './sizeUnits'

export function CuttingPreview({ estimate, fabricWidthCm, unit, rounded, project, onClose }: {
  estimate: FabricEstimate
  fabricWidthCm: number
  unit: SizeUnit
  rounded: boolean
  project: ProductionDocument
  onClose: () => void
}) {
  const baseYards = estimate.yards ?? 1
  const [sheet, setSheet] = useState<YardSheet>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    setSheet(undefined)
    setFailed(false)
    void nestYardSheet(project, estimate.colorId, fabricWidthCm, baseYards)
      .then((result) => { if (active) setSheet(result) })
      .catch((error: unknown) => { if (active) { console.error('Cutting layout failed.', error); setFailed(true) } })
    return () => { active = false }
  }, [project, estimate.colorId, fabricWidthCm, baseYards])
  const yardsShown = sheet?.yards ?? baseYards
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])
  const title = `Cutting layout for ${estimate.name}`
  const LABEL_CM = 12
  const YARD_OUT_CM = 24
  const SCALE = 4 // px per cm: fixed so bolt width sets svg size, yards only add height + vertical scroll
  // ponytail: LABEL_CM margin holds the yard-arrows, painted backdrop color
  // so no visible gap. Sheet rect keeps the #101614 fabric fill. Yard N list
  // lives in the right gutter (YARD_OUT_CM) so numbers never clip pieces.
  const totalW = (sheet?.width ?? fabricWidthCm) + LABEL_CM + YARD_OUT_CM, totalH = (sheet?.height ?? yardsShown * YARD_CM) + LABEL_CM + 0.6
  const yardLabel = unit === 'in' ? '36 inch' : `${displaySize(fromCentimeters(YARD_CM, unit), rounded)} ${unitLabel(unit)}`
  const boltLabel = `${displaySize(fromCentimeters(sheet?.width ?? fabricWidthCm, unit), rounded)} ${unitLabel(unit)}`
  const lengthLabel = yardsShown === 1 ? yardLabel : `${yardsShown} × ${yardLabel} (${yardsShown} yards)`
  return <div className="cutting-layout-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }} style={{ position: 'fixed', inset: 0, zIndex: 120, overflow: 'auto', background: '#0c1110', display: 'grid', placeItems: 'safe center' }}>
    <section className="cutting-layout" role="dialog" aria-modal="true" aria-label={title} style={{ position: 'relative', width: '100%', minHeight: '100%', padding: '36px 12px 12px', background: '#0c1110' }}>
      <button type="button" onClick={onClose} aria-label="Close cutting layout" style={{ position: 'absolute', top: 8, left: 8, padding: '2px 8px', fontSize: 14, lineHeight: 1.4, color: '#9caea8', background: 'transparent', border: '1px solid #40534d', cursor: 'pointer' }}>✕</button>
      {!sheet ? <p role={failed ? 'alert' : 'status'}>{failed ? 'Could not compute cutting layout.' : 'Computing cutting layout…'}</p> : sheet.placements.length || sheet.unplaced.length ? <>
        <div style={{ maxWidth: '100%', overflow: 'auto', display: 'grid', justifyItems: 'center' }}>
        <svg width={totalW * SCALE} height={totalH * SCALE} role="img" aria-label={`Cutting layout for ${estimate.name}, ${yardsShown} ${yardsShown === 1 ? 'yard' : 'yards'}`} style={{ display: 'block', background: '#0c1110' }}>
          <g transform={`translate(${LABEL_CM * SCALE} ${LABEL_CM * SCALE}) scale(${SCALE})`}>
          <rect x={0} y={0} width={sheet.width} height={sheet.height} fill="#101614" stroke="#3c4c47" strokeWidth={0.06} />
          <g data-testid="yard-arrows" aria-hidden="true">
            <YardArrow x1={0} x2={sheet.width} y={-4.2} label={boltLabel} />
            {Array.from({ length: sheet.yards }, (_, k) => (
              <text key={`yl-${k}`} x={sheet.width + 2} y={(k + 0.5) * YARD_CM} fill="#5b6f68" fontSize={4} fontFamily="'DM Mono',monospace" fontWeight={700} textAnchor="start" dominantBaseline="central">{`Yard ${k + 1}`}</text>
            ))}
            {Array.from({ length: Math.max(0, sheet.yards - 1) }, (_, k) => (
              <line key={`div-${k}`} x1={0} y1={(k + 1) * YARD_CM} x2={sheet.width} y2={(k + 1) * YARD_CM} className="yard-divider" stroke="#e9b44c" strokeWidth={0.08} strokeDasharray="0.5 0.3" opacity={0.65} />
            ))}
            <BoltArrow x={-4.2} y1={0} y2={sheet.height} label={lengthLabel} />
          </g>
          {sheet.placements.map(({ piece, x, y }) => <g key={piece.id} transform={`translate(${x} ${y})`}>
            {piece.cutPaths.map((path, index) => <path key={`cut-${index}`} d={path} fill="#D6D6D6" stroke="#e9e6dd" strokeWidth={0.06} />)}
            {piece.seamPaths.map((path, index) => <path key={`seam-${index}`} d={path} fill="none" stroke="#8fd0c2" strokeWidth={0.05} strokeDasharray="0.3 0.2" />)}
            {piece.directionAngle !== undefined && <GrainArrow piece={piece} />}
            <g transform={yardLabelTransform(piece)}>
              <text x={piece.width / 2} y={piece.height / 2} fill="#171917" fontSize={YARD_ID_FONT} fontFamily="'DM Mono',monospace" fontWeight={700} textAnchor="middle" dominantBaseline="central" style={{ pointerEvents: 'none' }}>{yardIdLabel(piece)}{piece.flipped && <tspan x={piece.width / 2} dy={YARD_ID_FLIP_DY}>(flipped)</tspan>}</text>
            </g>
            </g>)}
          </g>
        </svg>
        </div>
        {sheet.unplaced.length > 0 && <div className="print-warning" role="alert">{sheet.unplaced.length} piece(s) wider than the {boltLabel} bolt — widen the bolt width to fit them.</div>}
      </> : <p>No printable pieces use this fabric.</p>}
    </section>
  </div>
}

/** Horizontal dimension arrow (plain label, no chevrons). */
function YardArrow({ x1, x2, y, label }: { x1: number; x2: number; y: number; label?: string }) {
  const head = 1.6
  return <g stroke="#94a7a0" strokeWidth={0.24} strokeLinecap="round">
    <line x1={x1} y1={y} x2={x2} y2={y} />
    <path d={`M ${x1} ${y} l ${head} ${-head / 2} M ${x1} ${y} l ${head} ${head / 2}`} />
    <path d={`M ${x2} ${y} l ${-head} ${-head / 2} M ${x2} ${y} l ${-head} ${head / 2}`} />
    {label && <text x={(x1 + x2) / 2} y={y - 2.8} fill="#94a7a0" stroke="none" fontSize={4.8} fontFamily="'DM Mono',monospace" fontWeight={700} textAnchor="middle">{label}</text>}
  </g>
}

/** Vertical dimension arrow for bolt width. */
function BoltArrow({ x, y1, y2, label }: { x: number; y1: number; y2: number; label: string }) {
  const head = 1.6
  return <g stroke="#94a7a0" strokeWidth={0.24} strokeLinecap="round">
    <line x1={x} y1={y1} x2={x} y2={y2} />
    <path d={`M ${x} ${y1} l ${-head / 2} ${head} M ${x} ${y1} l ${head / 2} ${head}`} />
    <path d={`M ${x} ${y2} l ${-head / 2} ${-head} M ${x} ${y2} l ${head / 2} ${-head}`} />
    <text x={x - 3.6} y={(y1 + y2) / 2} fill="#94a7a0" stroke="none" fontSize={4.8} fontFamily="'DM Mono',monospace" fontWeight={700} textAnchor="middle" dominantBaseline="central" transform={`rotate(-90 ${x - 3.6} ${(y1 + y2) / 2})`}>{label}</text>
  </g>
}

/** Same nap/stretch axis indicator as PrintStudio, centered for the cutting sheet. */
function GrainArrow({ piece }: { piece: PrintPiece }) {
  const angle = piece.directionAngle!
  const cx = piece.width / 2, cy = piece.height / 2
  const half = DIRECTION_ARROW.length / 2, head = DIRECTION_ARROW.head
  const dx = Math.cos(angle), dy = Math.sin(angle)
  const perp = angle + Math.PI / 2
  const px = Math.cos(perp), py = Math.sin(perp)
  const wing = (tip: [number, number], dir: number): string => {
    const [tx, ty] = tip
    const [lx, ly] = [tip[0] - head * Math.cos(dir - Math.PI / 6), tip[1] - head * Math.sin(dir - Math.PI / 6)]
    const [rx, ry] = [tip[0] - head * Math.cos(dir + Math.PI / 6), tip[1] - head * Math.sin(dir + Math.PI / 6)]
    return `M ${tx.toFixed(3)} ${ty.toFixed(3)} L ${lx.toFixed(3)} ${ly.toFixed(3)} M ${tx.toFixed(3)} ${ty.toFixed(3)} L ${rx.toFixed(3)} ${ry.toFixed(3)}`
  }
  // Nap runs along grain; stretch runs across it. Label offset keeps text off the shaft.
  const napTip: [number, number] = [cx + dx * half, cy + dy * half]
  const napLabel = { x: cx + dx * half / 2 - dy * 0.35, y: cy + dy * half / 2 + dx * 0.35, angle: angle * 180 / Math.PI }
  const stretchShaft = { x1: cx - px * half, y1: cy - py * half, x2: cx + px * half, y2: cy + py * half }
  return <g fill="none" stroke="#e9b44c" strokeWidth={0.06} strokeLinecap="round">
    <path d={`M ${cx.toFixed(3)} ${cy.toFixed(3)} L ${napTip[0].toFixed(3)} ${napTip[1].toFixed(3)}`} />
    <path d={wing(napTip, angle)} />
    <path d={`M ${stretchShaft.x1.toFixed(3)} ${stretchShaft.y1.toFixed(3)} L ${stretchShaft.x2.toFixed(3)} ${stretchShaft.y2.toFixed(3)}`} />
    <text x={napLabel.x.toFixed(3)} y={napLabel.y.toFixed(3)} transform={`rotate(${napLabel.angle.toFixed(1)} ${napLabel.x.toFixed(3)} ${napLabel.y.toFixed(3)})`} fill="#e9b44c" stroke="none" fontSize={DIRECTION_ARROW.fontSize} fontFamily="'DM Mono',monospace" fontWeight={700} textAnchor="middle" dominantBaseline="central">{piece.directionType === 'stretch' ? 'STRETCH' : 'NAP'}</text>
  </g>
}
