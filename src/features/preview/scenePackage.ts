import { strFromU8, unzipSync } from 'fflate'
import type { Vec3 } from '../../types/project'

export const SCENE_FORMAT = 'riverify-scene'
export const SCENE_FORMAT_VERSION = 3

/**
 * Suffix the Blender add-on names a marker object with: ".spot" on a plush position (the scene's
 * default one is `default.spot`, authored from a sphere; every alternate spot is a cone), ".custom"
 * on a prop. Marker objects are ordinary objects in the GLB, so this name is also how the app finds
 * the node a marker belongs to.
 */
const MARKER_SUFFIX = /\.(spot|custom)$/

/** The name as authored, without the marker suffix, for display. */
export function sceneMarkerDisplayName(name: string): string {
  return name.replace(MARKER_SUFFIX, '')
}

/**
 * The axis a marked prop is measured and resized along. A viewport choice, not package data: it
 * lives beside the marker types so the app, the scene library and the renderer share one type.
 */
export type SceneAxis = 'x' | 'y' | 'z'

export interface SceneMarker {
  name?: string
  position: Vec3
  /** [x, y, z, w] quaternion. */
  rotation: [number, number, number, number]
  baseScale?: number
}

export interface SceneConfig {
  format: string
  formatVersion: number
  name: string
  /** Exactly one, or none. Never an array — see validateScenePackage. */
  plush?: SceneMarker | SceneMarker[]
  customObjects?: SceneMarker[]
  /** Extra plush positions — clickable spots the plush can be moved to. */
  plushPositions?: SceneMarker[]
}

export interface ScenePackage {
  config: SceneConfig
  /** Raw GLB bytes; the caller turns them into a blob URL for the loader. */
  geometry: Uint8Array<ArrayBuffer>
}

/**
 * Unzips a Riverify scene package. The Blender add-on writes scene.glb + scene.json; this reads
 * them back. Throws on a package that is not even shaped like one — validation of the *contents*
 * is a separate pass so the UI can list errors instead of catching an exception.
 */
export function parseScenePackage(bytes: Uint8Array): ScenePackage {
  const files = unzipSync(bytes)
  const json = files['scene.json']
  if (!json) throw new Error('This scene package has no scene.json.')
  let config: unknown
  try {
    config = JSON.parse(strFromU8(json))
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error('The scene.json in this package is not valid JSON.')
    throw error
  }
  const geometry = files['scene.glb'] ?? files['scene.gltf']
  if (!geometry) throw new Error('This scene package has no scene.glb.')
  // Copy into a fresh Uint8Array so the element buffer is a real ArrayBuffer (not ArrayBufferLike),
  // which is what Blob and the GLB loader accept downstream.
  return { config: config as SceneConfig, geometry: new Uint8Array(geometry) }
}

/**
 * Every reason this package cannot be used, or an empty array. The plush position is a singleton:
 * Blender refuses a second marker, and this check refuses a hand-edited package that smuggles one
 * in, so the rule cannot be bypassed on the way to the viewport.
 */
export function validateScenePackage(pkg: ScenePackage): string[] {
  const errors: string[] = []
  const { config } = pkg
  if (config.format !== SCENE_FORMAT) errors.push(`Unexpected scene format "${config.format ?? 'none'}" — expected "${SCENE_FORMAT}".`)
  if (config.formatVersion !== SCENE_FORMAT_VERSION) errors.push(`Unsupported scene version ${String(config.formatVersion ?? 'none')} — expected ${SCENE_FORMAT_VERSION}.`)
  if (Array.isArray(config.plush)) errors.push('This scene has more than one plush position; only one is allowed.')
  if (config.plush) errors.push(...validateMarker('plush position', Array.isArray(config.plush) ? config.plush[0] : config.plush))
  for (const object of config.customObjects ?? []) {
    if (!object.name) errors.push('A custom object has no name; the viewport resizes props by name.')
    errors.push(...validateMarker(`custom object "${object.name ?? 'unnamed'}"`, object))
  }
  for (const object of config.plushPositions ?? []) {
    if (!object.name) errors.push('A plush position has no name; the viewport lists spots by name.')
    errors.push(...validateMarker(`plush position "${object.name ?? 'unnamed'}"`, object))
  }
  return errors
}

function validateMarker(label: string, marker: SceneMarker): string[] {
  const errors: string[] = []
  if (!isTriple(marker.position)) errors.push(`The ${label} position must be three numbers.`)
  if (!isQuadruple(marker.rotation)) errors.push(`The ${label} rotation must be four numbers (a quaternion).`)
  return errors
}

function isTriple(value: unknown): value is Vec3 {
  return Array.isArray(value) && value.length === 3 && value.every((entry) => typeof entry === 'number')
}

function isQuadruple(value: unknown): value is [number, number, number, number] {
  return Array.isArray(value) && value.length === 4 && value.every((entry) => typeof entry === 'number')
}
