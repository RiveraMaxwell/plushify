import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { ProjectScene } from '../../types/project'
import { parseScenePackage, validateScenePackage, type SceneAxis, type SceneConfig } from '../preview/scenePackage'
import { activeProjectScene, addProjectScene, createProjectScene, removeProjectScene, scenePackageBytes, type ProjectSceneSelection } from '../preview/projectScenes'

/** The package the viewport is showing: unzipped, validated, with a URL the GLB loader can fetch. */
export interface ActiveScene {
  id: string
  name: string
  config: SceneConfig
  url: string
}

/** Where the project's scenes live — the project document — and how a change is written back. */
export interface SceneStorage {
  scenes: ProjectScene[]
  /** The scene the viewport shows by default, or null for none. */
  sceneId: string | null
  /** Importing, deleting and choosing all go through here; the project's autosave persists it. */
  store: (selection: ProjectSceneSelection) => void
}

export interface SceneLibrary extends SceneStorage {
  activeScene: ActiveScene | null
  /**
   * Whether the tool on screen works in a scene. False means the flyout hides the scene lists and the
   * provider loads nothing, so tools that work on the flat pattern render the plain backdrop.
   */
  scenesEnabled: boolean
  /**
   * Centimetres per plush-model unit — `sourceMesh.modelToPhysicalScale`, the model's own scale. A
   * scene package is authored in metres while the model is in whatever units its file used, and both
   * are drawn in one world: this is the bridge, so a prop asked for 180 cm measures 180 cm beside a
   * plush calibrated to 180 cm instead of the two coming out at different sizes.
   */
  centimetresPerUnit: number
  /** Built-in backdrop index; the plain look used whenever no scene is showing. */
  backdropIndex: number
  setBackdropIndex: (index: number) => void
  /** Preset packages shipped with the app. Choosing one only previews it — nothing is stored. */
  presets: { id: string; name: string }[]
  /**
   * The shipped preset being previewed, or `null` for the project's own scene — the plain look.
   * Session-only: a preset never lands in the project.
   */
  presetId: string | null
  /** Custom-object name → target size in centimetres, along that object's chosen axis. Session-only. */
  customSizes: Record<string, number>
  /** Custom-object name → the axis its size is measured along; height until it is given one. */
  customAxes: Record<string, SceneAxis>
  /** Custom-object name → its authored size in centimetres, measured from the loaded GLB. */
  customBases: Record<string, number>
  /** The plush-position marker the plush currently stands on, or null for the scene default. */
  plushPositionOverride: string | null
  importErrors: string[]
  importScene: (file: File) => Promise<void>
  /** Makes an imported scene the one the project shows by default; saved with the project. */
  selectScene: (id: string) => void
  /** `null` goes back to the project's own scene; an id previews a shipped package. */
  choosePreset: (id: string | null) => void
  /** Removes an imported scene from the project — the only way a scene leaves the document. */
  deleteScene: (id: string) => void
  setCustomSize: (name: string, centimetres: number) => void
  setCustomAxis: (name: string, axis: SceneAxis) => void
  reportCustomBase: (name: string, centimetres: number) => void
  selectPlushPosition: (name: string | null) => void
}

/**
 * Preset packages shipped with the app. They live under `src/assets/scenes` (not `public/`, which Vite
 * cannot glob), so adding one is a file drop — no manifest, no code change. Note the relative pattern and
 * the `assetsInclude` entries in both Vite configs: an absolute `/src/…` pattern emits a Windows path Vite
 * cannot resolve, and without `assetsInclude` it tries to parse the zip as JavaScript.
 */
const PRESETS = Object.entries(import.meta.glob('../../assets/scenes/*.zip', { eager: true, import: 'default' })).map(([path, url]) => ({
  id: path.split('/').pop()!.replace(/\.zip$/, ''),
  name: path.split('/').pop()!.replace(/\.zip$/, '').replace(/[-_]/g, ' '),
  url: url as string,
}))

const SceneContext = createContext<SceneLibrary | undefined>(undefined)

