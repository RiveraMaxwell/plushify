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

  it('offers one None plus the shipped presets as session-only choices', () => {
    // Presets are a preview: None goes back to the project's own scene, and a shipped package is
    // fetched on the fly. Neither is written to the project. Default and None used to sit side by
    // side and looked like the same choice, so there is only one of them now.
    const strip = appSource.slice(appSource.indexOf('className="viewport-tools"'))
    expect(strip).toContain('scene.presets.map(')
    expect(strip).toContain('choosePreset(preset.id)')
    expect(strip).toContain('choosePreset(null)')
    expect(strip).not.toContain("choosePreset('default')")
    expect(strip).not.toContain('>Default</button>')
    // The imported packages are the project's own, and the only rows that can be deleted.
    expect(strip).toContain('Project scenes')
    expect(strip).toContain('scenes.map(')
    expect(strip).toContain('deleteScene(row.id)')
    expect(strip).toContain('accept=".zip"')
    expect(strip).toContain('scene-import-error')
  })

  it('shows the scene lists only in the tools that work in a scene', () => {
    // The cut/pattern/material tools read the flat pattern, so a scene there is clutter and a needless
    // fetch: the flyout's lists hang off the provider's flag and the provider itself loads nothing.
    const strip = appSource.slice(appSource.indexOf('className="viewport-tools"'))
    expect(strip).toContain('{scenesEnabled && <>')
    expect(appSource).toContain("const SCENE_TOOLS: readonly WorkspaceToolId[] = ['Showcase', 'Size']")
    expect(appSource).toContain('enabled={sceneTool}')
    const provider = readFileSync(sourcePath('features/workbench/sceneMode.tsx'), 'utf8')
    expect(provider).toContain('const sourceKey = enabled ? preset?.id ?? projectScene?.id ?? null : null')
  })

  it('keeps presets out of the document, so only imports are project scenes', () => {
    // The provider is the only writer. If a preset choice reached the store, a shipped package would
    // be saved into the project (and into the exported .riverify) on a single click.
    const provider = readFileSync(sourcePath('features/workbench/sceneMode.tsx'), 'utf8')
    const choosePreset = provider.slice(provider.indexOf('const choosePreset'), provider.indexOf('const importScene'))
    expect(choosePreset).not.toContain('store(')
    // `null` is the project's own scene, and the only built-in choice the list can carry.
    expect(provider).toContain('const projectScene = activeProjectScene(scenes, sceneId)')
    expect(provider).toContain("const [presetId, setPresetId] = useState<string | null>(null)")
  })

  it('resolves a dropped scene preset package to a fetchable URL', () => {
    // Two things break this silently, so both are pinned here: an absolute `/src/…` glob pattern
    // emits a Windows path Vite cannot resolve, and without `assetsInclude` Vite parses the zip as
    // JavaScript. Presets are the only way a shipped scene reaches the flyout.
    expect(readFileSync(sourcePath('features/workbench/sceneMode.tsx'), 'utf8')).toContain("import.meta.glob('../../assets/scenes/*.zip', { eager: true, import: 'default' })")
    for (const config of ['vite.config.ts', 'vitest.config.ts']) {
      expect(readFileSync(join(process.cwd(), config), 'utf8')).toContain("assetsInclude: ['**/*.zip']")
    }
  })

  it('keeps the project scenes in the document instead of a local scene store', () => {
    // Scenes are project data now: the provider writes them back through a document command, so they
    // are autosaved, undoable and exported with the project. The old Dexie scene library is gone.
    expect(appSource).toContain("store={(selection) => dispatchSoon({ type: 'replace-scenes', ...selection })}")
    expect(appSource).not.toContain('listScenes')
    expect(appSource).not.toContain('saveScene')
  })

  it('keeps prop sizes out of the scene flyout', () => {
    // The flyout imports and picks scenes, nothing else: a marked prop is resized from the
    // reference-size control, which sits beside the human one.
    const flyout = appSource.slice(appSource.indexOf('viewport-tool-menu scene'), appSource.indexOf('{boundsScale && <ViewportTool'))
    expect(flyout).toContain('choosePreset(preset.id)')
    expect(flyout).not.toContain('updateCustomSize')
    expect(flyout).not.toContain('scene-scale-row')
  })

  it('gives every marked prop a reference-size control with its own axis', () => {
    // The same widget as "Human reference", one per marked object, in the corner that control
    // occupies when no scene is active; X/Y/Z picks the axis the size is measured along.
    expect(appSource).toContain('className="scene-size-controls"')
    expect(appSource).toContain('className="scene-size-axis"')
    expect(appSource).toContain('SCENE_AXES.map(')
    expect(appSource).toContain('setCustomAxis(name, option)')
    expect(appSource).toContain('customAxes={customAxes}')
  })

  it('lifts the plush onto its scene marker by the model frame offset', () => {
    // A scene marker is the surface the plush stands on, but the imported mesh is normalised around
    // its centre, so the model frame offset must still lift the base onto that surface. Dropping it
    // (anchoring to marker.position alone) sank the plush half its height into the marker.
    expect(appSource).toContain('const modelOffset: Vec3 = modelFrame?.offset ?? [0, 0, 0]')
    expect(appSource).toContain('plushAnchor.position[1] * sceneUnit + modelOffset[1]')
  })

  it('puts the scene into the plush model\'s units instead of sharing a world at two scales', () => {
    // Scene packages are authored in metres; the plush is drawn in the units its OBJ used. A prop and
    // the plush both asked for 180 cm used to arrive an arbitrary factor apart — one world unit of
    // scene against one unit of model — so the bridge has to cover the whole scene group and the
    // marker the plush stands on, and the prop measurement has to use the model's own cm/unit.
    expect(appSource).toContain('const sceneUnit = sceneUnitInModelUnits(centimetresPerUnit)')
    expect(appSource).toContain('<group scale={sceneUnit}>')
    expect(appSource).toContain('centimetresPerUnit={centimetresPerUnit}')
    expect(appSource).toContain('centimetresPerUnit={activeProject.sourceMesh?.modelToPhysicalScale ?? 100}')
    expect(readFileSync(sourcePath('features/preview/SceneModel.tsx'), 'utf8')).toContain('const base = (box.max[axis] - box.min[axis]) * centimetresPerUnit')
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
