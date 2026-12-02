import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { type AdvancedPrintSettings, type PrintLinePattern, type PrintLineSettings, type ProductionProfile, type Vec2 } from '../../types/project'

import { dimensionsFromFrameScale } from '../size/sizeMath'
import { calibrationCorrection } from './printCalibration'
import { compileProduction } from './productionCompiler'
import { seamMarkSvg } from './seamMarks'
import type { SeamMark } from './seamMarks'
import { createFullPatternLayout, createPrintLayout, createSparrowPrintLayout, DIRECTION_ARROW, labelNameHalfWidth, labelTransform, PAPER_SIZES, resolvedPrintSettings, type FullPatternLayout, type PaperSize, type PrintLayoutResult, type PrintPage, type PrintPiece, type ProductionDocument } from './printLayout'

import { ModelSnapshot } from '../preview/ModelSnapshot'

const PAGES_PER_ROW = 10
const CM_TO_PX = 96 / 2.54

/** Zoom percentage at which `pagesPerRow` sheets fit on one preview row. */
export function pagesPerRowZoom({ containerWidth, pageWidthCm, pagesPerRow = PAGES_PER_ROW }: { containerWidth: number; pageWidthCm: number; pagesPerRow?: number }) {
  // Nothing to measure against yet (ref not laid out, or a load in flight) — leave the zoom alone.
  if (!(containerWidth > 0) || !(pageWidthCm > 0)) return 100
  const perSheet = containerWidth / pagesPerRow
  return Math.max(1, Math.min(300, Math.round(perSheet / (pageWidthCm * CM_TO_PX) * 100)))
}


