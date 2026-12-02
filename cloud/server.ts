/**
 * Cloud save API — prototype of the server in app/docs/CLOUD_SAVE_DESIGN.md §6.
 * node:http + fetch only: no framework, no npm dependency. The cloudId in the URL is the sole
 * credential, so there is no auth middleware, no write key and no account table (design §3).
 *
 * Difference from the final server: metadata lives in Maps, not SQLite, and Telegram message ids
 * live in the driver. Same routes, same status codes, so the client can be written against this.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { isApiError, STATUS, fail } from './errors.ts'
import { pruneVersions } from './retention.ts'
import { MemoryStore, type ObjectStore } from './store.ts'
import { notify, telegramConfigured, TelegramStore } from './telegram.ts'
import { MAX_CLOUD_BYTES, sha256Hex, validateUpload } from './validate.ts'

const CLOUD_ID_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const CLOUD_ID_LENGTH = 26
const THUMBNAIL_LIMIT = 512 * 1024
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const PROJECT_MIME = 'application/vnd.riverify.project'

export interface VersionRow {
  version: number
  key: string
  /** Opaque storage handle for these bytes: a Telegram file_id. Never sent to clients. */
  ref: string
  name: string
  filename: string
  bytes: number
  sha256: string
  hasPassword: boolean
  createdAt: string
  /** Caption facts the client sent with this upload. Absent for uploads that sent none. */
  meta?: CloudMeta
}

/**
 * Display facts for the vault message. Client-supplied, so it is only ever rendered: the server
 * never keys, authorises or files anything by these values.
 */
export interface CloudMeta {
  /** The client's local project id (workspace URL UUID). Metadata, not a credential. */
  projectId?: string
  pieces?: number
  colors?: number
  /** Centimetres, length × width × height, matching the app's Size workspace. */
  size?: [number, number, number]
  pages?: number
}

export interface ProjectRow {
  cloudId: string
  name: string
  bytes: number
  sha256: string
  version: number
  hasPassword: boolean
  createdAt: string
  updatedAt: string
  versions: VersionRow[]
  thumbnailKey?: string
  meta?: CloudMeta
}

export interface ServerOptions {
  store: ObjectStore
  origin?: string
  invite?: string
  port: number
  retentionDays: number
  concurrency: number
  queueMax: number
  queueWaitMs: number
  now: () => number
  sweep: boolean
}

