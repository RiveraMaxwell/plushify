import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import type { ProductionProfile } from '../../types/project'
import { dimensionsFromFrameScale } from '../size/sizeMath'
import { createFullPatternLayout, createPrintLayout, PAPER_SIZES, PRINT_MARGIN_CM, TILE_OVERLAP_CM, type FullPatternLayout, type PaperSize, type PrintPage, type PrintPiece, type ProductionDocument } from './printLayout'

export function PrintStudio({ project, onProfileChange }: { project: ProductionDocument; onProfileChange: (profile: ProductionProfile) => void }) {
  const [paper, setPaper] = useState<PaperSize>('A4')
  const [cover, setCover] = useState(true)
  const layout = useMemo(() => createPrintLayout(project, paper), [paper, project])
  const fullPattern = useMemo(() => createFullPatternLayout(project), [project])
  const updateAllowance = (raw: string) => {
    const value = Number(raw)
    if (Number.isFinite(value) && value >= 0) onProfileChange({ allowanceMm: Math.min(value, 50), paper })
  }

  useEffect(() => {
    const style = document.createElement('style')
    style.dataset.printPage = 'stitchform'
    const [width, height] = PAPER_SIZES[paper]
    style.textContent = `@page { size: ${width}cm ${height}cm; margin: 0; }`
    document.head.append(style)
    return () => style.remove()
  }, [paper])

  const exportSvg = () => {
    downloadFullPatternSvg(fullPattern, `${safeFileName(project.name)}-full-pattern.svg`)
  }
  return <div className="print-studio">
    <aside className="print-controls">
      <h2>Ready for paper.</h2>
      <p>True-scale cut and stitch lines, packed automatically and tiled when a piece crosses a page.</p>
      <label>Paper size<select value={paper} onChange={(event) => { const next = event.target.value as PaperSize; setPaper(next); onProfileChange({ allowanceMm: project.productionProfile.allowanceMm, paper: next }) }}>{Object.keys(PAPER_SIZES).map((name) => <option key={name}>{name}</option>)}</select></label>
      <label className="print-allowance">Seam allowance<div><input aria-label="Seam allowance in millimeters" type="number" min="0" max="50" step="0.5" value={project.productionProfile.allowanceMm} onChange={(event) => updateAllowance(event.target.value)} /><b>mm</b></div><small>Added around each printed cut line.</small></label>
      <label className="print-check"><input type="checkbox" checked={cover} onChange={(event) => setCover(event.target.checked)} /> Include project cover</label>
      <div className="print-summary"><strong>{layout.pages.length + Number(cover)}</strong><span>pages</span><strong>{layout.pieces.length}</strong><span>unique pieces</span></div>
      <div className="print-legend"><span><i className="solid" /> Cut line</span><span><i /> Stitch line</span></div>
      <div className="print-warning"><b>Print at 100% / Actual size</b><span>Disable “Fit to page”, then measure the 5 cm calibration line.</span></div>
      <button className="primary print-button" type="button" onClick={() => window.print()}>Print / Save PDF <span>↗</span></button>
      <button className="export-button" type="button" disabled={!fullPattern.placements.length} onClick={exportSvg}>Export full pattern <span>.svg</span></button>
    </aside>
    <section className="print-preview">
      <header><span>Press sheet preview</span><small>{paper} · {layout.paper.width} × {layout.paper.height} cm</small></header>
      <div className="print-pages">
        {cover && <Cover project={project} width={layout.paper.width} height={layout.paper.height} />}
        {layout.pages.map((page) => <PatternPage key={page.index} page={page} width={layout.paper.width} height={layout.paper.height} />)}
      </div>
    </section>
  </div>
}

const sheetStyle = (width: number, height: number) => ({ '--print-width': `${width}cm`, '--print-height': `${height}cm`, aspectRatio: `${width}/${height}` }) as CSSProperties

