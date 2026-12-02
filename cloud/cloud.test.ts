/**
 * The prototype's single runnable check: `npm test` inside cloud/.
 * Covers the four things that can silently ruin a cloud save — container validation, version
 * retention, the upload/restore round trip, and the restore path re-using a stored ref.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deflateRawSync } from 'node:zlib'
import { pruneVersions } from './retention.ts'
import { startServer } from './server.ts'
import { MemoryStore, type ObjectStore, type Stored, type VaultTopic } from './store.ts'
import { MAX_CLOUD_BYTES, sha256Hex, validateUpload } from './validate.ts'
import { crc32 } from './zip.ts'

const encoder = new TextEncoder()

interface TestEntry {
  name: string
  bytes: Uint8Array
  deflate?: boolean
}

function writeZip(entries: TestEntry[]): Uint8Array {
  const locals: Buffer[] = []
  const central: Buffer[] = []
  let offset = 0
  for (const entry of entries) {
    const method = entry.deflate ? 8 : 0
    const data = entry.deflate ? deflateRawSync(entry.bytes) : Buffer.from(entry.bytes)
    const name = Buffer.from(entry.name)
    const crc = crc32(entry.bytes)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(method, 8)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(entry.bytes.length, 22)
    local.writeUInt16LE(name.length, 26)
    const record = Buffer.alloc(46)
    record.writeUInt32LE(0x02014b50, 0)
    record.writeUInt16LE(20, 4)
    record.writeUInt16LE(20, 6)
    record.writeUInt16LE(method, 10)
    record.writeUInt32LE(crc, 16)
    record.writeUInt32LE(data.length, 20)
    record.writeUInt32LE(entry.bytes.length, 24)
    record.writeUInt16LE(name.length, 28)
    record.writeUInt32LE(offset, 42)
    locals.push(local, name, data)
    central.push(record, name)
    offset += 30 + name.length + data.length
  }
  const directory = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(offset, 16)
  return new Uint8Array(Buffer.concat([...locals, directory, end]))
}

function jsonBytes(value: unknown): Uint8Array {
  return encoder.encode(JSON.stringify(value))
}

interface ArchiveOptions {
  formatVersion?: number
  name?: string
  tamper?: boolean
  extraEntries?: TestEntry[]
}

async function makeArchive(options: ArchiveOptions = {}): Promise<Uint8Array> {
  const document = {
    schemaVersion: 3,
    name: options.name ?? 'Fennec plush',
    sourceMesh: { model: {} },
    pieceSet: { pieces: [] },
    materialPlan: { fabrics: [] },
    decorationLayer: { assets: [], elements: [] },
    productionProfile: {},
  }
  const documentPath = 'document/schema-3.json'
  const documentBytes = jsonBytes(document)
  const manifest = {
    format: 'riverify-archive',
    formatVersion: options.formatVersion ?? 5,
    generator: { name: 'Riverify', version: '0.0.0-test' },
    exportedAt: new Date().toISOString(),
    files: { document: documentPath },
    checksums: { [documentPath]: await sha256Hex(documentBytes) },
  }
  const stored = options.tamper ? jsonBytes({ ...document, name: 'Tampered copy' }) : documentBytes
  return writeZip([
    { name: documentPath, bytes: stored, deflate: true },
    { name: 'manifest.json', bytes: jsonBytes(manifest), deflate: true },
    ...(options.extraEntries ?? []),
  ])
}

async function rejects(code: string, work: Promise<unknown>): Promise<void> {
  await assert.rejects(work, (error: unknown) => (error as { code?: string }).code === code)
}

/** Stands in for the Telegram driver: keys and refs are different things, and topics are recorded. */
class RefStore implements ObjectStore {
  readonly mode = 'memory' as const
  readonly published: string[] = []
  readonly republished: string[] = []
  readonly moved: string[] = []
  /** Caption of every message the driver would have posted, in order. */
  readonly captions: string[] = []
  private readonly keys = new Map<string, string>()
  private readonly topics = new Map<string, VaultTopic>()
  private readonly objects = new Map<string, Uint8Array>()

