import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useProjects } from '../../hooks/useProjects'
import { BrandLink } from '../layout/Header'
import { fixtureNames, fixtureSource, savedSource } from '../lab/sources'
import { PAPER_SIZES, createPrePrintLayout, resolvedPrintSettings, type PaperSize, type PrePrintSettings, type PrintPage, type ProductionDocument } from './printLayout'
import { PatternPage, pagesPerRowZoom, printVariables } from './PrintStudio'

export { pagesPerRowZoom }

const PAGES_PER_ROW = 10

export function PrePrintPage() {
  const { projects, loading } = useProjects()
  const [searchParams, setSearchParams] = useSearchParams()
  const [fixtures, setFixtures] = useState<string[]>([])
  const sources = useMemo(() => [...fixtures.map(fixtureSource), ...projects.map(savedSource)], [fixtures, projects])
  const sourceId = searchParams.get('source') ?? sources[0]?.id ?? ''
  const source = sources.find((item) => item.id === sourceId)
  const [project, setProject] = useState<ProductionDocument>()
  const [settings, setSettings] = useState<PrePrintSettings>({ paper: 'A4', allowanceMm: 10, marginMm: 8, tileOverlapMm: 6 })
  const [pages, setPages] = useState<PrintPage[]>([])
  const [pagesPerRow, setPagesPerRow] = useState(PAGES_PER_ROW)
  const [paper, setPaper] = useState<[number, number]>([21, 29.7])
  const [busy, setBusy] = useState(false)
  const [previewZoom, setPreviewZoom] = useState(70)
  const pagesRef = useRef<HTMLDivElement>(null)

  useEffect(() => { void fixtureNames().then(setFixtures) }, [])
  useEffect(() => {
    let active = true
    setProject(undefined); setPages([])
    if (!source) return () => { active = false }
    void source.load().then((loaded) => {
      if (!active) return
      setProject(loaded)
      const advanced = resolvedPrintSettings(loaded.productionProfile)
      setSettings({ paper: loaded.productionProfile.paper as PaperSize, allowanceMm: loaded.productionProfile.allowanceMm, marginMm: advanced.marginMm, tileOverlapMm: advanced.tileOverlapMm })
    }).catch((reason: unknown) => { if (active) console.error('[pre-print] Could not load selected source.', reason) })
    return () => { active = false }
  }, [source])

  useEffect(() => {
    if (!project) return
    let active = true
    setBusy(true)
    void createPrePrintLayout(project, settings).then((layout) => {
      if (!active) return
      setPages(layout.pages); setPagesPerRow(layout.blockColumns); setPaper([layout.paper.width, layout.paper.height])
    }).catch((reason: unknown) => {
      if (active) { setPages([]); console.error('[pre-print] Sparrow layout failed.', reason) }
    }).finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [project, settings])

  useEffect(() => {
    const style = document.createElement('style')
    style.textContent = `@page { size: ${paper[0]}cm ${paper[1]}cm; margin: 0; }`
    document.head.append(style)
    return () => style.remove()
  }, [paper])

  const chooseSource = (id: string) => setSearchParams(id ? { source: id } : {})
  const fitRow = () => {
    // Measure the real `.print-pages` flex container, not the preview section: flex-wrap wraps in its
    // content box. CSS `zoom` scales the container's rendered size, so read it while briefly unzoomed —
    // otherwise the answer depends on the zoom you were already at, which is why "10 per row" was
    // unreliable across screens/zoom states. clientWidth includes the container's own padding, so
    // subtract the live computed padding (it differs by breakpoint) to get the wrapping width.
    const container = pagesRef.current
    const wrapper = container?.parentElement
    if (!container || !wrapper) return
    const previousZoom = wrapper.style.zoom
    wrapper.style.zoom = '100%'
    const paddingX = parseFloat(getComputedStyle(container).paddingLeft) + parseFloat(getComputedStyle(container).paddingRight)
    const containerWidth = container.clientWidth - paddingX
    wrapper.style.zoom = previousZoom
    setPreviewZoom(pagesPerRowZoom({ containerWidth, pageWidthCm: paper[0], pagesPerRow }))
  }
  const update = <K extends keyof PrePrintSettings>(key: K, value: PrePrintSettings[K]) => setSettings((current) => ({ ...current, [key]: value }))
  const profile = project?.productionProfile
  const printSettings = profile ? { ...resolvedPrintSettings(profile), marginMm: settings.marginMm, tileOverlapMm: settings.tileOverlapMm } : undefined
  return <main className="app-shell lab-page pre-print-page" style={printSettings ? printVariables(printSettings) : undefined}>
    <header className="topbar"><BrandLink label="Back to dashboard" /><div className="lab-topbar-actions">
      <label className="lab-project-pick">Document<select aria-label="Document" value={sourceId} onChange={(event) => chooseSource(event.target.value)} disabled={!sources.length}>
        {!sources.length && <option value="">No documents available</option>}
        {!!fixtures.length && <optgroup label="test_file">{fixtures.map((name) => <option key={name} value={`fixture:${name}`}>{name}</option>)}</optgroup>}
        {!!projects.length && <optgroup label="Saved projects">{projects.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</optgroup>}
      </select></label>
      {source && !source.id.startsWith('fixture:') && <Link className="project-import" to={`/workspace/${source.id}`}>Open project</Link>}
    </div></header>
    <div className="pre-print-layout">
      <aside className="print-controls">
        <header className="print-controls-header"><h2>Pre-print test</h2><p>Sparrow layout · temporary settings</p></header>
        <label>Paper size<select aria-label="Paper size" value={settings.paper} onChange={(event) => update('paper', event.target.value as PaperSize)}>{Object.keys(PAPER_SIZES).map((size) => <option key={size}>{size}</option>)}</select></label>
        <label>Seam allowance (mm)<input aria-label="Seam allowance in millimeters" type="number" min="0" max="50" step="0.5" value={settings.allowanceMm} onChange={(event) => update('allowanceMm', Math.max(0, Math.min(50, Number(event.target.value))))} /></label>
        <label>Page margin (mm)<input aria-label="Page margin in millimeters" type="number" min="0" max="100" step="0.5" value={settings.marginMm} onChange={(event) => update('marginMm', Math.max(0, Math.min(100, Number(event.target.value))))} /></label>
        <label>Tile overlap (mm)<input aria-label="Tile overlap in millimeters" type="number" min="0" max="50" step="0.5" value={settings.tileOverlapMm} onChange={(event) => update('tileOverlapMm', Math.max(0, Math.min(50, Number(event.target.value))))} /></label>
        {loading && <p role="status">Reading saved projects…</p>}
        {!loading && !sources.length && <p>Nothing to preview yet. <Link to="/new">Create a project</Link></p>}
        <button type="button" className="export-button" disabled={!pages.length || busy} onClick={() => requestAnimationFrame(() => window.print())}>Print / Save PDF</button>
      </aside>
      <section className="print-preview" aria-label="Pre-print preview">
        <header><div className="print-summary">{busy ? 'Nesting with Sparrow…' : `${pages.length} ${pages.length === 1 ? 'page' : 'pages'}`}</div><div className="print-preview-controls"><button type="button" aria-label="Zoom out" onClick={() => setPreviewZoom((zoom) => Math.max(10, zoom - 10))}>−</button><span className="print-zoom-value">{previewZoom}%</span><button type="button" aria-label="Zoom in" onClick={() => setPreviewZoom((zoom) => Math.min(300, zoom + 10))}>+</button></div><div className="print-preview-controls"><button type="button" aria-label={`Fit ${pagesPerRow} pages per row`} disabled={!pages.length || busy} onClick={fitRow}>{pagesPerRow} per row</button></div><small>{settings.paper} · {paper[0]} × {paper[1]} cm</small></header>
        {printSettings && <div className="print-pages-zoom" style={{ zoom: `${previewZoom}%` }}><div className="print-pages pattern-pages" ref={pagesRef}>{pages.map((page) => <PatternPage key={page.index} page={page} width={paper[0]} height={paper[1]} settings={printSettings} />)}</div></div>}
      </section>
    </div>
  </main>
}