export function PrintStudio({ project, onProfileChange }: { project: ProductionDocument; onProfileChange: (profile: ProductionProfile) => void }) {
  const paper = project.productionProfile.paper
  const settings = resolvedPrintSettings(project.productionProfile)
  const [cover, setCover] = useState(true)
  const [showModelImage, setShowModelImage] = useState(true)
  const [coverImage, setCoverImage] = useState<string>()
  const [measuredMm, setMeasuredMm] = useState('100')

  const [previewZoom, setPreviewZoom] = useState(70)
  const [pagesPerRow, setPagesPerRow] = useState(PAGES_PER_ROW)
  const [nesting, setNesting] = useState(false)
  const pagesRef = useRef<HTMLDivElement>(null)
  const [calibrationOpen, setCalibrationOpen] = useState(false)
  const [zoomEditing, setZoomEditing] = useState(false)
  const [openCards, setOpenCards] = useState<Record<string, boolean>>({ paper: true, include: false, copyPlan: false, line: false, tiling: false, colorGuide: false })
  const toggleCard = (id: string) => setOpenCards((cards) => ({ ...cards, [id]: !cards[id] }))
  const clampZoom = (zoom: number) => Math.min(300, Math.max(1, Number.isFinite(zoom) ? Math.round(zoom) : 1))
  const commitZoom = (raw: string) => { const next = clampZoom(Number(raw)); setPreviewZoom(next); setZoomEditing(false) }
  const [layout, setLayout] = useState<PrintLayoutResult>(() => createPrintLayout(project, paper))
  useEffect(() => {
    // Sparrow is async and can reject (no strip feasit, worker trap): a failed re-nest keeps the last
    // good layout on screen rather than blanking a page the user is about to print. `nesting` tells
    // the user the count on screen is not final while the solve runs.
    let active = true
    setNesting(true)
    void createSparrowPrintLayout(project, paper)
      .then((next) => { if (active) { setLayout(next); setPagesPerRow(next.blockColumns) } })
      .catch((error: unknown) => { console.error('Sparrow print nesting failed; keeping the previous layout.', error) })
      .finally(() => { if (active) setNesting(false) })
    return () => { active = false }
  }, [paper, project])
  const fitRow = () => {
    // Adopted from `/pre-print`: measure the real `.print-pages` flex container at zoom 100% — CSS
    // `zoom` scales the container's rendered size, so read it while briefly unzoomed or the answer
    // depends on the zoom you were already at. clientWidth includes the container's own padding.
    const container = pagesRef.current
    const wrapper = container?.parentElement
    if (!container || !wrapper) return
    const previousZoom = wrapper.style.zoom
    wrapper.style.zoom = '100%'
    const paddingX = parseFloat(getComputedStyle(container).paddingLeft) + parseFloat(getComputedStyle(container).paddingRight)
    const containerWidth = container.clientWidth - paddingX
    wrapper.style.zoom = previousZoom
    setPreviewZoom(pagesPerRowZoom({ containerWidth, pageWidthCm: layout.paper.width, pagesPerRow }))
  }
  const fullPattern = useMemo(() => createFullPatternLayout(project), [project])
  const issues = useMemo(() => compileProduction(project, paper).issues, [paper, project])
  const correction = calibrationCorrection(Number(measuredMm))
  const adjustment = correction === undefined ? undefined : correction - 100
  const updateProfile = (patch: Partial<ProductionProfile>) => onProfileChange({ ...project.productionProfile, ...patch })
  const updateSettings = (patch: Partial<AdvancedPrintSettings>) => updateProfile({ advanced: { ...settings, ...patch } })
  const updateLine = (line: 'cutLine' | 'stitchLine' | 'tileLine', patch: Partial<PrintLineSettings>) => updateSettings({ [line]: { ...settings[line], ...patch } })
  const printPattern = () => { requestAnimationFrame(() => window.print()) }
  const pageCount = layout.pages.length + Number(cover)

  useEffect(() => {
    const style = document.createElement('style')
    style.dataset.printPage = 'riverify'
    style.textContent = `@page { size: ${layout.paper.width}cm ${layout.paper.height}cm; margin: 0; }`
    document.head.append(style)
    return () => style.remove()
  }, [layout.paper.height, layout.paper.width])

  const calibrationActive = calibrationOpen
  return <div className={`print-studio ${calibrationActive ? 'print-calibration-mode' : ''}`} style={printVariables(settings)}>
    <aside className="print-controls">
      <header className="print-controls-header">
        <h2>Ready to print</h2>
      </header>

      <div className="print-warning" role="note">
        <b>Print at 100% / Actual size</b>
        <span>Turn off “Fit to page” in your print dialog.</span>
      </div>

      <PrintCard id="paper" label="Paper" open={openCards.paper} onToggle={toggleCard}>
        <RowSelect label="Size" value={paper} onChange={(value) => updateProfile({ paper: value as PaperSize })} options={Object.keys(PAPER_SIZES)} />
        <RowRadio label="Orientation" value={settings.orientation} onChange={(value) => updateSettings({ orientation: value as AdvancedPrintSettings['orientation'] })} options={[
          { value: 'portrait', title: 'Portrait', label: <svg width="18" height="18" viewBox="0 0 18 18" aria-label="Portrait"><rect x="4" y="1.5" width="10" height="15" fill="none" stroke="currentColor" strokeWidth="1.5" rx="1"/></svg> },
          { value: 'landscape', title: 'Landscape', label: <svg width="18" height="18" viewBox="0 0 18 18" aria-label="Landscape"><rect x="1.5" y="4" width="15" height="10" fill="none" stroke="currentColor" strokeWidth="1.5" rx="1"/></svg> },
        ]} />
        <RowNumber label="Seam allowance" value={project.productionProfile.allowanceMm} min={0} max={50} step={0.5} onChange={(allowanceMm) => updateProfile({ allowanceMm })} />
      </PrintCard>

      <PrintCard id="include" label="What to include" open={openCards.include} onToggle={toggleCard}>
        <Toggle checked={cover} onChange={setCover}>Project cover page</Toggle>
        {cover && <Toggle checked={showModelImage} onChange={setShowModelImage}>3D model image on cover</Toggle>}
        <Toggle checked={settings.showLabels} onChange={(showLabels) => updateSettings({ showLabels })}>Piece labels & IDs</Toggle>
        <Toggle checked={settings.showPageNumbers} onChange={(showPageNumbers) => updateSettings({ showPageNumbers })}>Page numbers & tile codes</Toggle>
        <Toggle checked={settings.showSafeArea} onChange={(showSafeArea) => updateSettings({ showSafeArea })}>Safe‑area guide outline</Toggle>
        <Toggle checked={settings.copyPlan} onChange={(copyPlan) => updateSettings({ copyPlan })}>Copy plan</Toggle>
      </PrintCard>

      {settings.copyPlan && <PrintCard id="copyPlan" label="Copy plan" open={openCards.copyPlan} onToggle={toggleCard}>
        <Toggle checked={settings.showCopyPlan} onChange={(showCopyPlan) => updateSettings({ showCopyPlan })}>COPY / FLIP-COPY counts</Toggle>
        <Toggle checked={settings.showChecklist} onChange={(showChecklist) => updateSettings({ showChecklist })}>Cut checklist</Toggle>
      </PrintCard>}

      <PrintCard id="colorGuide" label="Color guide" open={openCards.colorGuide} onToggle={toggleCard}>
        <RowRadio label="Mode" value={settings.colorGuideMode} onChange={(colorGuideMode) => updateSettings({ colorGuideMode })} options={[
          { value: 'swatches', title: 'Color swatches', label: 'Color swatches' },
          { value: 'text', title: 'Text only', label: 'Text only' },
        ]} />
        {settings.colorGuideMode === 'swatches' && <RowRadio label="Swatch shape" value={settings.colorSwatchShape} onChange={(colorSwatchShape) => updateSettings({ colorSwatchShape })} options={[
          { value: 'triangle', title: 'Triangle', label: 'Triangle' },
          { value: 'square', title: 'Square', label: 'Square' },
          { value: 'circle', title: 'Circle', label: 'Circle' },
        ]} />}
        {settings.colorGuideMode === 'text' && <RowRadio label="Text" value={settings.colorTextMode} onChange={(colorTextMode) => updateSettings({ colorTextMode })} options={[
          { value: 'id', title: 'Color ID', label: 'Color ID' },
          { value: 'name', title: 'Color name', label: 'Color name' },
        ]} />}
      </PrintCard>

      <PrintCard id="line" label="Line style" open={openCards.line} onToggle={toggleCard} bodyClassName="line-card-body">
        <LineRow title="Cut" value={settings.cutLine} onChange={(patch) => updateLine('cutLine', patch)} />
        <LineRow title="Stitch" value={settings.stitchLine} onChange={(patch) => updateLine('stitchLine', patch)} />
      </PrintCard>

      <PrintCard id="tiling" label="Tiling & margins" open={openCards.tiling} onToggle={toggleCard}>
        <RowNumber label="Page margin" value={settings.marginMm} min={3} max={30} step={1} onChange={(marginMm) => updateSettings({ marginMm })} />
        <RowNumber label="Overlap between tiles" value={settings.tileOverlapMm} min={3} max={20} step={1} onChange={(tileOverlapMm) => updateSettings({ tileOverlapMm })} />
        <LineRow title="Tile guide" value={settings.tileLine} onChange={(patch) => updateLine('tileLine', patch)} />
      </PrintCard>

      {issues.length > 0 && <div className="print-issues"><b>Production check</b>{issues.slice(0, 3).map((issue, index) => <span key={`${issue.stage}-${index}`}>{issue.message}</span>)}</div>}

      <button className="primary print-button" type="button" disabled={!layout.pages.length || issues.some((issue) => issue.stage === 'geometry')} onClick={printPattern}>Print / Save PDF <span>↗</span></button>
      <button className="export-button" type="button" disabled={!fullPattern.placements.length} onClick={() => downloadFullPatternSvg(fullPattern, settings, `${safeFileName(project.name)}-full-pattern.svg`)}>Export full pattern <span>.svg</span></button>
    </aside>
    <section className="print-preview"><header><div className="print-summary">{nesting ? 'Nesting with Sparrow…' : `${pageCount} ${pageCount === 1 ? 'page' : 'pages'} · ${settings.scaleCorrectionPercent.toFixed(2)}% output scale`}</div><div className="print-preview-controls"><button type="button" aria-label="Zoom out" onClick={() => setPreviewZoom((zoom) => clampZoom(zoom - 10))}>-</button>{zoomEditing ? <input className="print-zoom-input" type="number" min="1" max="300" step="1" value={previewZoom} aria-label="Zoom percentage" autoFocus onBlur={(event) => commitZoom(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') commitZoom((event.target as HTMLInputElement).value); if (event.key === 'Escape') setZoomEditing(false) }} /> : <button type="button" className="print-zoom-value" onClick={() => setZoomEditing(true)}>{previewZoom}%</button>}<button type="button" aria-label="Zoom in" onClick={() => setPreviewZoom((zoom) => clampZoom(zoom + 10))}>+</button><button type="button" aria-label={`Fit ${pagesPerRow} pages per row`} disabled={nesting || !layout.pages.length} onClick={fitRow}>{pagesPerRow} per row</button><button type="button" aria-label="Reset zoom" onClick={() => setPreviewZoom(70)}>Reset zoom</button></div><small>{paper} · {layout.paper.width} × {layout.paper.height} cm</small></header>
      {cover && showModelImage && !coverImage && <ModelSnapshot model={project.sourceMesh.model} pattern={project.pieceSet.pieces} fabrics={project.materialPlan.fabrics} previewOrientation={project.sourceMesh.previewOrientation} onCapture={setCoverImage} />}
      <div className="print-pages-zoom" style={{ zoom: `${previewZoom}%` }}><div className="print-pages pattern-pages" ref={pagesRef}>{cover && <Cover project={project} width={layout.paper.width} height={layout.paper.height} modelImage={showModelImage ? coverImage : undefined} />}{layout.pages.map((page) => <PatternPage key={page.index} page={page} width={layout.paper.width} height={layout.paper.height} settings={settings} />)}</div>

      <div className="print-pages calibration-pages"><CalibrationPage width={layout.paper.width} height={layout.paper.height} margin={settings.marginMm / 10} /></div></div>
      <div className="preview-calibration"><button type="button" className="preview-calibration-button" aria-expanded={calibrationOpen} onClick={() => setCalibrationOpen((open) => !open)}>{calibrationOpen ? 'Back to sheets' : 'Calibration'}</button>{calibrationOpen && <div className="preview-calibration-popover"><p>Print at 100% / Actual size, measure the 100 mm square, and enter its real-world size if needed.</p><label className="print-number">Measured square<div><input aria-label="Measured calibration square in millimeters" type="number" min="80" max="120" step="0.1" value={measuredMm} onChange={(event) => setMeasuredMm(event.target.value)} /><b>mm</b></div></label><div className="correction-readout"><span>Required adjustment</span><strong>{adjustment === undefined ? '-' : `${adjustment >= 0 ? '+' : ''}${adjustment.toFixed(2)}%`}</strong></div>{correction !== undefined && <p className="calibration-result">New output scale: {correction.toFixed(2)}%. {adjustment === 0 ? 'No change is needed.' : 'Apply this before printing the pattern.'}</p>}<button type="button" className="apply-correction" disabled={!correction} onClick={() => correction && updateSettings({ scaleCorrectionPercent: correction })}>Apply correction</button><button type="button" className="reset-correction" onClick={() => updateSettings({ scaleCorrectionPercent: 100 })}>Reset to 100%</button><button type="button" className="export-button calibration-button" onClick={() => window.print()}>Print calibration test <span>100 mm</span></button></div>}</div>
    </section>
  </div>
}

function PrintCard({ id, label, open, onToggle, bodyClassName, children }: { id: string; label: string; open: boolean; onToggle: (id: string) => void; bodyClassName?: string; children: ReactNode }) {
  return <section className={`print-card ${open ? 'is-open' : 'is-collapsed'}`} aria-label={`${label} settings`}>
    <header><button type="button" className="print-card-toggle" aria-expanded={open} aria-controls={`print-card-body-${id}`} onClick={() => onToggle(id)}><span className="print-card-label">{label}</span><span className="print-card-chevron" aria-hidden="true">{open ? '−' : '+'}</span></button></header>
    {open && <div id={`print-card-body-${id}`} className={`print-card-body ${bodyClassName ?? ''}`}>{children}</div>}
  </section>
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <div className="print-row">
    <div className="print-row-label"><span>{label}</span>{hint && <small>{hint}</small>}</div>
    <div className="print-row-control">{children}</div>
  </div>
}

function Toggle({ checked, onChange, children }: { checked: boolean; onChange: (value: boolean) => void; children: ReactNode }) { return <label className="print-check"><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} /> <span>{children}</span></label> }

function RowSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: readonly string[] }) {
  return <Row label={label}><select value={value} onChange={(event) => onChange(event.target.value)}>{options.map((option) => <option key={option}>{option}</option>)}</select></Row>
}