function Cover({ project, width, height }: { project: ProductionDocument; width: number; height: number }) {
  const finishedHeight = dimensionsFromFrameScale(project.sourceMesh.model, { modelToPhysicalScale: project.sourceMesh.modelToPhysicalScale }, project.sourceMesh.coordinateFrame).height
  return <article className="print-sheet cover-sheet" style={sheetStyle(width, height)}><span>STITCHFORM / SEWING PATTERN</span><h1>{project.name}</h1><div className="cover-rule" /><p>{round(finishedHeight)} cm finished height</p><dl><div><dt>Pattern pieces</dt><dd>{project.pieceSet.pieces.filter((piece) => (piece.templateId ?? piece.id) === piece.id).length}</dd></div><div><dt>Seam allowance</dt><dd>{project.productionProfile.allowanceMm} mm</dd></div></dl><section><b>Before you cut</b><p>Print at actual size. Join tiled pages by matching their row and column codes, overlapping the dashed trim guides, then cut on the solid outline.</p></section><footer>Generated locally · Print at actual size</footer></article>
}

function PatternPage({ page, width, height }: { page: PrintPage; width: number; height: number }) {
  const clipId = `print-page-${page.index}`
  const tile = page.tile
  return <article className="print-sheet pattern-sheet" style={sheetStyle(width, height)}><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Pattern page ${page.index}`}>
    <defs><clipPath id={clipId}><rect x={PRINT_MARGIN_CM} y={PRINT_MARGIN_CM} width={width - PRINT_MARGIN_CM * 2} height={height - PRINT_MARGIN_CM * 2} /></clipPath></defs>
    <rect className="print-safe-area" x={PRINT_MARGIN_CM} y={PRINT_MARGIN_CM} width={width - PRINT_MARGIN_CM * 2} height={height - PRINT_MARGIN_CM * 2} />
    <g clipPath={`url(#${clipId})`}>{page.placements.map(({ piece, x, y }) => <g key={`${piece.id}-${x}-${y}`} transform={`translate(${x} ${y})`}>
      {piece.cutPaths.map((path, index) => <path key={`cut-${index}`} d={path} className="print-cut-line" />)}
      {piece.seamPaths.map((path, index) => <path key={`seam-${index}`} d={path} className="print-seam-line" />)}
      <circle cx={piece.width / 2} cy={piece.height / 2 - .65} r=".18" fill={piece.color} className="piece-swatch" />
      <text x={piece.width / 2} y={piece.height / 2} className="print-piece-name"><tspan x={piece.width / 2}>ID {piece.displayId} / {piece.name}</tspan><tspan x={piece.width / 2} dy=".42">{piece.copyPlan.toUpperCase()}</tspan></text>
    </g>)}</g>
    {tile && <TileGuides tile={tile} width={width} height={height} />}
    <g className="calibration"><line x1="1.2" y1={height - 1.2} x2="6.2" y2={height - 1.2} /><line x1="1.2" y1={height - 1.45} x2="1.2" y2={height - .95} /><line x1="6.2" y1={height - 1.45} x2="6.2" y2={height - .95} /><text x="3.7" y={height - 1.35}>5 cm</text></g>
    <text x={width - 1.1} y={height - .65} className="page-number">{tile ? `${tile.column}.${tile.row} / ` : ''}{page.index}</text>
  </svg></article>
}

function TileGuides({ tile, width, height }: { tile: NonNullable<PrintPage['tile']>; width: number; height: number }) {
  const left = PRINT_MARGIN_CM, right = width - PRINT_MARGIN_CM, top = PRINT_MARGIN_CM, bottom = height - PRINT_MARGIN_CM
  return <g className="tile-guides">
    {tile.column > 1 && <><line x1={left + TILE_OVERLAP_CM} y1={top} x2={left + TILE_OVERLAP_CM} y2={bottom} /><text x={left + TILE_OVERLAP_CM + .15} y={top + .35}>MATCH {tile.column - 1}.{tile.row}</text></>}
    {tile.column < tile.columns && <><line x1={right - TILE_OVERLAP_CM} y1={top} x2={right - TILE_OVERLAP_CM} y2={bottom} /><text x={right - TILE_OVERLAP_CM - .15} y={top + .35} textAnchor="end">MATCH {tile.column + 1}.{tile.row}</text></>}
    {tile.row > 1 && <><line x1={left} y1={top + TILE_OVERLAP_CM} x2={right} y2={top + TILE_OVERLAP_CM} /><text x={left + .15} y={top + TILE_OVERLAP_CM + .35}>MATCH {tile.column}.{tile.row - 1}</text></>}
    {tile.row < tile.rows && <><line x1={left} y1={bottom - TILE_OVERLAP_CM} x2={right} y2={bottom - TILE_OVERLAP_CM} /><text x={left + .15} y={bottom - TILE_OVERLAP_CM - .15}>MATCH {tile.column}.{tile.row + 1}</text></>}
  </g>
}

