import { useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { WORKSPACE_TOOLS, type WorkspaceToolDescriptor, type WorkspaceToolId } from './toolRegistry'

interface WorkbenchLayoutProps {
  activeTool: WorkspaceToolDescriptor
  onChooseTool: (tool: WorkspaceToolId) => void
  inspector: ReactNode
  viewport: ReactNode
  /** Editor overlay controls; positioned against the viewport by App.css, so it lives here. */
  hud?: ReactNode
  /** Viewport focus: collapses the inspector column so the 3D view takes its space. */
  viewportFocus?: boolean
}

export function WorkbenchLayout({ activeTool, onChooseTool, inspector, viewport, hud, viewportFocus = false }: WorkbenchLayoutProps) {
  const [panelWidth, setPanelWidth] = useState(360)
  const outputOnly = activeTool.outputOnly === true
  const hidden = viewportFocus || outputOnly

  function resizePanel(event: ReactPointerEvent<HTMLDivElement>) {
    const startX = event.clientX, startWidth = panelWidth
    event.currentTarget.setPointerCapture(event.pointerId)
    const move = (moveEvent: PointerEvent) => setPanelWidth(Math.min(620, Math.max(270, startWidth + moveEvent.clientX - startX)))
    const stop = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop) }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
  }

  const style = { '--editor-info-width': `${panelWidth}px` } as CSSProperties
  return <main className={`${outputOnly ? 'editor-shell print-view' : 'editor-shell'}${hidden && !outputOnly ? ' info-hidden' : ''}`} style={style}>
    <aside className="editor-nav" aria-label="Workspace tools"><Link className="brand editor-brand brand-swap" to="/" aria-label="Back to dashboard"><span className="brand-mark"><img className="brand-logo" src="/brand-mark.svg" alt="" /><span className="brand-back" aria-hidden="true">←</span></span><span className="brand-tooltip">Back to dashboard</span></Link>{WORKSPACE_TOOLS.map((tool) => <button className={activeTool.id === tool.id ? 'active' : ''} key={tool.id} type="button" aria-label={tool.railLabel} title={tool.railLabel} onClick={() => onChooseTool(tool.id)}><img src={tool.icon} alt="" /></button>)}<Link className="editor-wiki-link" to="/wiki" aria-label="Wiki" title="Wiki"><img src="/editor-icons/wiki.svg" alt="" /></Link></aside>
    {/* The inspector stays mounted while hidden: App.css sizes the shell as three grid columns
        (rail | inspector | viewport) and hides the middle one with `info-hidden`, which sets the
        track to 0 and the section to `visibility: hidden`. Unmounting the section here would make
        the viewport the second grid child, landing it in that 0-width track instead of the wide one.
        The only control for this is the viewport HUD button / F - a panel-edge handle could not work
        below 850px, where this panel stacks instead of sitting beside the viewport. */}
    {!outputOnly && <section className="editor-info">{inspector}<div className="editor-info-resizer" role="separator" aria-label="Resize inspector panel" aria-orientation="vertical" onPointerDown={resizePanel} /></section>}
    {viewport}
    {hud}
  </main>
}