  async put(key: string, bytes: Uint8Array, topic: VaultTopic = 'file', caption = ''): Promise<Stored> {
    const ref = `ref-${this.objects.size + 1}`
    this.objects.set(ref, bytes)
    this.keys.set(key, ref)
    this.topics.set(key, topic)
    this.published.push(`${topic}:${ref}`)
    this.captions.push(caption)
    return { ref }
  }

  async putRef(key: string, ref: string, topic: VaultTopic = 'file', caption = ''): Promise<Stored> {
    this.republished.push(ref)
    const bytes = this.objects.get(ref)
    if (!bytes) throw new Error(`The store has no object ${ref}.`)
    return this.put(key, bytes, topic, caption)
  }

  async move(key: string, topic: VaultTopic): Promise<void> {
    const current = this.topics.get(key)
    if (!current || current === topic) return
    this.topics.set(key, topic)
    this.moved.push(`${key}:${current}->${topic}`)
  }

  async get(key: string): Promise<Uint8Array> {
    const ref = this.keys.get(key)
    const bytes = ref ? this.objects.get(ref) : undefined
    if (!bytes) throw new Error(`The store has no key ${key}.`)
    return bytes
  }

  async remove(keys: string[]): Promise<void> {
    for (const key of keys) this.keys.delete(key)
  }

  async list(): Promise<string[]> {
    return [...this.keys.keys()]
  }
}

test('validate: accepts the normal v5 archive', async () => {
  const result = await validateUpload(await makeArchive(), 'fennec.riverify')
  assert.equal(result.kind, 'archive')
  assert.equal(result.name, 'Fennec plush')
  assert.equal(result.hasPassword, false)
  assert.match(result.sha256, /^[0-9a-f]{64}$/)
})

test('validate: a tampered entry fails its checksum', async () => {
  await rejects('bad_checksum', validateUpload(await makeArchive({ tamper: true }), 'fennec.riverify'))
})

test('validate: pre-schema-3 archives are refused, v4 is not', async () => {
  await rejects('not_riverify', validateUpload(await makeArchive({ formatVersion: 3 }), 'fennec.riverify'))
  const accepted = await validateUpload(await makeArchive({ formatVersion: 4 }), 'fennec.riverify')
  assert.equal(accepted.kind, 'archive')
})

test('validate: path traversal in an entry name is refused', async () => {
  const archive = await makeArchive({ extraEntries: [{ name: '../escaped.txt', bytes: encoder.encode('x') }] })
  await rejects('bad_entry', validateUpload(archive, 'fennec.riverify'))
})

test('validate: a deflate bomb is refused before it inflates', async () => {
  const archive = await makeArchive({ extraEntries: [{ name: 'bomb.bin', bytes: new Uint8Array(8 * 1024 * 1024), deflate: true }] })
  await rejects('zip_bomb', validateUpload(archive, 'fennec.riverify'))
})

test('validate: non-archives and wrong extensions are refused', async () => {
  await rejects('not_riverify', validateUpload(encoder.encode('{"hello":true}'), 'fennec.riverify'))
  await rejects('wrong_type', validateUpload(await makeArchive(), 'fennec.zip'))
})

test('validate: an oversized upload is refused', async () => {
  await rejects('too_large', validateUpload(new Uint8Array(MAX_CLOUD_BYTES + 1), 'fennec.riverify'))
})

