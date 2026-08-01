import { useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { WORKSPACE_TOOLS, type WorkspaceToolDescriptor, type WorkspaceToolId } from './toolRegistry'

interface WorkbenchLayoutProps {
  activeTool: WorkspaceToolDescriptor
  onChooseTool: (tool: WorkspaceToolId) => void
  inspector: ReactNode
  viewport: ReactNode
}

export function WorkbenchLayout({ activeTool, onChooseTool, inspector, viewport }: WorkbenchLayoutProps) {
  const [panelWidth, setPanelWidth] = useState(360)
  const [panelHidden, setPanelHidden] = useState(false)
  const outputOnly = activeTool.id === 'produce'

  function resizePanel(event: ReactPointerEvent<HTMLDivElement>) {
    const startX = event.clientX, startWidth = panelWidth
    event.currentTarget.setPointerCapture(event.pointerId)
    const move = (moveEvent: PointerEvent) => setPanelWidth(Math.min(620, Math.max(270, startWidth + moveEvent.clientX - startX)))
    const stop = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop) }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
  }

  const style = { '--editor-info-width': `${panelWidth}px` } as CSSProperties
  return <main className={`${outputOnly ? 'editor-shell print-view' : 'editor-shell'}${panelHidden && !outputOnly ? ' info-hidden' : ''}`} style={style}>
    <aside className="editor-nav" aria-label="Workspace tools"><Link className="brand editor-brand" to="/" aria-label="Back to projects"><span className="brand-mark"><span className="brand-logo">S</span><span className="brand-back" aria-hidden="true">←</span></span><span className="brand-tooltip">Back to projects</span></Link>{WORKSPACE_TOOLS.map((tool) => <button className={activeTool.id === tool.id ? 'active' : ''} key={tool.id} type="button" aria-label={`${tool.group}: ${tool.label}`} title={`${tool.group}: ${tool.label}`} onClick={() => onChooseTool(tool.id)}><img src={tool.icon} alt="" /><span className="nav-tooltip">{tool.group} · {tool.label}</span></button>)}</aside>
    {!outputOnly && <><section className="editor-info">{inspector}<div className="editor-info-resizer" role="separator" aria-label="Resize inspector panel" aria-orientation="vertical" onPointerDown={resizePanel} /></section><button className="editor-info-toggle" type="button" aria-label={panelHidden ? 'Show inspector panel' : 'Hide inspector panel'} aria-expanded={!panelHidden} onClick={() => setPanelHidden((hidden) => !hidden)}><span>{panelHidden ? '>' : '<'}</span></button></>}
    {viewport}
  </main>
}