import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { isPatternTemplate, type DecorationAsset, type ProjectScene, type StoredStudioDocument, type StudioDocument } from '../types/project'
import { scenePackageBytes, scenePackageDataUrl } from '../features/preview/projectScenes'
import { migrateDocument, toStoredDocument } from './migrateDocument'
import { MAX_PROJECT_FILE_BYTES, parseProjectFile, type ImportedProject } from './projectImport'

const LEGACY_MAGIC = strToU8('RIVERIFY2')
const SALT_LENGTH = 16
const IV_LENGTH = 12
const PBKDF2_ITERATIONS = 150_000

interface ArchiveAsset {
  id: string
  name: string
  path: string
  mimeType: string
  width: number
  height: number
}

interface ArchiveScene {
  id: string
  name: string
  path: string
  createdAt: string
}

interface ArchiveManifest {
  format: 'riverify-archive'
  formatVersion: 5
  generator: { name: 'Riverify'; version: string }
  exportedAt: string
  files: Record<string, string>
  checksums: Record<string, string>
  assets: ArchiveAsset[]
  /** Project scenes, one zip entry each — the same scene package the Blender add-on writes. */
  scenes?: ArchiveScene[]
}

interface Version3ArchiveManifest extends Omit<ArchiveManifest, 'formatVersion'> { formatVersion: 3 }
/** Version 4 predates scenes: it has neither a `scenes` array nor the zip entries to fill one. */
interface Version4ArchiveManifest extends Omit<ArchiveManifest, 'formatVersion' | 'scenes'> { formatVersion: 4, scenes?: never }
/** The manifest shapes that share the current document layout: 5 carries scenes, 4 predates them. */
type Schema3ArchiveManifest = ArchiveManifest | Version4ArchiveManifest
interface LegacyArchiveManifest extends Omit<ArchiveManifest, 'formatVersion' | 'checksums'> { formatVersion: 2 }

export interface ArchiveSummary {
  pieces: number
  fabrics: number
  markingImages: number
  estimatedBytes: number
}

export function archiveSummary(project: StudioDocument): ArchiveSummary {
  return {
    pieces: project.pieceSet.pieces.filter(isPatternTemplate).length,
    fabrics: project.materialPlan.fabrics.length,
    markingImages: project.decorationLayer.assets.length,
    estimatedBytes: JSON.stringify(project).length,
  }
}

export async function createProjectArchive(project: StudioDocument, appVersion = '0.0.0'): Promise<Uint8Array> {
  const files: Record<string, Uint8Array> = {}
  const current = migrateDocument(project)
  const assets = current.decorationLayer.assets.map((asset) => archiveAsset(asset, files))
  const scenes = (current.scenes ?? []).map((scene) => archiveScene(scene, files))
  const document = toStoredDocument(current)
  const paths = { document: 'document/schema-3.json' }
  // Both the artwork and the scene packages leave the document as real zip entries: the JSON keeps
  // the rows and the manifest carries the paths, exactly as it does for a marking image.
  files[paths.document] = jsonBytes({
    ...document,
    decorationLayer: { ...document.decorationLayer, assets: document.decorationLayer.assets.map(({ image: _image, ...asset }) => asset) },
    scenes: (document.scenes ?? []).map(({ package: _package, ...scene }) => scene),
  })
  const checksums: Record<string, string> = {}
  for (const [path, bytes] of Object.entries(files)) checksums[path] = await sha256(bytes)
  const manifest: ArchiveManifest = { format: 'riverify-archive', formatVersion: 5, generator: { name: 'Riverify', version: appVersion }, exportedAt: new Date().toISOString(), files: paths, checksums, assets, scenes }
  files['manifest.json'] = jsonBytes(manifest)
  return zipSync(files, { level: 6 })
}

export async function parseProjectData(data: ArrayBuffer | Uint8Array, legacyPassword?: string): Promise<ImportedProject> {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data)
  if (bytes.length > MAX_PROJECT_FILE_BYTES) throw new Error('This project file is larger than the 25 MB import limit.')
  if (hasMagic(bytes)) return parseLegacyArchive(bytes, legacyPassword)
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return parseCurrentArchive(bytes)
  return parseProjectFile(strFromU8(bytes))
}

