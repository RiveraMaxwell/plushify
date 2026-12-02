import type { ProjectScene } from '../../types/project'

/**
 * Scenes the project owns, as opposed to the shipped presets. They are stored as the add-on's zip in
 * a data URL, so this module is the only place that has to know that — the provider reads bytes it
 * hands to `parseScenePackage`, and the archive writer unwraps them into real `.zip` entries.
 */
const PACKAGE_PREFIX = 'data:application/zip;base64,'
const PACKAGE_DATA_URL = /^data:application\/zip;base64,(.*)$/s

/** Base64 in chunks: one `fromCharCode` call per 32 KB keeps a multi-megabyte package off the stack. */
export function scenePackageDataUrl(bytes: Uint8Array): string {
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000))
  }
  return `data:application/zip;base64,${btoa(binary)}`
}

/** The stored bytes, or null when the value is not a package data URL this app wrote. */
export function scenePackageBytes(value: string): Uint8Array | null {
  const match = PACKAGE_DATA_URL.exec(value)
  if (!match) return null
  try {
    return Uint8Array.from(atob(match[1]), (character) => character.charCodeAt(0))
  } catch {
    return null
  }
}

/** Shape-only check: normalizing a document must not decode megabytes to look at a header. */
export function isProjectScene(value: unknown): value is ProjectScene {
  const scene = value as Partial<ProjectScene> | null
  return Boolean(scene) && typeof scene?.id === 'string' && typeof scene.name === 'string' && typeof scene.createdAt === 'string' && typeof scene.package === 'string' && scene.package.startsWith(PACKAGE_PREFIX)
}

/** A project scene from a package that has already been read and validated. */
export function createProjectScene(name: string, bytes: Uint8Array): ProjectScene {
  return { id: crypto.randomUUID(), name, package: scenePackageDataUrl(bytes), createdAt: new Date().toISOString() }
}

export interface ProjectSceneSelection {
  scenes: ProjectScene[]
  sceneId: string | null
}

/** Adds a scene and shows it: importing a package is always an intent to look at it. */
export function addProjectScene(scenes: ProjectScene[], scene: ProjectScene): ProjectSceneSelection {
  return { scenes: [...scenes, scene], sceneId: scene.id }
}

/** Removes a scene; the pointer falls back to the first scene left, or to none when that was the last. */
export function removeProjectScene(scenes: ProjectScene[], sceneId: string | null, id: string): ProjectSceneSelection {
  const remaining = scenes.filter((scene) => scene.id !== id)
  return { scenes: remaining, sceneId: sceneId === id ? remaining[0]?.id ?? null : sceneId }
}

/**
 * The scene the viewport shows. An explicit null means none; anything else falls back to the first
 * scene, so a project whose pointer is missing or stale still opens on the scene it does have.
 */
export function activeProjectScene(scenes: ProjectScene[], sceneId: string | null | undefined): ProjectScene | null {
  if (sceneId === null) return null
  return scenes.find((scene) => scene.id === sceneId) ?? scenes[0] ?? null
}

/** The pointer the document should carry for the scenes it has, so a loaded project has no stale id. */
export function sceneIdFor(scenes: ProjectScene[], sceneId: string | null | undefined): string | null {
  return activeProjectScene(scenes, sceneId)?.id ?? null
}
