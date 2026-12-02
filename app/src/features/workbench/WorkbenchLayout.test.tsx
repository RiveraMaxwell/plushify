import { cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WorkbenchLayout } from './WorkbenchLayout'
import { WORKSPACE_TOOLS } from './toolRegistry'

const showcase = WORKSPACE_TOOLS.find((entry) => entry.id === 'Showcase')!
const printTool = WORKSPACE_TOOLS.find((entry) => entry.id === 'Print')!

function layout(props: Partial<Parameters<typeof WorkbenchLayout>[0]> = {}) {
  const { container } = render(<MemoryRouter><WorkbenchLayout activeTool={showcase} onChooseTool={vi.fn()} inspector={<p>Inspector</p>} viewport={<div className="viewport">Viewport</div>} {...props} /></MemoryRouter>)
  return { container, shell: container.querySelector<HTMLElement>('.editor-shell')! }
}
// CSS grid auto-placement follows in-flow children, which is exactly what focus mode must not disturb.
const columns = (shell: Element) => Array.from(shell.children).map((child) => child.className)

afterEach(cleanup)

describe('WorkbenchLayout', () => {
  it('shows the inspector with its resize handle and no second collapse control', () => {
    const { container, shell } = layout()
    expect(shell.className).toBe('editor-shell')
    expect(container.querySelector('.editor-info .editor-info-resizer')).toBeInTheDocument()
    expect(container.querySelector('.editor-info-toggle')).not.toBeInTheDocument()
    expect(columns(shell)).toEqual(['editor-nav', 'editor-info', 'viewport'])
  })

  // App.css hides the inspector by collapsing its grid track to 0, which only works while the
  // section stays mounted: unmounting it would make the viewport the second in-flow child and drop
  // it into that 0-width track, so focusing would look like a no-op.
  it('collapses the inspector track without unmounting the inspector', () => {
    const { container, shell } = layout({ viewportFocus: true })
    expect(shell.classList.contains('info-hidden')).toBe(true)
    expect(container.querySelector('.editor-info')).toBeInTheDocument()
    expect(columns(shell)).toEqual(['editor-nav', 'editor-info', 'viewport'])
  })

  it('renders the HUD inside the shell so it can be pinned to the viewport corner', () => {
    const { shell } = layout({ hud: <div className="editor-hud"><button type="button">⛶</button></div> })
    expect(shell.querySelector('.editor-hud')).toBeInTheDocument()
    // App.css positions it with calc(48px + var(--editor-info-width) + 18px), which only resolves
    // while the HUD is a descendant of the element carrying the custom property.
    expect(shell.style.getPropertyValue('--editor-info-width')).toBeTruthy()
  })

  it('drops the inspector column entirely for the print tool, focus or not', () => {
    const { container, shell } = layout({ activeTool: printTool, viewportFocus: true })
    expect(shell.className).toBe('editor-shell print-view')
    expect(container.querySelector('.editor-info')).not.toBeInTheDocument()
    expect(columns(shell)).toEqual(['editor-nav', 'viewport'])
  })
})