async function parseLegacyArchive(bytes: Uint8Array, password?: string): Promise<ImportedProject> {
  if (!password) throw new Error('This legacy encrypted archive requires its original password.')
  const minimum = LEGACY_MAGIC.length + SALT_LENGTH + IV_LENGTH + 16
  if (bytes.length < minimum) throw new Error('This Riverify archive is incomplete or damaged.')
  const salt = bytes.slice(LEGACY_MAGIC.length, LEGACY_MAGIC.length + SALT_LENGTH)
  const iv = bytes.slice(LEGACY_MAGIC.length + SALT_LENGTH, LEGACY_MAGIC.length + SALT_LENGTH + IV_LENGTH)
  const encrypted = bytes.slice(LEGACY_MAGIC.length + SALT_LENGTH + IV_LENGTH)
  let compressed: Uint8Array
  try {
    const key = await deriveKey(password, salt, ['decrypt'])
    compressed = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, encrypted))
  } catch { throw new Error('This file uses a different password, or the archive is damaged.') }
  let files: Record<string, Uint8Array>
  try { files = unzipSync(compressed) } catch { throw new Error('The decrypted Riverify archive is not valid ZIP data.') }
  const manifest = readJson<LegacyArchiveManifest>(files, 'manifest.json')
  if (manifest.format !== 'riverify-archive' || manifest.formatVersion !== 2) throw new Error(`Unsupported Riverify archive version: ${String(manifest.formatVersion)}.`)
  return restoreProject(files, manifest)
}

async function parseCurrentArchive(bytes: Uint8Array): Promise<ImportedProject> {
  let files: Record<string, Uint8Array>
  try { files = unzipSync(bytes) } catch { throw new Error('This Riverify archive is not valid ZIP data.') }
  const manifest = readJson<Schema3ArchiveManifest | Version3ArchiveManifest>(files, 'manifest.json')
  if (manifest.format !== 'riverify-archive' || (manifest.formatVersion !== 3 && manifest.formatVersion !== 4 && manifest.formatVersion !== 5)) throw new Error(`Unsupported Riverify archive version: ${String(manifest.formatVersion)}.`)
  for (const [path, expected] of Object.entries(manifest.checksums)) {
    const actual = await sha256(requiredFile(files, path))
    if (actual !== expected) throw new Error(`Archive entry ${path} failed its integrity check.`)
  }
  return manifest.formatVersion === 3 ? restoreProject(files, manifest) : restoreSchema3Project(files, manifest)
}

function restoreSchema3Project(files: Record<string, Uint8Array>, manifest: Schema3ArchiveManifest): ImportedProject {
  const document = readJson<StoredStudioDocument>(files, manifest.files.document)
  const assets = manifest.assets.map((asset) => restoreAsset(asset, files))
  const scenes = restoreScenes(document, manifest, files)
  const now = new Date().toISOString()
  return { project: migrateDocument({ ...document, id: crypto.randomUUID(), createdAt: now, updatedAt: now, scenes, decorationLayer: { ...document.decorationLayer, assets } }), source: 'riverify', warnings: [], details: { container: 'archive', formatVersion: manifest.formatVersion, schemaVersion: document.schemaVersion, generatorVersion: manifest.generator.version } }
}

/** Re-attaches the packages to the rows the document JSON kept, in the document's own order. */
function restoreScenes(document: StoredStudioDocument, manifest: Schema3ArchiveManifest, files: Record<string, Uint8Array>): ProjectScene[] {
  return (document.scenes ?? []).map((scene) => {
    const archived = (manifest.scenes ?? []).find((candidate) => candidate.id === scene.id)
    if (!archived) throw new Error(`The archive is missing the package for scene "${scene.name}".`)
    return { id: scene.id, name: scene.name, createdAt: scene.createdAt, package: scenePackageDataUrl(requiredFile(files, archived.path)) }
  })
}

