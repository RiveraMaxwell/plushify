import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CloudError, deleteCloudProject, downloadCloudProject, listCloudVersions, saveCloudProject, uploadCloudThumbnail } from './client'
import { forgetCloudCopy, getCloudCopy, parseCloudId, rememberCloudCopy, rememberInvite } from './config'
import { CLOUD_THUMBNAIL_BYTES, thumbnailBytes } from './thumbnail'

const PNG_1PX = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg=='

const fetchMock = vi.fn()

function reply(body: unknown, status = 200): Response {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

describe('cloud client', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_CLOUD_URL', 'https://cloud.test/')
    rememberInvite('invite-123')
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
  })
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); localStorage.clear() })

  it('creates without an id and updates with one, sending filename and invite', async () => {
    fetchMock.mockResolvedValueOnce(reply({ cloudId: 'A'.repeat(26), version: 1 }))
    await saveCloudProject(undefined, new Uint8Array([1, 2, 3]), 'fox.riverify', { pieces: 3, colors: 2, size: [4, 5, 6], pages: 7 })
    const [createUrl, createInit] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(createUrl).toBe('https://cloud.test/v1/projects')
    expect(createInit.method).toBe('POST')
    expect(new Headers(createInit.headers).get('x-filename')).toBe('fox.riverify')
    expect(new Headers(createInit.headers).get('x-invite')).toBe('invite-123')
    expect(JSON.parse(new Headers(createInit.headers).get('x-meta') ?? '{}')).toEqual({ pieces: 3, colors: 2, size: [4, 5, 6], pages: 7 })

    fetchMock.mockResolvedValueOnce(reply({ cloudId: 'A'.repeat(26), version: 2 }))
    await saveCloudProject('A'.repeat(26), new Uint8Array([4]), 'fox.riverify')
    const [updateUrl, updateInit] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect(updateUrl).toBe(`https://cloud.test/v1/projects/${'A'.repeat(26)}`)
    expect(updateInit.method).toBe('PUT')
  })

  it('surfaces the server message and code instead of the status number', async () => {
    fetchMock.mockResolvedValueOnce(reply({ error: { code: 'too_large', message: 'Cloud saves are limited to 15 MB.' } }, 413))
    await expect(saveCloudProject(undefined, new Uint8Array([1]), 'fox.riverify')).rejects.toThrow('Cloud saves are limited to 15 MB.')
    fetchMock.mockResolvedValueOnce(reply({ error: { code: 'needs_invite', message: 'An invite code is required.' } }, 403))
    const error = await saveCloudProject(undefined, new Uint8Array([1]), 'fox.riverify').catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(CloudError)
    expect((error as CloudError).code).toBe('needs_invite')
  })

  it('reports an unreachable server as a connection problem, not a status', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const error = await downloadCloudProject('A'.repeat(26)).catch((reason: unknown) => reason)
    expect((error as CloudError).code).toBe('offline')
  })

  it('downloads the requested version and lists versions', async () => {
    fetchMock.mockResolvedValueOnce(new Response(new Uint8Array([7, 8])))
    expect([...(await downloadCloudProject('A'.repeat(26), 2))]).toEqual([7, 8])
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`https://cloud.test/v1/projects/${'A'.repeat(26)}/file?version=2`)

    fetchMock.mockResolvedValueOnce(reply({ cloudId: 'A'.repeat(26), currentVersion: 2, versions: [{ version: 2 }] }))
    expect((await listCloudVersions('A'.repeat(26))).versions).toHaveLength(1)

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }))
    await deleteCloudProject('A'.repeat(26))
    const last = fetchMock.mock.calls[fetchMock.mock.calls.length - 1] as [string, RequestInit]
    expect(last[1].method).toBe('DELETE')
  })

  it('uploads the preview as raw PNG bytes to the thumbnail route', async () => {
    fetchMock.mockResolvedValueOnce(reply({ thumbnail: true }))
    await uploadCloudThumbnail('A'.repeat(26), new Uint8Array([0x89, 0x50, 0x4e, 0x47]))
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe(`https://cloud.test/v1/projects/${'A'.repeat(26)}/thumbnail`)
    expect(init.method).toBe('PUT')
    expect(new Headers(init.headers).get('content-type')).toBe('image/png')
    expect((init.body as ArrayBuffer).byteLength).toBe(4)
  })
})

describe('cloud thumbnail', () => {
  it('returns the snapshot bytes when they fit, and nothing for other formats', async () => {
    expect((await thumbnailBytes(PNG_1PX))?.byteLength).toBeGreaterThan(0)
    expect(await thumbnailBytes('data:image/jpeg;base64,AAAA')).toBeUndefined()
    expect(await thumbnailBytes(undefined)).toBeUndefined()
    expect(CLOUD_THUMBNAIL_BYTES).toBe(512 * 1024)
  })
})

describe('cloud copies', () => {
  afterEach(() => localStorage.clear())

  it('remembers which cloud save belongs to a project and forgets it on delete', () => {
    rememberCloudCopy('project-1', { cloudId: 'A'.repeat(26), version: 3, savedAt: '2026-10-25T00:00:00.000Z' })
    expect(getCloudCopy('project-1')?.version).toBe(3)
    forgetCloudCopy('project-1')
    expect(getCloudCopy('project-1')).toBeUndefined()
  })

  it('finds the id in a shared link or a bare id', () => {
    const id = 'A7K3M9P2QR5TVXY8B1C4D6E0FZ'
    expect(parseCloudId(`https://riverify.app/import?cloud=${id}`)).toBe(id)
    expect(parseCloudId(id.toLowerCase())).toBe(id)
    expect(parseCloudId('not a link')).toBe('')
  })
})