export interface RunningServer {
  url: string
  projects: Map<string, ProjectRow>
  close: () => Promise<void>
}
export async function startServer(overrides: Partial<ServerOptions> = {}): Promise<RunningServer> {
  const options: ServerOptions = {
    store: overrides.store ?? createStore(),
    origin: overrides.origin,
    invite: overrides.invite,
    port: overrides.port ?? 0,
    retentionDays: overrides.retentionDays ?? 30,
    concurrency: overrides.concurrency ?? 3,
    queueMax: overrides.queueMax ?? 16,
    queueWaitMs: overrides.queueWaitMs ?? 120_000,
    now: overrides.now ?? Date.now,
    sweep: overrides.sweep ?? false,
  }
  const store = options.store
  const projects = new Map<string, ProjectRow>()
  const gate = new Gate(options.concurrency, options.queueMax, options.queueWaitMs)
  const quota = new Quota(20, 300, options.now())
  const debugEnabled = process.env.CLOUD_DEBUG === '1'

  /** One event line: journal for the operator, log topic for the channel. */
  function logEvent(text: string): void {
    console.log(text)
    void notify('log', text)
  }

  /** Cloud ids are credentials: the log keeps a prefix, never the whole link. */
  function short(cloudId: string): string {
    return `${cloudId.slice(0, 6)}…`
  }

  /**
   * Superseded versions leave `file` for `backup`. Re-posting the same file_id costs no upload
   * bytes, so history stays browsable without a second copy on the wire.
   */
  async function demote(previous: VersionRow | undefined): Promise<void> {
    if (!previous) return
    try {
      await gate.run(async () => store.move(previous.key, 'backup'))
    } catch (reason) {
      logEvent(`warn: could not move ${previous.key} to backup — ${messageOf(reason)}`)
    }
  }

  const sweep = async (): Promise<void> => {
    for (const project of projects.values()) await applyRetention(project)
  }
  // Nightly in production; the prototype can run it on a timer too (off in tests).
  const timer = options.sweep ? setInterval(() => void sweep().catch(() => undefined), 6 * 3_600_000) : undefined
  timer?.unref()

  const server = createServer((request, response) => void handle(request, response))
  await new Promise<void>((resolve) => server.listen(options.port, '127.0.0.1', resolve))
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : 0

  return {
    url: `http://127.0.0.1:${port}`,
    projects,
    close: async () => {
      if (timer) clearInterval(timer)
      await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())))
    },
  }

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const started = performance.now()
    try {
      // CLOUD_ORIGIN is a comma list so the dev server and the deployed app can share one server.
      // Echo the caller's origin when it is on the list; browsers reject `*` next to credentials.
      const caller = request.headers.origin
      if (options.origin) {
        const allowed = options.origin.split(',').map((value) => value.trim()).filter(Boolean)
        response.setHeader('access-control-allow-origin', caller && allowed.includes(caller) ? caller : allowed[0] ?? '')
        response.setHeader('vary', 'origin')
        response.setHeader('access-control-allow-headers', 'content-type, x-filename, x-invite, x-meta')
        response.setHeader('access-control-allow-methods', 'GET, POST, PUT, DELETE, OPTIONS')
        response.setHeader('access-control-expose-headers', 'x-riverify-sha256')
      }
      if (request.method === 'OPTIONS') return send(response, 204)
      const url = new URL(request.url ?? '/', 'http://localhost')
      const parts = url.pathname.split('/').filter(Boolean)

      if (request.method === 'GET' && url.pathname === '/v1/health') {
        return json(response, 200, { ok: true, mode: store.mode, projects: projects.size, busy: gate.busy, queued: gate.queued, retentionDays: options.retentionDays })
      }
      if (request.method === 'POST' && url.pathname === '/v1/debug') return json(response, 200, await debugNote(request))
      if (parts[0] !== 'v1' || parts[1] !== 'projects') return notFound(response)
      if (request.method === 'POST' && parts.length === 2) return json(response, 201, await create(request))
      if (request.method === 'POST' && parts[2] === 'lookup') return json(response, 200, lookup(await readJson(request)))
      if (parts.length < 3) return notFound(response)

      const project = projects.get(parts[2].toUpperCase())
      if (parts.length === 3) {
        if (request.method === 'GET') return project ? json(response, 200, describe(project)) : notFound(response)
        if (request.method === 'PUT') return project ? json(response, 200, await update(project, request)) : notFound(response)
        if (request.method === 'DELETE') return project ? json(response, 200, await destroy(project)) : notFound(response)
        return notFound(response)
      }
      if (!project) return notFound(response)

      const action = parts[3]
      if (request.method === 'GET' && action === 'file') return sendFile(project, url, response)
      if (request.method === 'GET' && action === 'thumbnail') return sendThumbnail(project, response)
      if (request.method === 'GET' && action === 'versions') return json(response, 200, { cloudId: project.cloudId, currentVersion: project.version, versions: project.versions.map(versionSummary) })
      if (request.method === 'POST' && action === 'restore') return json(response, 200, await restore(project, await readJson(request)))
      if (request.method === 'PUT' && action === 'thumbnail') return json(response, 200, await putThumbnail(project, request))
      return notFound(response)
    } catch (reason) {
      const code = isApiError(reason) ? reason.code : 'internal'
      const status = STATUS[code] ?? 500
      logEvent(`error ${status} ${code} ${request.method ?? '?'} ${request.url ?? '?'} — ${messageOf(reason)}`)
      if (status >= 500) console.error(reason)
      if (response.headersSent) return response.destroy()
      return json(response, status, { error: { code, message: reason instanceof Error ? reason.message : 'Unknown failure.', limit: isApiError(reason) ? reason.limit : undefined } })
    } finally {
      if (debugEnabled) void notify('debug', `${request.method} ${request.url} → ${response.statusCode} ${Math.round(performance.now() - started)}ms (${store.mode})`)
    }
  }

  function createStore(): ObjectStore {
    return telegramConfigured() ? new TelegramStore() : new MemoryStore()
  }
  async function create(request: IncomingMessage): Promise<unknown> {
    requireInvite(request)
    quota.take(clientIp(request), options.now())
    const bytes = await readBody(request, MAX_CLOUD_BYTES)
    const filename = header(request, 'x-filename') ?? 'project.riverify'
    const container = await validateUpload(bytes, filename)
    // A locked upload is opaque: stats the client sends would describe bytes the server cannot read.
    const meta = container.hasPassword ? undefined : parseMeta(request)
    const timestamp = new Date(options.now()).toISOString()
    let cloudId = newCloudId()
    while (projects.has(cloudId)) cloudId = newCloudId()
    const key = `${cloudId}/v1`
    const stored = await gate.run(async () => store.put(key, bytes, 'file', caption(container.name, cloudId, 1, bytes.length, meta, timestamp)))
    const row: ProjectRow = {
      cloudId,
      name: container.name,
      bytes: bytes.length,
      sha256: container.sha256,
      version: 1,
      hasPassword: container.hasPassword,
      createdAt: timestamp,
      updatedAt: timestamp,
      versions: [{ version: 1, key, ref: stored.ref, name: container.name, filename, bytes: bytes.length, sha256: container.sha256, hasPassword: container.hasPassword, createdAt: timestamp, meta }],
      meta,
    }
    projects.set(cloudId, row)
    logEvent(`create ${short(cloudId)} "${container.name}" ${kilobytes(bytes.length)} v1`)
    return describe(row)
  }

  async function update(project: ProjectRow, request: IncomingMessage): Promise<unknown> {
    quota.take(clientIp(request), options.now())
    const bytes = await readBody(request, MAX_CLOUD_BYTES)
    const filename = header(request, 'x-filename') ?? project.versions.at(-1)?.filename ?? 'project.riverify'
    const container = await validateUpload(bytes, filename)
    // An older client sends no meta: keep the last table rather than blanking every value.
    const meta = container.hasPassword ? undefined : parseMeta(request) ?? project.meta
    const version = project.version + 1
    const timestamp = new Date(options.now()).toISOString()
    const key = `${project.cloudId}/v${version}`
    const previous = project.versions.at(-1)
    const stored = await gate.run(async () => store.put(key, bytes, 'file', caption(container.name, project.cloudId, version, bytes.length, meta, timestamp)))
    project.versions.push({ version, key, ref: stored.ref, name: container.name, filename, bytes: bytes.length, sha256: container.sha256, hasPassword: container.hasPassword, createdAt: timestamp, meta })
    project.version = version
    project.meta = meta
    project.bytes = bytes.length
    project.sha256 = container.sha256
    project.name = container.name
    project.hasPassword = container.hasPassword
    project.updatedAt = timestamp
    // A locked upload cannot refresh a thumbnail: those bytes are opaque to us.
    if (container.hasPassword) project.thumbnailKey = undefined
    await demote(previous)
    const dropped = await applyRetention(project)
    logEvent(`save ${short(project.cloudId)} "${container.name}" ${kilobytes(bytes.length)} v${version}`)
    return { ...describe(project), dropped }
  }
  async function restore(project: ProjectRow, body: unknown): Promise<unknown> {
    const requested = isRecord(body) && typeof body.version === 'number' ? body.version : undefined
    const source = project.versions.find((candidate) => candidate.version === requested)
    if (!source) fail('not_found', `Version ${String(requested)} does not exist.`)
    const version = project.version + 1
    const timestamp = new Date(options.now()).toISOString()
    const key = `${project.cloudId}/v${version}`
    const previous = project.versions.at(-1)
    // Re-points at the same Telegram file_id: restore costs zero upload bytes (design §6.4).
    const stored = await gate.run(async () => store.putRef(key, source.ref, 'file', caption(source.name, project.cloudId, version, source.bytes, source.meta, timestamp)))
    project.versions.push({ ...source, version, key, ref: stored.ref, createdAt: timestamp })
    project.version = version
    project.bytes = source.bytes
    project.sha256 = source.sha256
    project.hasPassword = source.hasPassword
    project.meta = source.meta
    // Rollback must roll back the label too, or the gallery shows the newer project's name.
    project.name = source.name
    project.updatedAt = timestamp
    await demote(previous)
    await applyRetention(project)
    logEvent(`restore ${short(project.cloudId)} v${source.version} → v${version}`)
    return { ...describe(project), restoredFrom: source.version }
  }

  async function putThumbnail(project: ProjectRow, request: IncomingMessage): Promise<unknown> {
    // PNG only: the server never decodes an image, so a JPEG preview would need a decoder it will
    // not carry. The client rasterises the viewport through a canvas.
    const bytes = await readBody(request, THUMBNAIL_LIMIT)
    if (bytes.length < PNG_MAGIC.length || PNG_MAGIC.some((byte, index) => bytes[index] !== byte)) fail('wrong_type', 'Thumbnails must be PNG.')
    const key = `${project.cloudId}/thumb`
    await gate.run(async () => { await store.put(key, bytes, 'thumb') })
    project.thumbnailKey = key
    return { thumbnail: true }
  }

  async function destroy(project: ProjectRow): Promise<unknown> {
    const keys = project.versions.map((version) => version.key)
    if (project.thumbnailKey) keys.push(project.thumbnailKey)
    await gate.run(async () => { await store.remove(keys) })
    projects.delete(project.cloudId)
    logEvent(`delete ${short(project.cloudId)} (${keys.length} objects)`)
    return { deleted: true, objects: keys.length }
  }

  async function sendFile(project: ProjectRow, url: URL, response: ServerResponse): Promise<void> {
    const requested = url.searchParams.get('version')
    const version = requested ? project.versions.find((candidate) => String(candidate.version) === requested) : project.versions.at(-1)
    if (!version) fail('not_found', 'That version does not exist.')
    const bytes = await gate.run(async () => store.get(version.key))
    // Telegram is a third party: a truncated download must fail loudly, not restore silently.
    if ((await sha256Hex(bytes)) !== version.sha256) fail('corrupt', 'The stored copy does not match its recorded checksum.')
    response.writeHead(200, {
      'content-type': PROJECT_MIME,
      'content-length': bytes.length,
      'content-disposition': `attachment; filename="${version.filename.replace(/["\\]/g, '_')}"`,
      'x-riverify-sha256': version.sha256,
    })
    response.end(bytes)
  }
  /** The preview is public with the cloudId, like every other read on this object. */
  async function sendThumbnail(project: ProjectRow, response: ServerResponse): Promise<void> {
    if (!project.thumbnailKey) return notFound(response)
    const bytes = await gate.run(async () => store.get(project.thumbnailKey!))
    // Telegram's sendPhoto re-encodes the uploaded PNG into a JPEG, so the magic bytes decide the type.
    const png = PNG_MAGIC.every((byte, index) => bytes[index] === byte)
    response.writeHead(200, { 'content-type': png ? 'image/png' : 'image/jpeg', 'content-length': bytes.length, 'cache-control': 'private, max-age=300' })
    response.end(bytes)
  }
  function lookup(body: unknown): unknown {
    const ids = isRecord(body) && Array.isArray(body.ids) ? body.ids : []
    const found = ids
      .filter((id): id is string => typeof id === 'string')
      .slice(0, 100)
      .map((id) => projects.get(id.toUpperCase()))
      .filter((project): project is ProjectRow => project !== undefined)
      .map(describe)
    return { projects: found }
  }

  async function applyRetention(project: ProjectRow): Promise<number[]> {
    const plan = pruneVersions(project.versions, project.version, options.now(), options.retentionDays)
    if (plan.drop.length === 0) return []
    const dropped = project.versions.filter((version) => plan.drop.includes(version.version))
    project.versions = project.versions.filter((version) => !plan.drop.includes(version.version))
    await gate.run(async () => store.remove(dropped.map((version) => version.key)))
    logEvent(`expire ${short(project.cloudId)} versions ${plan.drop.join(', ')}`)
    return plan.drop
  }

  function describe(project: ProjectRow): Record<string, unknown> {
    return {
      cloudId: project.cloudId,
      name: project.name,
      bytes: project.bytes,
      sha256: project.sha256,
      version: project.version,
      versions: project.versions.length,
      hasPassword: project.hasPassword,
      thumbnail: project.thumbnailKey !== undefined,
      meta: project.meta,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    }
  }

  function requireInvite(request: IncomingMessage): void {
    if (!options.invite) return
    if (header(request, 'x-invite') !== options.invite) fail('needs_invite', 'This cloud save server is invite-only.')
  }

  /** `/v1/debug` — the app drops a note into the vault's debug topic. Best-effort by design. */
  async function debugNote(request: IncomingMessage): Promise<unknown> {
    requireInvite(request)
    const body = await readBody(request, 8 * 1024)
    const raw = body.length > 0 ? new TextDecoder().decode(body) : ''
    let text = raw
    try {
      const parsed: unknown = JSON.parse(raw)
      if (isRecord(parsed) && typeof parsed.text === 'string') text = parsed.text
    } catch { /* a plain text body is fine */ }
    const note = text.trim().slice(0, 3_500)
    if (!note) fail('invalid_body', 'The debug note is empty.')
    await notify('debug', note)
    return { posted: true }
  }
}