type RadioOption<V extends string> = { value: V; label: ReactNode; title?: string }
function RowRadio<V extends string>({ label, value, onChange, options }: { label: string; value: V; onChange: (value: V) => void; options: readonly RadioOption<V>[] }) {
  return <Row label={label}>
    <div className="print-radio-group" role="radiogroup" aria-label={label}>
      {options.map((option) => <label key={option.value} title={option.title} className={`print-radio ${value === option.value ? 'is-active' : ''}`}>
        <input type="radio" name={label} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} />
        <span>{option.label}</span>
      </label>)}
    </div>
  </Row>
}

function RowNumber({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (value: number) => void }) {
  return <Row label={label}>
    <label className="print-number">
      <input aria-label={`${label} in millimeters`} type="number" min={min} max={max} step={step} value={value} onChange={(event) => { const next = Number(event.target.value); if (Number.isFinite(next)) onChange(Math.min(max, Math.max(min, next))) }} />
      <b>mm</b>
    </label>
  </Row>
}

const LINE_PATTERN_OPTIONS: { value: PrintLinePattern; label: string }[] = [
  { value: 'solid', label: 'Solid' },
  { value: 'dashed', label: 'Dashed' },
  { value: 'dotted', label: 'Dotted' },
]

// Pixel-space dash pattern used only for the in-panel control preview (not the printed sheet).
const previewDash: Record<PrintLinePattern, string | undefined> = { solid: undefined, dashed: '7 5', dotted: '0.1 6' }