test('validate: a locked container is stored without looking inside', async () => {
  const header = new Uint8Array(39 + 16 + 32)
  header.set(encoder.encode('RIVERIFY3'))
  header[9] = 1
  header[10] = 1
  const result = await validateUpload(header, 'fennec.riverify')
  assert.equal(result.kind, 'locked')
  assert.equal(result.hasPassword, true)
  assert.equal(result.name, 'Locked project')
})
test('retention: 30-day window keeps current plus the newest previous', () => {
  const now = Date.UTC(2026, 9, 24)
  const day = 86_400_000
  const versions = [
    { version: 1, createdAt: new Date(now - 100 * day).toISOString() },
    { version: 2, createdAt: new Date(now - 40 * day).toISOString() },
    { version: 3, createdAt: new Date(now - 10 * day).toISOString() },
    { version: 4, createdAt: new Date(now - 1 * day).toISOString() },
  ]
  assert.deepEqual(pruneVersions(versions, 4, now, 30).keep, [4, 3])
  assert.deepEqual(pruneVersions(versions, 4, now, 30).drop, [2, 1])
  // Even past the window, the newest previous version survives: one rollback always exists.
  assert.deepEqual(pruneVersions(versions, 4, now, 0).keep, [4, 3])
})

async function upload(server: { url: string }, bytes: Uint8Array, filename = 'fennec.riverify'): Promise<Response> {
  return fetch(`${server.url}/v1/projects`, { method: 'POST', headers: { 'x-filename': filename }, body: bytes })
}

test('api: create, update, restore a version, then delete', async () => {
  const store = new MemoryStore()
  const server = await startServer({ store, retentionDays: 30 })
  try {
    const first = await makeArchive({ name: 'Fennec plush' })
    const second = await makeArchive({ name: 'Fennec plush v2' })

    const created = await upload(server, first)
    assert.equal(created.status, 201)
    const project = await created.json() as { cloudId: string; version: number; name: string }
    assert.match(project.cloudId, /^[0-9A-HJKMNP-TV-Z]{26}$/)
    assert.equal(project.version, 1)
    assert.equal(project.name, 'Fennec plush')

    const downloaded = await fetch(`${server.url}/v1/projects/${project.cloudId}/file`)
    assert.equal(downloaded.status, 200)
    assert.deepEqual(new Uint8Array(await downloaded.arrayBuffer()), first)
    assert.equal(downloaded.headers.get('x-riverify-sha256'), await sha256Hex(first))

    const updated = await fetch(`${server.url}/v1/projects/${project.cloudId}`, { method: 'PUT', headers: { 'x-filename': 'fennec.riverify' }, body: second })
    assert.equal(updated.status, 200)
    assert.equal(((await updated.json()) as { version: number }).version, 2)

    const listed = await (await fetch(`${server.url}/v1/projects/${project.cloudId}/versions`)).json() as { versions: Array<Record<string, unknown>> }
    assert.deepEqual(listed.versions.map((version) => version.version), [1, 2])
    assert.equal(listed.versions.some((version) => 'key' in version || 'ref' in version), false, 'storage keys and refs must not leak to clients')

    // Restore republishes version 1 as version 3 without uploading its bytes.
    const restored = await fetch(`${server.url}/v1/projects/${project.cloudId}/restore`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ version: 1 }) })
    assert.equal(restored.status, 200)
    const restoredRow = await restored.json() as { version: number; restoredFrom: number; name: string }
    assert.equal(restoredRow.version, 3)
    assert.equal(restoredRow.restoredFrom, 1)
    assert.equal(restoredRow.name, 'Fennec plush', 'restoring must roll the name back with the bytes')

    const afterRestore = await fetch(`${server.url}/v1/projects/${project.cloudId}/file`)
    assert.deepEqual(new Uint8Array(await afterRestore.arrayBuffer()), first)

    const deleted = await fetch(`${server.url}/v1/projects/${project.cloudId}`, { method: 'DELETE' })
    assert.equal(deleted.status, 200)
    assert.equal((await fetch(`${server.url}/v1/projects/${project.cloudId}`)).status, 404)
    assert.deepEqual(await store.list(), [], 'deleting a save must leave no objects behind')
  } finally {
    await server.close()
  }
})