function versionSummary(version: VersionRow): Omit<VersionRow, 'key' | 'ref'> {
  const { key: _key, ref: _ref, ...summary } = version
  return summary
}
function newCloudId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  let value = 0n
  for (const byte of bytes) value = (value << 8n) | BigInt(byte)
  let id = ''
  for (let index = 0; index < CLOUD_ID_LENGTH; index += 1) {
    id = CLOUD_ID_ALPHABET[Number(value & 31n)] + id
    value >>= 5n
  }
  return id
}

async function readBody(request: IncomingMessage, limit: number): Promise<Uint8Array> {
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of request) {
    const bytes = chunk as Uint8Array
    size += bytes.length
    if (size > limit) fail('too_large', `Cloud saves are limited to ${MAX_CLOUD_BYTES / 1024 / 1024} MB.`, MAX_CLOUD_BYTES)
    chunks.push(bytes)
  }
  return Buffer.concat(chunks)
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  const bytes = await readBody(request, 64 * 1024)
  if (bytes.length === 0) return {}
  try { return JSON.parse(new TextDecoder().decode(bytes)) } catch { return fail('invalid_body', 'The request body is not valid JSON.') }
}

function header(request: IncomingMessage, name: string): string | undefined {
  const value = request.headers[name]
  return typeof value === 'string' ? value : undefined
}