function restoreProject(files: Record<string, Uint8Array>, manifest: Version3ArchiveManifest | LegacyArchiveManifest): ImportedProject {
  const metadata = readJson<Record<string, unknown>>(files, manifest.files.metadata)
  const markingAssets = manifest.assets.map((asset) => restoreAsset(asset, files))
  const project = {
    ...metadata,
    model: readJson(files, manifest.files.model), pattern: readJson(files, manifest.files.pattern),
    colors: readJson(files, manifest.files.colors), markings: readJson(files, manifest.files.markings),
    settings: readJson(files, manifest.files.settings), markingAssets,
  }
  const imported = parseProjectFile(JSON.stringify(project))
  return { ...imported, source: 'riverify', warnings: [], details: { container: 'archive', formatVersion: manifest.formatVersion, schemaVersion: Number(metadata.schemaVersion) || 1, generatorVersion: manifest.generator.version } }
}

function archiveScene(scene: ProjectScene, files: Record<string, Uint8Array>): ArchiveScene {
  const bytes = scenePackageBytes(scene.package)
  if (!bytes) throw new Error(`The scene "${scene.name}" is not a readable scene package.`)
  const safeId = scene.id.replace(/[^a-z0-9_-]/gi, '_') || 'scene'
  const path = `scenes/${safeId}.zip`
  files[path] = bytes
  return { id: scene.id, name: scene.name, path, createdAt: scene.createdAt }
}

function archiveAsset(asset: DecorationAsset, files: Record<string, Uint8Array>): ArchiveAsset {
  const decoded = decodeDataUrl(asset.image)
  const extension = decoded.mimeType === 'image/png' ? 'png' : 'svg'
  const safeId = asset.id.replace(/[^a-z0-9_-]/gi, '_') || 'asset'
  const path = `assets/markings/${safeId}.${extension}`
  files[path] = decoded.bytes
  return { id: asset.id, name: asset.name, path, mimeType: decoded.mimeType, width: asset.width, height: asset.height }
}

function restoreAsset(asset: ArchiveAsset, files: Record<string, Uint8Array>): DecorationAsset {
  const bytes = requiredFile(files, asset.path)
  const encoded = asset.mimeType === 'image/png' ? bytesToBase64(bytes) : encodeURIComponent(strFromU8(bytes))
  const image = asset.mimeType === 'image/png' ? `data:${asset.mimeType};base64,${encoded}` : `data:${asset.mimeType},${encoded}`
  return { id: asset.id, name: asset.name, image, width: asset.width, height: asset.height }
}

function decodeDataUrl(value: string): { mimeType: 'image/png' | 'image/svg+xml'; bytes: Uint8Array } {
  const match = /^data:(image\/(?:png|svg\+xml))(;base64)?,(.*)$/is.exec(value)
  if (!match) throw new Error('A marking image is not a supported PNG or SVG data URL.')
  const mimeType = match[1].toLowerCase() as 'image/png' | 'image/svg+xml'
  return { mimeType, bytes: match[2] ? base64ToBytes(match[3]) : strToU8(decodeURIComponent(match[3])) }
}

async function deriveKey(password: string, salt: Uint8Array, usages: KeyUsage[]): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', strToU8(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: ownedBuffer(salt), iterations: PBKDF2_ITERATIONS }, material, { name: 'AES-GCM', length: 256 }, false, usages)
}

function readJson<T>(files: Record<string, Uint8Array>, path: string): T {
  try { return JSON.parse(strFromU8(requiredFile(files, path))) as T } catch (reason) { if (reason instanceof SyntaxError) throw new Error(`Archive entry ${path} is not valid JSON.`); throw reason }
}
function requiredFile(files: Record<string, Uint8Array>, path: string): Uint8Array { const file = files[path]; if (!file) throw new Error(`The Riverify archive is missing ${path}.`); return file }
function jsonBytes(value: unknown): Uint8Array { return strToU8(JSON.stringify(value, null, 2)) }
function hasMagic(bytes: Uint8Array): boolean { return bytes.length >= LEGACY_MAGIC.length && LEGACY_MAGIC.every((value, index) => bytes[index] === value) }
async function sha256(value: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', ownedBuffer(value)))
  return [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}
function base64ToBytes(value: string): Uint8Array { const binary = atob(value); return Uint8Array.from(binary, (character) => character.charCodeAt(0)) }
function bytesToBase64(value: Uint8Array): string { let binary = ''; value.forEach((byte) => { binary += String.fromCharCode(byte) }); return btoa(binary) }
export function ownedBuffer(value: Uint8Array): ArrayBuffer { return Uint8Array.from(value).buffer }