test('api: lookup returns the saves it knows and ignores the rest', async () => {
  const server = await startServer({ store: new MemoryStore() })
  try {
    const created = await (await upload(server, await makeArchive())).json() as { cloudId: string }
    const lookup = await (await fetch(`${server.url}/v1/projects/lookup`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ids: [created.cloudId.toLowerCase(), 'ZZZZZZZZZZZZZZZZZZZZZZZZZZ'] }) })).json() as { projects: unknown[] }
    assert.equal(lookup.projects.length, 1)
  } finally {
    await server.close()
  }
})

test('api: an invite-protected server refuses anonymous uploads', async () => {
  const server = await startServer({ store: new MemoryStore(), invite: 'let-me-in' })
  try {
    assert.equal((await upload(server, await makeArchive())).status, 403)
    const allowed = await fetch(`${server.url}/v1/projects`, { method: 'POST', headers: { 'x-filename': 'fennec.riverify', 'x-invite': 'let-me-in' }, body: await makeArchive() })
    assert.equal(allowed.status, 201)
  } finally {
    await server.close()
  }
})

test('api: restore republishes a stored ref and superseded versions move to backup', async () => {
  // Mirrors the Telegram driver: a ref is a file_id, so re-sending it costs no upload bytes.
  const store = new RefStore()
  const server = await startServer({ store })
  try {
    const created = await (await upload(server, await makeArchive())).json() as { cloudId: string }
    const id = created.cloudId
    assert.deepEqual(store.published, ['file:ref-1'], 'the first save lands in the file topic')

    await fetch(`${server.url}/v1/projects/${id}`, { method: 'PUT', headers: { 'x-filename': 'fennec.riverify' }, body: await makeArchive({ name: 'v2' }) })
    assert.deepEqual(store.published, ['file:ref-1', 'file:ref-2'])
    assert.deepEqual(store.moved, [`${id}/v1:file->backup`], 'the superseded version is re-filed, not re-uploaded')

    await fetch(`${server.url}/v1/projects/${id}/restore`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ version: 1 }) })
    assert.deepEqual(store.republished, ['ref-1'], 'restore must republish version 1 rather than upload new bytes')
    assert.deepEqual(store.moved, [`${id}/v1:file->backup`, `${id}/v2:file->backup`])

    // Previews are their own message type: they must not land among the saves.
    await fetch(`${server.url}/v1/projects/${id}/thumbnail`, { method: 'PUT', body: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]) })
    assert.equal(store.published.at(-1)?.split(':')[0], 'thumb', 'previews go to the thumb topic')
  } finally {
    await server.close()
  }
})