function LinePreview({ color, widthMm, pattern }: { color: string; widthMm: number; pattern: PrintLinePattern }) {
  const strokeWidth = Math.min(9, Math.max(1, widthMm * 3.5))
  return <svg className="print-line-preview" width="100%" height="16" aria-hidden="true" focusable="false">
    <line x1="0" y1="8" x2="100%" y2="8" stroke={color} strokeWidth={strokeWidth} strokeDasharray={previewDash[pattern]} strokeLinecap={pattern === 'dotted' ? 'round' : 'butt'} />
  </svg>
}

function LineStyleDropdown({ title, value, onChange }: { title: string; value: PrintLineSettings; onChange: (patch: Partial<PrintLineSettings>) => void }) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [menuStyle, setMenuStyle] = useState<CSSProperties | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const listboxId = useId()
  const selectedIndex = LINE_PATTERN_OPTIONS.findIndex((option) => option.value === value.pattern)

  const positionMenu = () => {
    const button = buttonRef.current
    if (!button) return
    const rect = button.getBoundingClientRect()
    setMenuStyle({ position: 'fixed', top: rect.bottom + 4, left: rect.left, width: rect.width })
  }
  const openMenu = () => { setActiveIndex(selectedIndex < 0 ? 0 : selectedIndex); positionMenu(); setOpen(true) }
  const closeMenu = (focusButton = false) => { setOpen(false); if (focusButton) buttonRef.current?.focus() }
  const choose = (pattern: PrintLinePattern) => { onChange({ pattern }); closeMenu(true) }

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => { if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  useEffect(() => {
    if (!open) return
    const reposition = () => positionMenu()
    window.addEventListener('scroll', reposition, true)
    window.addEventListener('resize', reposition)
    return () => { window.removeEventListener('scroll', reposition, true); window.removeEventListener('resize', reposition) }
  }, [open])

  useEffect(() => { if (open) menuRef.current?.focus() }, [open])

  const onMenuKeyDown = (event: ReactKeyboardEvent) => {
    const lastIndex = LINE_PATTERN_OPTIONS.length - 1
    if (event.key === 'Escape') { event.preventDefault(); closeMenu(true); return }
    if (event.key === 'ArrowDown') { event.preventDefault(); setActiveIndex((index) => Math.min(lastIndex, index + 1)); return }
    if (event.key === 'ArrowUp') { event.preventDefault(); setActiveIndex((index) => Math.max(0, index - 1)); return }
    if (event.key === 'Home') { event.preventDefault(); setActiveIndex(0); return }
    if (event.key === 'End') { event.preventDefault(); setActiveIndex(lastIndex); return }
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(LINE_PATTERN_OPTIONS[activeIndex].value); return }
    if (event.key === 'Tab') { setOpen(false) }
  }

  const onButtonKeyDown = (event: ReactKeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openMenu() }
  }

  return <div className="print-line-style-dropdown" ref={rootRef}>
    <button type="button" ref={buttonRef} className="print-line-style-trigger" aria-haspopup="listbox" aria-expanded={open} aria-label={`${title} line style`} onClick={() => (open ? closeMenu() : openMenu())} onKeyDown={onButtonKeyDown}>
      <LinePreview color={value.color} widthMm={value.widthMm} pattern={value.pattern} />
      <span className="print-line-style-trigger-caret" aria-hidden="true">▾</span>
    </button>
    {open && menuStyle && <div ref={menuRef} className="print-line-style-menu" role="listbox" id={listboxId} aria-label={`${title} line style options`} aria-activedescendant={`${listboxId}-option-${activeIndex}`} tabIndex={-1} style={menuStyle} onKeyDown={onMenuKeyDown}>
      {LINE_PATTERN_OPTIONS.map((option, index) => <div key={option.value} id={`${listboxId}-option-${index}`} role="option" aria-selected={option.value === value.pattern} className={`print-line-style-option${index === activeIndex ? ' is-active' : ''}${option.value === value.pattern ? ' is-selected' : ''}`} onPointerDown={(event) => event.preventDefault()} onMouseEnter={() => setActiveIndex(index)} onClick={() => choose(option.value)}>
        <LinePreview color={value.color} widthMm={value.widthMm} pattern={option.value} />
        <span className="print-line-style-option-label">{option.label}</span>
      </div>)}
    </div>}
  </div>
}

function LineRow({ title, value, onChange }: { title: string; value: PrintLineSettings; onChange: (patch: Partial<PrintLineSettings>) => void }) {
  return <div className="print-line-row">
    <div className="print-line-row-main">
      <span className="print-line-row-title">{title}</span>
      <label className="print-line-row-color" aria-label={`${title} color`}><input type="color" value={value.color} onChange={(event) => onChange({ color: event.target.value })} /></label>
      <label className="print-line-row-thickness" aria-label={`${title} thickness in millimeters`}>
        <input type="number" min="0.1" max="2" step="0.05" value={value.widthMm} onChange={(event) => { const widthMm = Number(event.target.value); if (Number.isFinite(widthMm)) onChange({ widthMm: Math.min(2, Math.max(.1, widthMm)) }) }} />
        <b>mm</b>
      </label>
    </div>
    <div className="print-line-row-style">
      <span className="print-sr-label">Style</span>
      <LineStyleDropdown title={title} value={value} onChange={onChange} />
    </div>
  </div>
}

