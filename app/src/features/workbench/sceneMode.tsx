import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { deleteScene, listScenes, saveScene, type StoredScene } from '../../persistence/database'
import { parseScenePackage, validateScenePackage } from '../preview/scenePackage'

export interface SceneLibrary {
  scenes: StoredScene[]
  activeSceneId: string | null
  activeScene: StoredScene | null
  /** Built-in backdrop index; the "Default" choice when no imported scene is active. */
  backdropIndex: number
  setBackdropIndex: (index: number) => void
  /** Preset packages shipped with the app; choosing one imports it on the spot. */
  presets: { id: string; name: string }[]
  /** Custom-object name → percentage of its Blender base scale. Session-only. */
  customScales: Record<string, number>
  importErrors: string[]
  importScene: (file: File) => Promise<void>
  selectScene: (id: string | null) => void
  choosePreset: (id: string) => Promise<void>
  deleteScene: (id: string) => Promise<void>
  setCustomScale: (name: string, percent: number) => void
}

/**
 * Preset packages shipped with the app. They live under `src/assets/scenes` (not `public/`, which
 * Vite cannot glob), so adding one is a file drop — no manifest, no code change.
 */
const PRESETS = Object.entries(import.meta.glob('/src/assets/scenes/*.zip', { eager: true, query: '?url', import: 'default' })).map(([path, url]) => ({
  id: path.split('/').pop()!.replace(/\.zip$/, ''),
  name: path.split('/').pop()!.replace(/\.zip$/, '').replace(/[-_]/g, ' '),
  url: url as string,
}))

const SceneContext = createContext<SceneLibrary | undefined>(undefined)

export function SceneProvider({ children }: { children: ReactNode }) {
  const [scenes, setScenes] = useState<StoredScene[]>([])
  const [activeSceneId, setActiveSceneId] = useState<string | null>(null)
  const [backdropIndex, setBackdropIndex] = useState(0)
  const [customScales, setCustomScales] = useState<Record<string, number>>({})
  const [importErrors, setImportErrors] = useState<string[]>([])

  useEffect(() => {
    // ponytail: rows written before the glb column existed carry only the zip, so the GLB is
    // re-extracted on load. Cost is one unzip per stale row, once. Upgrade path is a Dexie
    // version upgrade that backfills the column in IndexedDB instead of at read time.
    void listScenes().then(async (rows) => {
      const repaired = await Promise.all(rows.map(async (row) => {
        if (row.glb) return row
        const pkg = parseScenePackage(new Uint8Array(await row.zip.arrayBuffer()))
        return { ...row, glb: new Blob([pkg.geometry], { type: 'model/gltf-binary' }) }
      }))
      setScenes(repaired)
    })
  }, [])

  const importScene = useCallback(async (file: File) => {
    try {
      const buffer = new Uint8Array(await file.arrayBuffer())
      const pkg = parseScenePackage(buffer)
      const errors = validateScenePackage(pkg)
      setImportErrors(errors)
      if (errors.length) return
      const scene: StoredScene = {
        id: `scene-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: pkg.config.name || file.name.replace(/\.zip$/i, ''),
        zip: new Blob([buffer], { type: 'application/zip' }),
        glb: new Blob([pkg.geometry], { type: 'model/gltf-binary' }),
        config: pkg.config,
        createdAt: new Date().toISOString(),
      }
      await saveScene(scene)
      setScenes((current) => [scene, ...current])
      setActiveSceneId(scene.id)
    } catch (error) {
      setImportErrors([error instanceof Error ? error.message : 'Could not read that scene package.'])
    }
  }, [])

  // Presets are chosen the same way as imports: unzip, validate, store. The stored row is what
  // the viewport renders, so a preset and an import are indistinguishable downstream.
  const choosePreset = useCallback(async (id: string) => {
    const preset = PRESETS.find((entry) => entry.id === id)
    if (!preset) return
    const existing = scenes.find((scene) => scene.id === `preset:${id}`)
    if (existing) { setActiveSceneId(existing.id); return }
    try {
      const response = await fetch(preset.url)
      const buffer = new Uint8Array(await response.arrayBuffer())
      const pkg = parseScenePackage(buffer)
      const errors = validateScenePackage(pkg)
      setImportErrors(errors)
      if (errors.length) return
      const scene: StoredScene = {
        id: `preset:${id}`,
        name: preset.name,
        zip: new Blob([buffer], { type: 'application/zip' }),
        glb: new Blob([pkg.geometry], { type: 'model/gltf-binary' }),
        config: pkg.config,
        createdAt: new Date().toISOString(),
      }
      await saveScene(scene)
      setScenes((current) => [scene, ...current])
      setActiveSceneId(scene.id)
    } catch (error) {
      setImportErrors([error instanceof Error ? error.message : `Could not load the ${preset.name} preset.`])
    }
  }, [scenes])

  const removeScene = useCallback(async (id: string) => {
    await deleteScene(id)
    setScenes((current) => current.filter((scene) => scene.id !== id))
    setActiveSceneId((current) => (current === id ? null : current))
  }, [])

  const setCustomScale = useCallback((name: string, percent: number) => {
    setCustomScales((current) => ({ ...current, [name]: percent }))
  }, [])

  const activeScene = useMemo(() => scenes.find((scene) => scene.id === activeSceneId) ?? null, [activeSceneId, scenes])
  const value: SceneLibrary = {
    scenes, activeSceneId, activeScene, presets: PRESETS, backdropIndex, customScales, importErrors,
    importScene, selectScene: setActiveSceneId, choosePreset, setBackdropIndex, deleteScene: removeScene, setCustomScale,
  }
  return <SceneContext.Provider value={value}>{children}</SceneContext.Provider>
}

export function useSceneMode() {
  return useContext(SceneContext)
}

/** Lets a consumer outside the provider destructure without optional chaining. */
export const EMPTY_SCENE_LIBRARY: SceneLibrary = {
  scenes: [], activeSceneId: null, activeScene: null, presets: [], backdropIndex: 0, customScales: {}, importErrors: [],
  importScene: async () => {}, selectScene: () => {}, choosePreset: async () => {}, setBackdropIndex: () => {}, deleteScene: async () => {}, setCustomScale: () => {},
}