function clientIp(request: IncomingMessage): string {
  const forwarded = header(request, 'x-forwarded-for')?.split(',')[0]?.trim()
  return forwarded || request.socket.remoteAddress || 'unknown'
}

function send(response: ServerResponse, status: number): void {
  response.writeHead(status)
  response.end()
}

function json(response: ServerResponse, status: number, body: unknown): void {
  const payload = Buffer.from(JSON.stringify(body))
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': payload.length })
  response.end(payload)
}

function notFound(response: ServerResponse): void {
  json(response, 404, { error: { code: 'not_found', message: 'That cloud save does not exist.' } })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function messageOf(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason)
}

function kilobytes(bytes: number): string {
  return `${Math.round(bytes / 1024)} KB`
}

const META_LIMIT = 512

/** Lenient on purpose: a caption is decoration, so anything unusable is dropped, never a failed save. */
function parseMeta(request: IncomingMessage): CloudMeta | undefined {
  const raw = header(request, 'x-meta')
  if (!raw || raw.length > META_LIMIT) return undefined
  let value: unknown
  try { value = JSON.parse(raw) } catch { return undefined }
  if (!isRecord(value)) return undefined
  const meta: CloudMeta = {}
  if (typeof value.projectId === 'string' && /^[\w-]{8,64}$/.test(value.projectId)) meta.projectId = value.projectId
  const count = (field: unknown): number | undefined => typeof field === 'number' && Number.isInteger(field) && field >= 0 && field <= 100_000 ? field : undefined
  const pieces = count(value.pieces), colors = count(value.colors), pages = count(value.pages)
  if (pieces !== undefined) meta.pieces = pieces
  if (colors !== undefined) meta.colors = colors
  if (pages !== undefined) meta.pages = pages
  const size = Array.isArray(value.size) && value.size.length === 3 ? value.size : undefined
  if (size && size.every((axis) => typeof axis === 'number' && Number.isFinite(axis) && axis > 0 && axis < 100_000)) meta.size = size as [number, number, number]
  return Object.keys(meta).length > 0 ? meta : undefined
}

