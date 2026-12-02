/**
 * Cloud-save configuration and per-browser bookkeeping.
 *
 * Everything cloud lives in app/src/cloud/ — see app/docs/CLOUD_SAVES_REMOVAL.md.
 * The server URL is a build-time constant (`VITE_CLOUD_URL`); unset means the panels render nothing,
 * so a build without the variable has no cloud code path. The invite code is typed once per browser
 * and kept in localStorage: it is a shared secret, not something to bake into the bundle.
 *
 * Cloud ids are the only credential the server has (design §3), so "which local project owns which
 * cloud save" stays in localStorage rather than in the document or a Dexie migration — deleting this
 * folder then leaves no schema behind.
 */
const INVITE_KEY = 'riverify.cloud.invite'
const COPIES_KEY = 'riverify.cloud.copies'
/** Crockford base32, 26 characters: the id alphabet in cloud/server.ts. */
const CLOUD_ID = /[0-9A-HJKMNP-TV-Z]{26}/i

export const CLOUD_MAX_BYTES = 15 * 1024 * 1024

export function cloudUrl(): string {
  return (import.meta.env.VITE_CLOUD_URL as string | undefined)?.trim().replace(/\/+$/, '') ?? ''
}

export function cloudEnabled(): boolean {
  return cloudUrl() !== ''
}

export function cloudInvite(): string {
  return localStorage.getItem(INVITE_KEY) ?? ''
}

export function rememberInvite(invite: string): void {
  if (invite.trim()) localStorage.setItem(INVITE_KEY, invite.trim())
  else localStorage.removeItem(INVITE_KEY)
}

export interface CloudCopy {
  cloudId: string
  version: number
  savedAt: string
  /** The server confirmed a preview image for this save. */
  thumbnail?: boolean
}

function readCopies(): Record<string, CloudCopy> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(COPIES_KEY) ?? '{}')
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, CloudCopy> : {}
  } catch { return {} }
}

export function getCloudCopy(projectId: string): CloudCopy | undefined {
  const copy = readCopies()[projectId]
  return copy && typeof copy.cloudId === 'string' && typeof copy.version === 'number' ? copy : undefined
}

export function rememberCloudCopy(projectId: string, copy: CloudCopy): void {
  localStorage.setItem(COPIES_KEY, JSON.stringify({ ...readCopies(), [projectId]: copy }))
}

export function forgetCloudCopy(projectId: string): void {
  const copies = readCopies()
  delete copies[projectId]
  localStorage.setItem(COPIES_KEY, JSON.stringify(copies))
}

/** Accepts a bare id, a `/import?cloud=<id>` deep link or any link containing the id; '' when absent. */
export function parseCloudId(input: string): string {
  return input.toUpperCase().match(CLOUD_ID)?.[0] ?? ''
}

export function cloudLink(cloudId: string): string {
  return `${location.origin}/import?cloud=${cloudId}`
}