const SVG_PRINT_STYLES = `.print-cut-line{fill:none;stroke:#111;stroke-width:.045;stroke-linejoin:round}.print-seam-line{fill:none;stroke:#555;stroke-width:.025;stroke-dasharray:.14 .09;stroke-linejoin:round}.piece-swatch{stroke:#111;stroke-width:.025}.print-piece-name{fill:#171917;text-anchor:middle;font:700 .28px monospace;letter-spacing:.015px}.print-piece-name tspan+ tspan{font-size:.21px;fill:#555}.calibration line{stroke:#111;stroke-width:.035}.calibration text{fill:#333;font:700 .2px monospace;text-anchor:middle}`

function downloadFullPatternSvg(layout: FullPatternLayout, fileName: string) {
  const namespace = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(namespace, 'svg')
  svg.setAttribute('xmlns', namespace)
  svg.setAttribute('width', `${layout.width}cm`)
  svg.setAttribute('height', `${layout.height}cm`)
  svg.setAttribute('viewBox', `0 0 ${layout.width} ${layout.height}`)
  svg.setAttribute('aria-label', 'Full-size sewing pattern')
  const style = document.createElementNS(namespace, 'style')
  style.textContent = SVG_PRINT_STYLES
  svg.append(style)
  layout.placements.forEach(({ piece, x, y }) => svg.append(createSvgPiece(namespace, piece, x, y)))
  const calibrationY = layout.height - 0.7
  const calibration = document.createElementNS(namespace, 'g')
  calibration.setAttribute('class', 'calibration')
  calibration.innerHTML = `<line x1="1" y1="${calibrationY}" x2="6" y2="${calibrationY}"/><line x1="1" y1="${calibrationY - 0.25}" x2="1" y2="${calibrationY + 0.25}"/><line x1="6" y1="${calibrationY - 0.25}" x2="6" y2="${calibrationY + 0.25}"/><text x="3.5" y="${calibrationY - 0.15}">5 cm calibration</text>`
  svg.append(calibration)
  const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 0)
}

function createSvgPiece(namespace: string, piece: PrintPiece, x: number, y: number): SVGGElement {
  const group = document.createElementNS(namespace, 'g') as SVGGElement
  group.setAttribute('transform', `translate(${x} ${y})`)
  piece.cutPaths.forEach((pathData) => group.append(svgPathElement(namespace, pathData, 'print-cut-line')))
  piece.seamPaths.forEach((pathData) => group.append(svgPathElement(namespace, pathData, 'print-seam-line')))

  const swatch = document.createElementNS(namespace, 'circle')
  setAttributes(swatch, { cx: piece.width / 2, cy: piece.height / 2 - 0.65, r: 0.18, fill: piece.color, class: 'piece-swatch' })
  group.append(swatch)

  const label = document.createElementNS(namespace, 'text')
  setAttributes(label, { x: piece.width / 2, y: piece.height / 2, class: 'print-piece-name' })
  const name = document.createElementNS(namespace, 'tspan')
  name.setAttribute('x', String(piece.width / 2))
  name.textContent = `ID ${piece.displayId} / ${piece.name}`
  const cut = document.createElementNS(namespace, 'tspan')
  setAttributes(cut, { x: piece.width / 2, dy: 0.42 })
  cut.textContent = piece.copyPlan.toUpperCase()
  label.append(name, cut)
  group.append(label)
  return group
}

function svgPathElement(namespace: string, pathData: string, className: string): SVGPathElement {
  const path = document.createElementNS(namespace, 'path') as SVGPathElement
  setAttributes(path, { d: pathData, class: className })
  return path
}

function setAttributes(element: Element, attributes: Record<string, string | number>) {
  Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, String(value)))
}

function safeFileName(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'pattern'
}

function round(value: number): number {
  return Math.round(value * 10) / 10
}