function centimetres(value: number): string {
  return value.toFixed(1).replace(/\.0$/, '')
}

/**
 * The caption the vault message carries. Telegram has no table in the Bot API, so this is a
 * monospace `<pre>` block: labels padded to one column, values in the next, and a fixed label width
 * so every client's font lines the columns up. `parse_mode=HTML` rides along in telegram.ts.
 */
function caption(name: string, cloudId: string, version: number, bytes: number, meta: CloudMeta | undefined, savedAt: string): string {
  const rows: Array<[string, string]> = [
    ['Cloud ID', cloudId],
    ['Project UUID', meta?.projectId ?? '—'],
    ['Pieces', meta?.pieces === undefined ? '—' : String(meta.pieces)],
    ['Colors', meta?.colors === undefined ? '—' : String(meta.colors)],
    ['L × W × H', meta?.size ? `${meta.size.map(centimetres).join(' × ')} cm` : '—'],
    ['Pages', meta?.pages === undefined ? '—' : String(meta.pages)],
    ['Saved', `${savedAt.slice(0, 16).replace('T', ' ')} UTC`],
  ]
  const width = Math.max(...rows.map(([label]) => label.length))
  const table = rows.map(([label, value]) => `${label.padEnd(width)}  ${value}`).join('\n')
  return `<b>${escapeHtml(name)}</b> · v${version} · ${kilobytes(bytes)}\n<pre>${table}</pre>`
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>]/g, (character) => character === '&' ? '&amp;' : character === '<' ? '&lt;' : '&gt;')
}
/** Upload concurrency + bounded queue (design §6.5). Rejecting fast beats queueing forever. */
class Gate {
  private readonly max: number
  private readonly queueMax: number
  private readonly waitMs: number
  private active = 0
  private readonly waiting: Array<() => void> = []