export function SceneProvider({ scenes, sceneId, store, enabled, centimetresPerUnit, children }: SceneStorage & { enabled: boolean, centimetresPerUnit: number, children: ReactNode }) {
  const [backdropIndex, setBackdropIndex] = useState(0)
  const [customSizes, setCustomSizes] = useState<Record<string, number>>({})
  const [customAxes, setCustomAxes] = useState<Record<string, SceneAxis>>({})
  const [customBases, setCustomBases] = useState<Record<string, number>>({})
  const [plushPositionOverride, setPlushPositionOverride] = useState<string | null>(null)
  const [importErrors, setImportErrors] = useState<string[]>([])
  const [activeScene, setActiveScene] = useState<ActiveScene | null>(null)
  // Which preset is showing, if any. Session-only: a preset is previewed, never written to the project.
  const [presetId, setPresetId] = useState<string | null>(null)
  const projectScene = activeProjectScene(scenes, sceneId)
  const preset = presetId ? PRESETS.find((entry) => entry.id === presetId) ?? null : null

  /** Unzips a package and reports why it cannot be used; null means "do not take this one". */
  const acceptPackage = useCallback((bytes: Uint8Array) => {
    try {
      const pkg = parseScenePackage(bytes)
      const errors = validateScenePackage(pkg)
      setImportErrors(errors)
      return errors.length ? null : pkg
    } catch (error) {
      setImportErrors([error instanceof Error ? error.message : 'Could not read that scene package.'])
      return null
    }
  }, [])

  /**
   * One place loads whatever is showing: a shipped preset over the network, or the project's own scene
   * out of its data URL. Either way the renderer only ever receives a blob URL. A tool that does not do
   * scene work keeps `enabled` false, so nothing is fetched or unzipped there.
   */
  const sourceKey = enabled ? preset?.id ?? projectScene?.id ?? null : null
  const sourceName = preset?.name ?? projectScene?.name ?? ''
  const sourcePackage = preset ? null : projectScene?.package ?? null
  useEffect(() => {
    if (!sourceKey) { setActiveScene(null); setImportErrors([]); return }
    let cancelled = false
    let url: string | null = null
    void (async () => {
      let bytes: Uint8Array | null = null
      if (sourcePackage) bytes = scenePackageBytes(sourcePackage)
      else if (preset) {
        try { bytes = new Uint8Array(await (await fetch(preset.url)).arrayBuffer()) } catch { bytes = null }
      }
      if (cancelled) return
      if (!bytes) { setImportErrors([`The scene "${sourceName}" is not a readable scene package.`]); setActiveScene(null); return }
      const pkg = acceptPackage(bytes)
      if (!pkg) { setActiveScene(null); return }
      url = URL.createObjectURL(new Blob([pkg.geometry], { type: 'model/gltf-binary' }))
      setActiveScene({ id: sourceKey, name: sourceName, config: pkg.config, url })
    })()
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url) }
  }, [acceptPackage, enabled, preset, sourceKey, sourceName, sourcePackage])

  // Choosing a project scene is a document change: it becomes the scene the project opens on.
  const selectScene = useCallback((id: string) => {
    store({ scenes, sceneId: id })
    setPresetId(null)
    setPlushPositionOverride(null)
  }, [scenes, store])

  // Presets are session-only: `null` goes back to the project's own scene and an id previews a shipped
  // package. Nothing here touches the project document.
  const choosePreset = useCallback((id: string | null) => {
    setPresetId(id)
    setPlushPositionOverride(null)
  }, [])

  const importScene = useCallback(async (file: File) => {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const pkg = acceptPackage(bytes)
      if (pkg) {
        store(addProjectScene(scenes, createProjectScene(pkg.config.name || file.name.replace(/\.zip$/i, ''), bytes)))
        setPresetId(null)
      }
    } catch (error) {
      setImportErrors([error instanceof Error ? error.message : 'Could not read that file.'])
    }
  }, [acceptPackage, scenes, store])

  const removeScene = useCallback((id: string) => {
    store(removeProjectScene(scenes, sceneId, id))
    if (id === sceneId) setPlushPositionOverride(null)
  }, [sceneId, scenes, store])

  const setCustomSize = useCallback((name: string, centimetres: number) => {
    setCustomSizes((current) => ({ ...current, [name]: centimetres }))
  }, [])

  const setCustomAxis = useCallback((name: string, axis: SceneAxis) => {
    setCustomAxes((current) => ({ ...current, [name]: axis }))
  }, [])

  const reportCustomBase = useCallback((name: string, centimetres: number) => {
    setCustomBases((current) => (current[name] === centimetres ? current : { ...current, [name]: centimetres }))
  }, [])

  const value: SceneLibrary = {
    scenes, sceneId, activeScene, presets: PRESETS, presetId, backdropIndex, customSizes, customAxes, customBases, plushPositionOverride, importErrors, store, centimetresPerUnit,
    importScene, selectScene, choosePreset, setBackdropIndex, deleteScene: removeScene, setCustomSize, setCustomAxis, reportCustomBase, selectPlushPosition: setPlushPositionOverride, scenesEnabled: enabled,
  }
  return <SceneContext.Provider value={value}>{children}</SceneContext.Provider>
}

export function useSceneMode() {
  return useContext(SceneContext)
}

/** Lets a consumer outside the provider destructure without optional chaining. */
export const EMPTY_SCENE_LIBRARY: SceneLibrary = {
  scenes: [], sceneId: null, activeScene: null, presets: [], presetId: null, backdropIndex: 0, customSizes: {}, customAxes: {}, customBases: {}, plushPositionOverride: null, importErrors: [], store: () => {}, scenesEnabled: false, centimetresPerUnit: 100,
  importScene: async () => {}, selectScene: () => {}, choosePreset: () => {}, setBackdropIndex: () => {}, deleteScene: () => {}, setCustomSize: () => {}, setCustomAxis: () => {}, reportCustomBase: () => {}, selectPlushPosition: () => {},
}