const sheetStyle = (width: number, height: number) => ({ '--print-width': `${width}cm`, '--print-height': `${height}cm`, aspectRatio: `${width}/${height}` }) as CSSProperties
const dash = (line: PrintLineSettings) => line.pattern === 'dashed' ? '.14 .09' : line.pattern === 'dotted' ? '.01 .09' : 'none'
export function printVariables(settings: AdvancedPrintSettings): CSSProperties {
  return {
    '--cut-color': settings.cutLine.color, '--cut-width': settings.cutLine.widthMm / 10, '--cut-dash': dash(settings.cutLine),
    '--stitch-color': settings.stitchLine.color, '--stitch-width': settings.stitchLine.widthMm / 10, '--stitch-dash': dash(settings.stitchLine),
    '--tile-color': settings.tileLine.color, '--tile-width': settings.tileLine.widthMm / 10, '--tile-dash': dash(settings.tileLine),
  } as CSSProperties
}

function Cover({ project, width, height, modelImage }: { project: ProductionDocument; width: number; height: number; modelImage?: string }) {
  const finishedHeight = dimensionsFromFrameScale(project.sourceMesh.model, { modelToPhysicalScale: project.sourceMesh.modelToPhysicalScale }, project.sourceMesh.coordinateFrame).height
  return <article className={`print-sheet cover-sheet${modelImage ? ' has-model' : ''}`} style={sheetStyle(width, height)}>
    <div className="cover-top">
      <div className="cover-text"><span>RIVERIFY / SEWING PATTERN</span><h1>{project.name}</h1><p>{round(finishedHeight)} cm finished height</p><dl><div><dt>Pattern pieces</dt><dd>{project.pieceSet.pieces.filter((piece) => (piece.templateId ?? piece.id) === piece.id && piece.includeInPrint !== false).length}</dd></div><div><dt>Seam allowance</dt><dd>{project.productionProfile.allowanceMm} mm</dd></div></dl></div>
      <div className="cover-calibration"><div className="cover-calibration-square" /><span>5 × 5 cm</span></div>
    </div>
    {modelImage && <img className="cover-model-image" src={modelImage} alt={`3D preview of ${project.name}`} />}
  </article>

}


function SeamMarks({ marks }: { marks: SeamMark[] }) {
  if (!marks.length) return null
  return <g className="print-seam-marks">
    {marks.map((mark, idx) => {
      const hasTick = mark.tickX1 !== mark.x || mark.tickY1 !== mark.y
      return <g key={`sm-${idx}`}>
        <circle cx={mark.x} cy={mark.y} r="0.1" fill="black" className="print-cut-dot" />
        {hasTick && <line x1={mark.tickX1} y1={mark.tickY1} x2={mark.tickX2} y2={mark.tickY2} stroke="#666" strokeWidth="0.04" className="print-cut-tick" />}
        {mark.label && <text x={mark.x} y={mark.y} transform={`rotate(${Math.atan2(mark.tickY2 - mark.y, mark.tickX2 - mark.x) * 180 / Math.PI} ${mark.x} ${mark.y})`} fontSize="0.35" textAnchor="middle" dominantBaseline="hanging" dy="0.1" fill="#171917" className="print-seam-label">{mark.label}</text>}
      </g>
    })}
  </g>
}

export function PatternPage({ page, width, height, settings, idSuffix }: { page: PrintPage; width: number; height: number; settings: AdvancedPrintSettings; idSuffix?: string }) {
  const clipId = `print-page-${idSuffix ?? ''}${page.index}`, margin = settings.marginMm / 10
  // Reserve enough room for the page-number annotation.
  const annotationInset = Math.min(.35, Math.max(.3, margin / 2))
  return <article className="print-sheet pattern-sheet" style={sheetStyle(width, height)}><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Pattern page ${page.index}`}>
    <defs><clipPath id={clipId}><rect x={margin} y={margin} width={width - margin * 2} height={height - margin * 2} /></clipPath></defs>
    {settings.showSafeArea && <rect className="print-safe-area" x={margin} y={margin} width={width - margin * 2} height={height - margin * 2} />}
    <g clipPath={`url(#${clipId})`}>{page.placements.map(({ piece, x, y }) => <g key={`${piece.id}-${x}-${y}`} transform={`translate(${x} ${y})`}>
      {piece.cutPaths.map((path, index) => <path key={`cut-${index}`} d={path} className="print-cut-line" />)}
      {piece.seamPaths.map((path, index) => <path key={`seam-${index}`} d={path} className="print-seam-line" />)}
      {settings.showLabels && <>
        <g className="print-piece-label" transform={labelTransform(piece, settings)}>
          <ColorGuide piece={piece} settings={settings} />
          <text x={piece.width / 2} y={piece.height / 2} className="print-piece-name"><tspan x={piece.width / 2}>ID {piece.displayId} / {piece.name}</tspan>{settings.copyPlan && settings.showCopyPlan && <tspan x={piece.width / 2} dy=".42">{piece.copyPlan.toUpperCase()}</tspan>}</text>
          {settings.copyPlan && settings.showChecklist && <Checklist copies={piece.copies} flippedCopies={piece.flippedCopies} centerX={piece.width / 2} top={piece.height / 2 + .72} />}
        </g>
        <g className="print-direction-arrow" transform={labelTransform(piece, settings)}><DirectionArrow piece={piece} /></g>
      </>}
      <SeamMarks marks={piece.seamMarks} />
    </g>)}
