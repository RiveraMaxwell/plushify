/**
 * Thin wrapper over the cloud save API (cloud/server.ts, contract in cloud/README.md).
 * Errors become `CloudError` carrying the server's own user-facing message and code, so the panels
 * never have to translate a status number.
 */
import { cloudInvite, cloudUrl } from './config'
import type { CloudMeta } from './meta'

export interface CloudProject {
  cloudId: string
  name: string
  bytes: number
  sha256: string
  version: number
  /** How many stored versions there are, current one included. */
  versions?: number
  hasPassword: boolean
  /** The server calls this `thumbnail`; kept optional so an older server still parses. */
  thumbnail?: boolean
  createdAt: string
  updatedAt: string
}

export interface CloudVersion {
  version: number
  name: string
  filename: string
  bytes: number
  sha256: string
  hasPassword: boolean
  createdAt: string
}

export class CloudError extends Error {
  readonly code: string
  constructor(message: string, code: string) {
    super(message)
    this.code = code
  }
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers)
  const invite = cloudInvite()
  if (invite) headers.set('x-invite', invite)
  let response: Response
  try {
    response = await fetch(`${cloudUrl()}${path}`, { ...init, headers })
  } catch {
    throw new CloudError('The cloud save server is unreachable. Check your connection and try again.', 'offline')
  }
  if (response.ok) return response
  let message = `The cloud save server answered ${response.status}.`
  let code = 'http'
  try {
    const body = await response.json() as { error?: { code?: string; message?: string } }
    if (body.error?.message) message = body.error.message
    if (body.error?.code) code = body.error.code
  } catch { /* not JSON: keep the status line */ }
  throw new CloudError(message, code)
}

/**
 * Create the save (no id yet) or publish the next version of it.
 * `meta` is caption text only: the server shows it and stores it with the version, never keys on it.
 */
export async function saveCloudProject(cloudId: string | undefined, bytes: Uint8Array, filename: string, meta?: CloudMeta): Promise<CloudProject> {
  const headers: Record<string, string> = { 'x-filename': filename, 'content-type': 'application/vnd.riverify.project' }
  if (meta) headers['x-meta'] = JSON.stringify(meta)
  const response = await request(cloudId ? `/v1/projects/${cloudId}` : '/v1/projects', {
    method: cloudId ? 'PUT' : 'POST',
    headers,
    body: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
  })
  return await response.json() as CloudProject
}

export async function fetchCloudProject(cloudId: string): Promise<CloudProject> {
  return await (await request(`/v1/projects/${cloudId}`)).json() as CloudProject
}

export async function downloadCloudProject(cloudId: string, version?: number): Promise<Uint8Array> {
  const response = await request(`/v1/projects/${cloudId}/file${version === undefined ? '' : `?version=${version}`}`)
  return new Uint8Array(await response.arrayBuffer())
}

export async function listCloudVersions(cloudId: string): Promise<{ currentVersion: number; versions: CloudVersion[] }> {
  return await (await request(`/v1/projects/${cloudId}/versions`)).json() as { currentVersion: number; versions: CloudVersion[] }
}

export async function restoreCloudVersion(cloudId: string, version: number): Promise<CloudProject> {
  return await (await request(`/v1/projects/${cloudId}/restore`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ version }) })).json() as CloudProject
}

/** Preview image for the gallery. PNG only, ≤ 512 KiB — see `thumbnail.ts` for the sizing rules. */
export async function uploadCloudThumbnail(cloudId: string, png: Uint8Array): Promise<void> {
  await request(`/v1/projects/${cloudId}/thumbnail`, {
    method: 'PUT',
    headers: { 'content-type': 'image/png' },
    body: png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength) as ArrayBuffer,
  })
}

export async function deleteCloudProject(cloudId: string): Promise<void> {
  await request(`/v1/projects/${cloudId}`, { method: 'DELETE' })
}
