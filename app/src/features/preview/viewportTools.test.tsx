import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ViewportTool } from '../../App'

/**
 * The viewport display toggles moved out of the camera panel into an icon-only strip, so each one
 * must still expose its wording to assistive tech even though no text is visible. The grid also
 * now starts hidden.
 */

afterEach(cleanup)

describe('ViewportTool', () => {
  it('exposes the wording as an accessible name while showing only the icon', () => {
    render(<ViewportTool icon="▦" label="Grid off" active={false} onClick={vi.fn()} />)

    const button = screen.getByRole('button', { name: 'Grid off' })
    // The glyph is decorative: the accessible name must come from the label, not the icon.
    expect(button).toHaveAccessibleName('Grid off')
    expect(button.querySelector('b')).toHaveAttribute('aria-hidden', 'true')
    expect(button).toHaveAttribute('aria-pressed', 'false')
  })

  it('reports pressed state so the icon-only control is not the sole state cue', () => {
    render(<ViewportTool icon="▦" label="Grid on" active onClick={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Grid on' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('toggles through its click handler and renders an optional submenu', () => {
    const onClick = vi.fn()
    render(<ViewportTool icon="◐" label="Stretch heatmap" active onClick={onClick}><div>modes</div></ViewportTool>)

    fireEvent.click(screen.getByRole('button', { name: 'Stretch heatmap' }))
    expect(onClick).toHaveBeenCalledOnce()
    expect(screen.getByText('modes')).toBeInTheDocument()
  })
})

/**
 * ponytail: source-text scan for the wiring below — cheaper than mounting <Canvas> (jsdom has no
 * WebGL, which is why no test here renders Preview). Ceiling: it checks App.tsx text only. Upgrade
 * path is a real render assertion once the suite can run a GL context.
 */
// This suite runs in jsdom (for the render tests), where import.meta.url is not a file: URL,
// so source files are read relative to the Vitest root instead.
const sourcePath = (name: string) => join(process.cwd(), 'src', name)
const appSource = readFileSync(sourcePath('App.tsx'), 'utf8')

describe('viewport defaults and layout', () => {
  it('starts with the grid hidden', () => {
    expect(appSource).toContain('const [showGrid, setShowGrid] = useState(false)')
  })

  it('leaves only the gizmo and microwave inside the camera panel', () => {
    const panel = appSource.slice(appSource.indexOf('className="camera-panel"'), appSource.indexOf('className="viewport-tools"'))
    expect(panel).toContain('<NavigationGizmo')
    expect(panel).toContain("'microwave'")
    // Every other control moved to the strip, so no other toggle may remain in the panel.
    expect(panel).not.toContain('ViewportTool')
    expect(panel).not.toContain('setShowGrid')
  })

  it('drives every moved control through the icon-only ViewportTool', () => {
    const strip = appSource.slice(appSource.indexOf('className="viewport-tools"'))
    const labels = ['Mirror: ', 'Show info', 'Stretch heatmap', 'Scene', 'Dimensions ', 'Rotate mode', 'Symmetry: ', 'Fur quality']
    labels.forEach((label) => expect(strip).toContain(label))
    expect(strip.match(/<ViewportTool/g)).toHaveLength(labels.length)
  })

  it('merges grid and backdrop into one scene flyout', () => {
    // The two former standalone buttons now live inside a single Scene menu's children.
    const strip = appSource.slice(appSource.indexOf('className="viewport-tools"'))
    expect(strip).toContain('Scene: grid')
    expect(strip).toContain('viewport-tool-menu scene')
    expect(strip).toContain('setShowGrid')
    expect(strip).toContain('setBackdropIndex')
  })

  it('offers presets, imported scenes and a per-prop size slider', () => {
    // The flyout is the scene library's only entry point: Default presets, shipped presets,
    // imported packages with a delete button, and a resize slider for each marked prop.
    const strip = appSource.slice(appSource.indexOf('className="viewport-tools"'))
    expect(strip).toContain('scene.presets.map(')
    expect(strip).toContain('scenes.map(')
    expect(strip).toContain('choosePreset(preset.id)')
    expect(strip).toContain('scene-scale-row')
    expect(strip).toContain('accept=".zip"')
    expect(strip).toContain('scene-import-error')
  })

  it('shows a "not available" notice when the archived stretch heatmap is clicked', () => {
    // The feature was archived: the button stays, but it only opens a notice popup.
    expect(appSource).toContain("currently heatmap doesn't available")
    expect(appSource).toContain('setHeatmapNoticeVisible')
    expect(appSource).not.toContain('ActiveHeatmap')
    expect(appSource).not.toContain('setShowQuality')
  })

  it('offers the stretch heatmap button only in the Cutter viewport', () => {
    // Preview gates the button behind an opt-in flag; only the Cutter's viewport passes it.
    expect(appSource).toContain('{showStretchHeatmap && <ViewportTool')
    expect(readFileSync(sourcePath(join('features', 'workbench', 'tools', 'CutTool.tsx')), 'utf8')).toContain('showStretchHeatmap')
  })

  it('no longer paints the untoggleable CSS grid over the viewport', () => {
    const css = readFileSync(sourcePath('App.css'), 'utf8')
    const viewport = css.slice(css.indexOf('.viewport:after'), css.indexOf('.empty-preview'))
    expect(viewport).toContain('radial-gradient')
    expect(viewport).not.toContain('linear-gradient')
  })

  it('gates the whole coat on one viewport Show fur toggle and keeps seams under it', () => {
    // Fur is a single global display switch (no per-fabric enable): the coat renders only while
    // showFur is on, and the sewn-seam overlay is hidden whenever a coat is present, so seams sit
    // under the fur. The old seam-lift / x-ray path is gone from the source.
    expect(appSource).toContain('const [showFur, setShowFur] = useState(true)')
    expect(appSource).toContain('const furActive = showFur && !neutralColor && !seamEdges && shouldRenderFurShell(fabrics)')
    const seamLine = appSource.split('\n').find((line) => line.includes('geometry={seamGeometry.regular}')) ?? ''
    expect(seamLine).toContain('!seamEdges && !furShell')
    expect(appSource).not.toContain('seamLift')
    expect(appSource).not.toContain('smoothedNormals')
    expect(appSource).toContain('Show fur:')
  })
})