test('api: the vault caption is a padded table of the upload metadata', async () => {
  const store = new RefStore()
  const server = await startServer({ store })
  const meta = { projectId: '51d9c829-6b1f-4f27-9a3c-2f0f1d5c7e11', pieces: 14, colors: 5, size: [24.3, 12, 30], pages: 4 }
  try {
    const created = await fetch(`${server.url}/v1/projects`, { method: 'POST', headers: { 'x-filename': 'fennec.riverify', 'x-meta': JSON.stringify(meta) }, body: await makeArchive() })
    assert.equal(created.status, 201)
    const body = await created.json() as { cloudId: string; meta: typeof meta }
    assert.deepEqual(body.meta, meta, 'describe returns the metadata it stored with the version')

    const caption = store.captions.at(-1) ?? ''
    assert.match(caption, /^<b>Fennec plush<\/b> · v1 · \d+ KB\n<pre>/)
    const table = caption.split('<pre>')[1] ?? ''
    const rows = (table.split('</pre>')[0] ?? '').split('\n')
    assert.match(rows[0] ?? '', new RegExp(`^Cloud ID\\s+${body.cloudId}$`))
    assert.match(rows[1] ?? '', /^Project UUID\s+51d9c829-6b1f-4f27-9a3c-2f0f1d5c7e11$/)
    assert.match(rows[2] ?? '', /^Pieces\s+14$/)
    assert.match(rows[3] ?? '', /^Colors\s+5$/)
    assert.match(rows[4] ?? '', /^L × W × H\s+24\.3 × 12 × 30 cm$/)
    assert.match(rows[5] ?? '', /^Pages\s+4$/)
    // Padding is what makes it read as a table: every value starts in the same column.
    assert.equal(new Set(rows.map((row) => row.search(/ {2}\S/))).size, 1, `columns do not line up:\n${rows.join('\n')}`)

    // The metadata belongs to the version, not the save: v2 has its own row and its own caption.
    const updated = await fetch(`${server.url}/v1/projects/${body.cloudId}`, { method: 'PUT', headers: { 'x-filename': 'fennec.riverify', 'x-meta': JSON.stringify({ ...meta, pieces: 16 }) }, body: await makeArchive({ name: 'v2' }) })
    assert.equal(updated.status, 200)
    assert.match(store.captions.at(-1) ?? '', /Pieces\s+16/)
    const listed = await (await fetch(`${server.url}/v1/projects/${body.cloudId}/versions`)).json() as { versions: Array<{ version: number; meta?: { pieces?: number } }> }
    assert.deepEqual(listed.versions.map((version) => version.meta?.pieces), [14, 16])

    // Garbage is decoration, not a save failure: the upload still lands, without a table row.
    const noisy = await fetch(`${server.url}/v1/projects`, { method: 'POST', headers: { 'x-filename': 'fennec.riverify', 'x-meta': 'not json' }, body: await makeArchive() })
    assert.equal(noisy.status, 201)
    assert.equal(((await noisy.json()) as { meta?: unknown }).meta, undefined)
  } finally {
    await server.close()
  }
})

test('api: the debug topic endpoint is invite-protected and refuses empty notes', async () => {
  const server = await startServer({ store: new MemoryStore(), invite: 'let-me-in' })
  try {
    const note = (body: string, invite = 'let-me-in') => fetch(`${server.url}/v1/debug`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-invite': invite }, body })
    assert.equal((await note(JSON.stringify({ text: 'looking at restore latency' }))).status, 200)
    assert.equal((await note('plain text note')).status, 200)
    assert.equal((await note(JSON.stringify({ text: '   ' }))).status, 400)
    assert.equal((await note(JSON.stringify({ text: 'nope' }), 'wrong')).status, 403)
  } finally {
    await server.close()
  }
})

test('api: thumbnails must be PNG, and unknown routes 404', async () => {
  const store = new MemoryStore()
  const server = await startServer({ store })
  try {
    const created = await (await upload(server, await makeArchive())).json() as { cloudId: string }
    const rejected = await fetch(`${server.url}/v1/projects/${created.cloudId}/thumbnail`, { method: 'PUT', body: encoder.encode('not a png') })
    assert.equal(rejected.status, 415)
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
    const accepted = await fetch(`${server.url}/v1/projects/${created.cloudId}/thumbnail`, { method: 'PUT', body: png })
    assert.equal(accepted.status, 200)
    const read = await fetch(`${server.url}/v1/projects/${created.cloudId}/thumbnail`)
    assert.equal(read.status, 200)
    assert.equal(read.headers.get('content-type'), 'image/png')
    assert.deepEqual(new Uint8Array(await read.arrayBuffer()), png)
    // A save without a preview has nothing to serve, and that is a 404 rather than an empty image.
    const bare = await (await upload(server, await makeArchive({ name: 'no preview' }))).json() as { cloudId: string }
    assert.equal((await fetch(`${server.url}/v1/projects/${bare.cloudId}/thumbnail`)).status, 404)
    // Telegram stores what sendPhoto rendered, which is a JPEG: the response type follows the bytes.
    await store.put(`${created.cloudId}/thumb`, new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46]))
    const jpeg = await fetch(`${server.url}/v1/projects/${created.cloudId}/thumbnail`)
    assert.equal(jpeg.headers.get('content-type'), 'image/jpeg')
    assert.equal((await fetch(`${server.url}/v1/nope`)).status, 404)
  } finally {
    await server.close()
  }
})