</g>
    {page.tile && <TileGuides tile={page.tile} width={width} height={height} margin={margin} overlap={settings.tileOverlapMm / 10} />}
    {settings.showPageNumbers && <text x={width - margin - annotationInset} y={height - margin - annotationInset} className="page-number">{page.tile ? `${page.tile.column}.${page.tile.row} / ` : ''}{page.index}</text>}
  </svg></article>
}

// Small coordinate-axis indicator (NAP + STRETCH) drawn next to the label rows when the piece has a direction.
const DIRECTION_LENGTH = DIRECTION_ARROW.length, DIRECTION_HEAD = DIRECTION_ARROW.head
function directionArrowPaths(piece: PrintPiece): { napShaft: string; napHead: string; stretchShaft: string; stretchHeadL: string; stretchHeadR: string; napLabel: { x: number; y: number; angle: number }; stretchLabel: { x: number; y: number; angle: number } } | undefined {
  if (piece.directionAngle === undefined) return undefined
  const cx = piece.width / 2 - labelNameHalfWidth(piece) - DIRECTION_ARROW.gap - DIRECTION_LENGTH / 2, cy = piece.height / 2
  const angle = piece.directionAngle, perp = angle + Math.PI / 2
  const dx = Math.cos(angle), dy = Math.sin(angle)
  const px = Math.cos(perp), py = Math.sin(perp)
  const half = DIRECTION_LENGTH / 2

  // NAP: single-headed along grain from center outward
  const napEnd: Vec2 = [cx + dx * half, cy + dy * half]
  const napWing = (offset: number): Vec2 => [napEnd[0] - DIRECTION_HEAD * Math.cos(angle - offset), napEnd[1] - DIRECTION_HEAD * Math.sin(angle - offset)]
  const [nlx, nly] = napWing(Math.PI / 6), [nrx, nry] = napWing(-Math.PI / 6)

  // STRETCH: double-headed perpendicular through center
  const strL: Vec2 = [cx - px * half, cy - py * half], strR: Vec2 = [cx + px * half, cy + py * half]
  const strWingR = (offset: number): Vec2 => [strR[0] - DIRECTION_HEAD * Math.cos(perp - offset), strR[1] - DIRECTION_HEAD * Math.sin(perp - offset)]
  const [srlx, srly] = strWingR(Math.PI / 6), [srrx, srry] = strWingR(-Math.PI / 6)
  const strWingL = (offset: number): Vec2 => [strL[0] + DIRECTION_HEAD * Math.cos(perp - offset), strL[1] + DIRECTION_HEAD * Math.sin(perp - offset)]
  const [sllx, slly] = strWingL(Math.PI / 6), [slrx, slry] = strWingL(-Math.PI / 6)

  const tOff = 0.1
  return {
    napShaft: `M ${cx} ${cy} L ${napEnd[0]} ${napEnd[1]}`,
    napHead: `M ${nlx} ${nly} L ${napEnd[0]} ${napEnd[1]} L ${nrx} ${nry}`,
    stretchShaft: `M ${strL[0]} ${strL[1]} L ${strR[0]} ${strR[1]}`,
    stretchHeadL: `M ${sllx} ${slly} L ${strL[0]} ${strL[1]} L ${slrx} ${slry}`,
    stretchHeadR: `M ${srlx} ${srly} L ${strR[0]} ${strR[1]} L ${srrx} ${srry}`,
    napLabel: { x: cx + dx * half / 2 - dy * tOff, y: cy + dy * half / 2 + dx * tOff, angle: angle * 180 / Math.PI },
    stretchLabel: { x: cx - py * tOff, y: cy + px * tOff, angle: perp * 180 / Math.PI },
  }
}

