/**
 * Container validation for cloud uploads (design §5). Pure: bytes in, verdict out.
 * The app has the same rules in app/src/persistence/ (parseCurrentArchive); once the cloud ships,
 * move them into one shared module and import it from both sides — until then this file is the
 * server's copy of the four checks that matter.
 */
import { fail } from './errors.ts'
import { readZip } from './zip.ts'

export const MAX_CLOUD_BYTES = 15 * 1024 * 1024
export const MAX_UNCOMPRESSED = 40 * 1024 * 1024
export const MAX_ENTRIES = 200
export const MAX_RATIO = 20

const LOCKED_MAGIC = 'RIVERIFY3'
const LOCKED_HEADER_BYTES = 39
const LOCKED_HEADER_VERSION = 1
const LOCKED_KDF_PBKDF2 = 1
const ARCHIVE_FORMAT = 'riverify-archive'
/**
 * v5 is what the app exports today; v4 ships the same schema-3 document layout, so real archives
 * from before scenes existed validate identically. v3 and older are refused: their document is not
 * schema-3, and only the client importer can make sense of them.
 */
const ACCEPTED_FORMAT_VERSIONS = [4, 5]
const DOCUMENT_SCHEMA_VERSION = 3
const ENTRY_PATH = /^[a-z0-9][a-z0-9._/-]{0,120}$/

export interface ValidatedContainer {
  kind: 'archive' | 'locked'
  /** Shown in the gallery; "Locked project" when the bytes are opaque. */
  name: string
  hasPassword: boolean
  sha256: string
}

export async function validateUpload(bytes: Uint8Array, filename: string): Promise<ValidatedContainer> {
  if (bytes.length === 0) fail('invalid_body', 'The upload is empty.')
  if (bytes.length > MAX_CLOUD_BYTES) fail('too_large', `Cloud saves are limited to ${MAX_CLOUD_BYTES / 1024 / 1024} MB.`, MAX_CLOUD_BYTES)
  if (!filename.toLowerCase().endsWith('.riverify')) fail('wrong_type', 'Cloud saves accept .riverify files only.')

  const sha256 = await sha256Hex(bytes)
  if (startsWith(bytes, LOCKED_MAGIC)) {
    // Opaque from here on: no name, no thumbnail, no structure. The client decrypts.
    if (bytes.length < LOCKED_HEADER_BYTES + 16 + 1) fail('corrupt', 'The locked archive is incomplete.')
    if (bytes[9] !== LOCKED_HEADER_VERSION) fail('corrupt', `Unsupported locked archive version: ${bytes[9]}.`)
    if (bytes[10] !== LOCKED_KDF_PBKDF2) fail('corrupt', `Unsupported key derivation: ${bytes[10]}.`)
    return { kind: 'locked', name: 'Locked project', hasPassword: true, sha256 }
  }
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) fail('not_riverify', 'That file is not a Riverify project archive.')

  const files = readZip(bytes, { maxEntries: MAX_ENTRIES, maxUncompressed: MAX_UNCOMPRESSED, maxRatio: MAX_RATIO })
  for (const name of files.keys()) assertEntryPath(name)

  const manifestBytes = files.get('manifest.json')
  if (!manifestBytes) fail('not_riverify', 'The archive has no manifest.')
  const manifest = parseJson(manifestBytes, 'The archive manifest is not valid JSON.')
  if (!isRecord(manifest) || manifest.format !== ARCHIVE_FORMAT) fail('not_riverify', 'That file is not a Riverify project archive.')
  if (!ACCEPTED_FORMAT_VERSIONS.includes(manifest.formatVersion as number)) fail('not_riverify', `Cloud saves accept archive versions ${ACCEPTED_FORMAT_VERSIONS.join(' and ')} only (this one is ${String(manifest.formatVersion)}).`)

  const checksums = isRecord(manifest.checksums) ? manifest.checksums : undefined
  if (!checksums) fail('corrupt', 'The archive manifest has no checksums.')
  for (const [path, expected] of Object.entries(checksums)) {
    assertEntryPath(path)
    const entry = files.get(path)
    if (!entry) fail('corrupt', `The archive is missing ${path}.`)
    if (typeof expected !== 'string' || (await sha256Hex(entry)) !== expected) fail('bad_checksum', `Archive entry ${path} failed its integrity check.`)
  }

  const documentPath = isRecord(manifest.files) && typeof manifest.files.document === 'string' ? manifest.files.document : undefined
  if (!documentPath) fail('corrupt', 'The archive manifest does not name its document.')
  return { kind: 'archive', name: documentName(files.get(documentPath)), hasPassword: false, sha256 }
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', Uint8Array.from(bytes).buffer))
  return [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

function documentName(bytes: Uint8Array | undefined): string {
  if (!bytes) fail('corrupt', 'The archive is missing its document.')
  const document = parseJson(bytes, 'The archive document is not valid JSON.')
  if (!isRecord(document) || document.schemaVersion !== DOCUMENT_SCHEMA_VERSION) fail('corrupt', 'The archive does not contain a schema-3 document.')
  if (!isRecord(document.sourceMesh) || !isRecord(document.pieceSet) || !isRecord(document.materialPlan)) fail('corrupt', 'The archive document is incomplete.')
  const name = typeof document.name === 'string' ? document.name.trim().slice(0, 120) : ''
  if (!name) fail('corrupt', 'The archive document has no project name.')
  return name
}

function assertEntryPath(path: string): void {
  if (!ENTRY_PATH.test(path) || path.split('/').includes('..') || path.includes('//')) fail('bad_entry', `The archive entry ${path} has an illegal path.`)
}

function parseJson(bytes: Uint8Array, message: string): unknown {
  try { return JSON.parse(new TextDecoder().decode(bytes)) } catch { return fail('corrupt', message) }
}

function startsWith(bytes: Uint8Array, text: string): boolean {
  if (bytes.length < text.length) return false
  for (let index = 0; index < text.length; index += 1) if (bytes[index] !== text.charCodeAt(index)) return false
  return true
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