  constructor(max: number, queueMax: number, waitMs: number) {
    this.max = max
    this.queueMax = queueMax
    this.waitMs = waitMs
  }

  get busy(): number {
    return this.active
  }

  get queued(): number {
    return this.waiting.length
  }

  async run<T>(work: () => Promise<T>): Promise<T> {
    await this.acquire()
    try { return await work() } finally { this.release() }
  }

  private async acquire(): Promise<void> {
    if (this.active < this.max) {
      this.active += 1
      return
    }
    if (this.waiting.length >= this.queueMax) fail('upstream', 'The cloud is busy — try again in a minute.')
    await new Promise<void>((resolve, reject) => {
      const entry = (): void => {
        clearTimeout(timer)
        this.active += 1
        resolve()
      }
      const timer = setTimeout(() => {
        const index = this.waiting.indexOf(entry)
        if (index >= 0) this.waiting.splice(index, 1)
        reject(Object.assign(new Error('The cloud is busy — try again in a minute.'), { code: 'upstream' }))
      }, this.waitMs)
      this.waiting.push(entry)
    })
  }

  private release(): void {
    this.active -= 1
    this.waiting.shift()?.()
  }
}

/** Per-address and global daily upload budget (design §6.5). */
class Quota {
  private readonly perIp: number
  private readonly global: number
  private day = ''
  private readonly counts = new Map<string, number>()
  private total = 0

  constructor(perIp: number, global: number, now: number) {
    this.perIp = perIp
    this.global = global
    this.roll(now)
  }

  take(ip: string, now: number): void {
    this.roll(now)
    const used = this.counts.get(ip) ?? 0
    if (used >= this.perIp) fail('rate_limited', 'Daily cloud upload limit reached for this address.')
    if (this.total >= this.global) fail('rate_limited', 'Daily cloud upload limit reached. Try again tomorrow.')
    this.counts.set(ip, used + 1)
    this.total += 1
  }

  private roll(now: number): void {
    const day = new Date(now).toISOString().slice(0, 10)
    if (day === this.day) return
    this.day = day
    this.counts.clear()
    this.total = 0
  }
}