const DIRECTION_STROKE = { fill: 'none', stroke: '#171917', strokeWidth: 0.03, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
const DIRECTION_FILL = { fill: '#171917', stroke: 'none' }
const DIRECTION_TEXT = { fill: '#171917', fontSize: DIRECTION_ARROW.fontSize, fontFamily: "'DM Mono',monospace", fontWeight: 700 as const, textAnchor: 'middle' as const, dominantBaseline: 'central' as const }
function DirectionArrow({ piece }: { piece: PrintPiece }) {
  const paths = directionArrowPaths(piece)
  if (!paths) return null
  return <g className="print-direction-arrow">
    <path d={paths.napShaft} {...DIRECTION_STROKE} /><path d={paths.napHead} {...DIRECTION_FILL} />
    <path d={paths.stretchShaft} {...DIRECTION_STROKE} /><path d={paths.stretchHeadL} {...DIRECTION_FILL} /><path d={paths.stretchHeadR} {...DIRECTION_FILL} />
    <text x={paths.napLabel.x} y={paths.napLabel.y} transform={`rotate(${paths.napLabel.angle} ${paths.napLabel.x} ${paths.napLabel.y})`} {...DIRECTION_TEXT}>NAP</text>
    <text x={paths.stretchLabel.x} y={paths.stretchLabel.y} transform={`rotate(${paths.stretchLabel.angle} ${paths.stretchLabel.x} ${paths.stretchLabel.y})`} {...DIRECTION_TEXT}>STRETCH</text>
  </g>
}


function ColorGuide({ piece, settings }: { piece: PrintPiece; settings: AdvancedPrintSettings }) {

  const cx = piece.width / 2, cy = piece.height / 2 - .65
  if (settings.colorGuideMode === 'swatches') {
    const s = .18
    if (settings.colorSwatchShape === 'triangle') return <path d={`M ${cx} ${cy - s} L ${cx + s} ${cy + s} L ${cx - s} ${cy + s} Z`} fill={piece.color} className="piece-swatch" />
    if (settings.colorSwatchShape === 'square') return <rect x={cx - s} y={cy - s} width={s * 2} height={s * 2} fill={piece.color} className="piece-swatch" />
    return <circle cx={cx} cy={cy} r={s} fill={piece.color} className="piece-swatch" />
  }
  const text = settings.colorTextMode === 'id' ? `color#${piece.fabricNumber}` : piece.fabricName
  return <text x={cx} y={cy + .06} className="color-guide-text">{text}</text>
}

function Checklist({ copies, flippedCopies, centerX, top }: { copies: number; flippedCopies: number; centerX: number; top: number }) {
  const rows = [
    ...(copies > 0 ? [{ label: 'COPY', count: copies }] : []),
    ...(flippedCopies > 0 ? [{ label: 'FLIP-COPY', count: flippedCopies }] : []),
  ]
  const box = .18, gap = .08
  let y = top
  return <g className="print-checklist">{rows.map(({ label, count }) => {
    const gridRows = Math.ceil(Math.sqrt(count)), gridCols = Math.ceil(count / gridRows)
    const gridHeight = gridRows * box + (gridRows - 1) * gap
    const startX = centerX + .12
    const boxes = Array.from({ length: count }, (_, index) => <rect key={index} x={startX + (index % gridCols) * (box + gap)} y={y + Math.floor(index / gridCols) * (box + gap)} width={box} height={box} className="print-check-box" />)
    const labelY = y + gridHeight / 2
    y += gridHeight + .1
    return <g key={label}><text x={centerX - .12} y={labelY} className="print-check-label">{label}</text>{boxes}</g>
  })}</g>
}

function TileGuides({ tile, width, height, margin, overlap }: { tile: NonNullable<PrintPage['tile']>; width: number; height: number; margin: number; overlap: number }) {
  const left = margin, right = width - margin, top = margin, bottom = height - margin
  return <g className="tile-guides">
    {tile.column > 1 && <><line x1={left + overlap} y1={top} x2={left + overlap} y2={bottom} /><text x={left + overlap + .15} y={(top + bottom) / 2} transform={`rotate(90 ${left + overlap + .15} ${(top + bottom) / 2})`}>MATCH {tile.column - 1}.{tile.row}</text></>}
    {tile.column < tile.columns && <><line x1={right - overlap} y1={top} x2={right - overlap} y2={bottom} /><text x={right - overlap - .15} y={(top + bottom) / 2} textAnchor="end" transform={`rotate(90 ${right - overlap - .15} ${(top + bottom) / 2})`}>MATCH {tile.column + 1}.{tile.row}</text></>}
    {tile.row > 1 && <><line x1={left} y1={top + overlap} x2={right} y2={top + overlap} /><text x={(left + right) / 2} y={top + overlap + .35}>MATCH {tile.column}.{tile.row - 1}</text></>}
    {tile.row < tile.rows && <><line x1={left} y1={bottom - overlap} x2={right} y2={bottom - overlap} /><text x={(left + right) / 2} y={bottom - overlap - .15}>MATCH {tile.column}.{tile.row + 1}</text></>}
  </g>
}

function CalibrationPage({ width, height, margin }: { width: number; height: number; margin: number }) {
  const safeWidth = width - margin * 2, safeHeight = height - margin * 2, squareSize = Math.min(10, safeWidth - 2, safeHeight - 4)
  const x = margin + (safeWidth - squareSize) / 2, y = margin + (safeHeight - squareSize) / 2 + .5
  const titleY = margin + .55, helpY = Math.min(height - margin - .35, y + squareSize + .9)
  return <article className="print-sheet calibration-sheet" style={sheetStyle(width, height)}><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="100 millimeter printer calibration test"><rect className="print-safe-area" x={margin} y={margin} width={safeWidth} height={safeHeight} /><text x={width / 2} y={titleY} className="calibration-title">PRINTER CALIBRATION / PRINT AT 100%</text><rect x={x} y={y} width={squareSize} height={squareSize} /><g className="calibration-ticks">{Array.from({ length: 11 }, (_, index) => <g key={index}><line x1={x + index} y1={y} x2={x + index} y2={y + (index % 5 ? .3 : .55)} /><line x1={x} y1={y + index} x2={x + (index % 5 ? .3 : .55)} y2={y + index} /></g>)}</g><text x={width / 2} y={y - .45}>100 mm</text><text x={x - .45} y={y + squareSize / 2} transform={`rotate(-90 ${x - .45} ${y + squareSize / 2})`}>100 mm</text><text x={width / 2} y={helpY} className="calibration-help">Measure both directions. They must each equal exactly 100 mm.</text></svg></article>
}

function svgStyles(settings: AdvancedPrintSettings): string {
  const rule = (line: PrintLineSettings) => `stroke:${line.color};stroke-width:${line.widthMm / 10};stroke-dasharray:${dash(line)}`
  return `.print-cut-line{fill:none;${rule(settings.cutLine)};stroke-linejoin:round}.print-seam-line{fill:none;${rule(settings.stitchLine)};stroke-linejoin:round}.piece-swatch{stroke:#111;stroke-width:.025}.print-piece-name{fill:#171917;text-anchor:middle;font:700 .28px monospace}.print-piece-name tspan+tspan{font-size:.21px;fill:#555}.calibration line{stroke:#111;stroke-width:.035}.calibration text{fill:#333;font:700 .2px monospace;text-anchor:middle}.color-guide-text{fill:#333;font:700 .2px monospace;text-anchor:middle}.tile-guides line{${rule(settings.tileLine)}}.tile-guides text{fill:#b34732;font:700 .17px monospace;text-anchor:middle}.print-cut-dot{vector-effect:non-scaling-stroke}.print-cut-tick{vector-effect:non-scaling-stroke}.print-seam-label{font-family:'DM Mono',monospace;user-select:none;pointer-events:none}`
}

function downloadFullPatternSvg(layout: FullPatternLayout, settings: AdvancedPrintSettings, fileName: string) {
  const namespace = 'http://www.w3.org/2000/svg', svg = document.createElementNS(namespace, 'svg')
  svg.setAttribute('xmlns', namespace); svg.setAttribute('width', `${layout.width}cm`); svg.setAttribute('height', `${layout.height}cm`); svg.setAttribute('viewBox', `0 0 ${layout.width} ${layout.height}`); svg.setAttribute('aria-label', 'Full-size sewing pattern')
  const style = document.createElementNS(namespace, 'style'); style.textContent = svgStyles(settings); svg.append(style)
  layout.placements.forEach(({ piece, x, y }) => svg.append(createSvgPiece(namespace, piece, x, y, settings)))
  const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml;charset=utf-8' }), link = document.createElement('a')
  link.href = URL.createObjectURL(blob); link.download = fileName; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 0)
}

function createSvgPiece(namespace: string, piece: PrintPiece, x: number, y: number, settings: AdvancedPrintSettings): SVGGElement {
  const group = document.createElementNS(namespace, 'g') as SVGGElement; group.setAttribute('transform', `translate(${x} ${y})`)
  piece.cutPaths.forEach((pathData) => group.append(svgPathElement(namespace, pathData, 'print-cut-line')))
  piece.seamPaths.forEach((pathData) => group.append(svgPathElement(namespace, pathData, 'print-seam-line')))
  if (settings.showLabels) {
    // Swatch/color text and the ID label are one grouped element, gated by the single labels toggle.
    const labelGroup = document.createElementNS(namespace, 'g') as SVGGElement; labelGroup.setAttribute('class', 'print-piece-label'); labelGroup.setAttribute('transform', labelTransform(piece, settings))
    const directionGroup = document.createElementNS(namespace, 'g') as SVGGElement; directionGroup.setAttribute('class', 'print-direction-arrow'); directionGroup.setAttribute('transform', labelTransform(piece, settings))
    const arrow = directionArrowPaths(piece)
    if (arrow) {
      const stroke = { fill: 'none', stroke: '#171917', 'stroke-width': .03, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }
      const fill = { fill: '#171917', stroke: 'none' }
      const textBase = { fill: '#171917', 'font-size': DIRECTION_ARROW.fontSize, 'font-family': "'DM Mono',monospace", 'font-weight': '700', 'text-anchor': 'middle', 'dominant-baseline': 'central' }
      const addPath = (d: string, attrs: Record<string, string | number>) => { const p = document.createElementNS(namespace, 'path'); setAttributes(p, { d, ...attrs }); directionGroup.append(p) }
      addPath(arrow.napShaft, stroke); addPath(arrow.napHead, fill)
      addPath(arrow.stretchShaft, stroke); addPath(arrow.stretchHeadL, fill); addPath(arrow.stretchHeadR, fill)
      const addText = (content: string, x: number, y: number, angle: number) => { const t = document.createElementNS(namespace, 'text'); setAttributes(t, { x, y, transform: `rotate(${angle} ${x} ${y})`, ...textBase }); t.textContent = content; directionGroup.append(t) }
      addText('NAP', arrow.napLabel.x, arrow.napLabel.y, arrow.napLabel.angle)
      addText('STRETCH', arrow.stretchLabel.x, arrow.stretchLabel.y, arrow.stretchLabel.angle)
    }

    if (settings.colorGuideMode === 'swatches') {

      const cx = piece.width / 2, cy = piece.height / 2 - .65, s = .18
      if (settings.colorSwatchShape === 'triangle') { const swatch = document.createElementNS(namespace, 'path'); setAttributes(swatch, { d: `M ${cx} ${cy - s} L ${cx + s} ${cy + s} L ${cx - s} ${cy + s} Z`, fill: piece.color, class: 'piece-swatch' }); labelGroup.append(swatch) }
      else if (settings.colorSwatchShape === 'square') { const swatch = document.createElementNS(namespace, 'rect'); setAttributes(swatch, { x: cx - s, y: cy - s, width: s * 2, height: s * 2, fill: piece.color, class: 'piece-swatch' }); labelGroup.append(swatch) }
      else { const swatch = document.createElementNS(namespace, 'circle'); setAttributes(swatch, { cx, cy, r: s, fill: piece.color, class: 'piece-swatch' }); labelGroup.append(swatch) }
    } else {
      const guide = document.createElementNS(namespace, 'text'); setAttributes(guide, { x: piece.width / 2, y: piece.height / 2 - .59, class: 'color-guide-text' }); guide.textContent = settings.colorTextMode === 'id' ? `color#${piece.fabricNumber}` : piece.fabricName; labelGroup.append(guide)
    }
    const label = document.createElementNS(namespace, 'text'); setAttributes(label, { x: piece.width / 2, y: piece.height / 2, class: 'print-piece-name' })
    const name = document.createElementNS(namespace, 'tspan'); name.setAttribute('x', String(piece.width / 2)); name.textContent = `ID ${piece.displayId} / ${piece.name}`
    label.append(name)
    if (settings.copyPlan && settings.showCopyPlan) { const cut = document.createElementNS(namespace, 'tspan'); setAttributes(cut, { x: piece.width / 2, dy: .42 }); cut.textContent = piece.copyPlan.toUpperCase(); label.append(cut) }
    labelGroup.append(label)
    group.append(labelGroup)
    if (arrow) group.append(directionGroup)
  }
  if (piece.seamMarks?.length) {
    const seamGroup = document.createElementNS(namespace, 'g')
    seamGroup.setAttribute('class', 'print-seam-marks')
    seamMarkSvg(piece.seamMarks, namespace).forEach((el) => seamGroup.append(el))
    group.append(seamGroup)
  }
  return group
}

function svgPathElement(namespace: string, pathData: string, className: string): SVGPathElement { const path = document.createElementNS(namespace, 'path') as SVGPathElement; setAttributes(path, { d: pathData, class: className }); return path }
function setAttributes(element: Element, attributes: Record<string, string | number>) { Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, String(value))) }
function safeFileName(value: string): string { return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'pattern' }
function round(value: number): number { return Math.round(value * 10) / 10 }
