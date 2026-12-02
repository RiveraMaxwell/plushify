/**
 * Showcase inspector → "Cloud save": publish this project, replace it with a newer version, copy its
 * link, walk the stored versions or remove the cloud copy. Renders nothing without VITE_CLOUD_URL.
 *
 * The archive comes from the same writer as "Export project" (createProjectArchive), so a cloud save
 * is byte-for-byte what the user would have downloaded.
 */
import { useState } from 'react'
import { confirmAction } from '../features/layout/confirmAction'
import { projectFileName } from '../persistence/projectImport'
import { createProjectArchive } from '../persistence/riverifyArchive'
import type { StudioDocument } from '../types/project'
import { deleteCloudProject, listCloudVersions, restoreCloudVersion, saveCloudProject, uploadCloudThumbnail, type CloudVersion } from './client'
import { CLOUD_MAX_BYTES, cloudEnabled, cloudInvite, cloudLink, forgetCloudCopy, getCloudCopy, rememberCloudCopy, rememberInvite, type CloudCopy } from './config'
import { cloudMeta } from './meta'
import { thumbnailBytes } from './thumbnail'
import './cloud.css'

function megabytes(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function reasonOf(reason: unknown, fallback: string): string {
  return reason instanceof Error ? reason.message : fallback
}

export function CloudSavePanel({ project }: { project: StudioDocument }) {
  const [copy, setCopy] = useState<CloudCopy | undefined>(() => getCloudCopy(project.id))
  const [invite, setInvite] = useState(cloudInvite)
  const [versions, setVersions] = useState<CloudVersion[]>()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  if (!cloudEnabled()) return null

  /** Uploads the Showcase snapshot as the cloud preview. `false` when there is nothing to send. */
  async function pushPreview(cloudId: string): Promise<boolean> {
    const png = await thumbnailBytes(project.thumbnail)
    if (!png) return false
    await uploadCloudThumbnail(cloudId, png)
    return true
  }

  async function save(): Promise<void> {
    if (busy) return
    setBusy('save')
    setError('')
    setNotice('')
    try {
      const archive = await createProjectArchive(project)
      if (archive.byteLength > CLOUD_MAX_BYTES) {
        throw new Error(`This project packs to ${megabytes(archive.byteLength)}; cloud saves are limited to ${megabytes(CLOUD_MAX_BYTES)}. Export it locally instead.`)
      }
      const saved = await saveCloudProject(copy?.cloudId, archive, projectFileName(project.name), await cloudMeta(project))
      const next: CloudCopy = { cloudId: saved.cloudId, version: saved.version, savedAt: saved.updatedAt, thumbnail: saved.thumbnail === true }
      // A missing preview never fails the save: the archive already landed.
      if (!next.thumbnail) next.thumbnail = await pushPreview(saved.cloudId).catch(() => false)
      rememberCloudCopy(project.id, next)
      setCopy(next)
      setVersions(undefined)
      setNotice(copy ? `Updated to v${saved.version}.` : 'Saved to the cloud.')
    } catch (reason) {
      setError(reasonOf(reason, 'The cloud save could not be uploaded.'))
    } finally {
      setBusy('')
    }
  }

  async function uploadPreview(): Promise<void> {
    if (!copy || busy) return
    setBusy('preview')
    setError('')
    setNotice('')
    try {
      if (!(await pushPreview(copy.cloudId))) throw new Error('This project has no preview image yet. Open the Showcase once, then try again.')
      const next: CloudCopy = { ...copy, thumbnail: true }
      rememberCloudCopy(project.id, next)
      setCopy(next)
      setNotice('Preview uploaded.')
    } catch (reason) {
      setError(reasonOf(reason, 'The preview could not be uploaded.'))
    } finally {
      setBusy('')
    }
  }


  async function loadVersions(): Promise<void> {
    if (!copy || busy) return
    setBusy('versions')
    setError('')
    try {
      setVersions((await listCloudVersions(copy.cloudId)).versions)
    } catch (reason) {
      setError(reasonOf(reason, 'The version list could not be loaded.'))
    } finally {
      setBusy('')
    }
  }

  async function restore(version: number): Promise<void> {
    if (!copy || busy) return
    setBusy(`restore-${version}`)
    setError('')
    try {
      const saved = await restoreCloudVersion(copy.cloudId, version)
      const next: CloudCopy = { cloudId: saved.cloudId, version: saved.version, savedAt: saved.updatedAt, thumbnail: saved.thumbnail === true }
      rememberCloudCopy(project.id, next)
      setCopy(next)
      setVersions(undefined)
      setNotice(`v${version} is current again (published as v${saved.version}).`)
    } catch (reason) {
      setError(reasonOf(reason, 'That version could not be restored.'))
    } finally {
      setBusy('')
    }
  }

  async function remove(): Promise<void> {
    if (!copy || busy) return
    if (!confirmAction(`Delete the cloud copy of "${project.name}"? Every stored version goes with it. This cannot be undone.`)) return
    setBusy('delete')
    setError('')
    try {
      await deleteCloudProject(copy.cloudId)
      forgetCloudCopy(project.id)
      setCopy(undefined)
      setVersions(undefined)
      setNotice('Cloud copy deleted.')
    } catch (reason) {
      setError(reasonOf(reason, 'The cloud copy could not be deleted.'))
    } finally {
      setBusy('')
    }
  }

  const link = copy ? cloudLink(copy.cloudId) : ''
  return <section className="cloud-panel">
    <h3>Cloud save</h3>
    <p className="support">Telegram-backed backup. Anyone with the link can open it — there is no account.</p>
    {!copy && <label className="cloud-field">Invite code
      <input value={invite} autoComplete="off" spellCheck={false} aria-label="Cloud invite code" onChange={(event) => { setInvite(event.target.value); rememberInvite(event.target.value) }} />
    </label>}
    {copy && <>
      <p className="support cloud-state">v{copy.version} · saved {new Date(copy.savedAt).toLocaleString()}</p>
      <input className="cloud-link" aria-label="Cloud link" readOnly value={link} onFocus={(event) => event.currentTarget.select()} />
      <div className="cloud-actions">
        <button type="button" disabled={busy !== ''} onClick={() => void navigator.clipboard?.writeText(link).then(() => setNotice('Link copied.'), () => setNotice('Select the link and copy it.'))}>Copy link</button>
        <button type="button" disabled={busy !== ''} onClick={() => void loadVersions()}>{busy === 'versions' ? 'Loading...' : versions ? 'Refresh versions' : 'Versions'}</button>
      </div>
    </>}
    <button className="project-export cloud-save" type="button" disabled={busy !== ''} onClick={() => void save()}>
      {busy === 'save' ? 'Uploading...' : copy ? `Update cloud copy v${copy.version} → v${copy.version + 1}` : 'Save to cloud'}
    </button>
    {copy && !copy.thumbnail && (project.thumbnail
      ? <button className="cloud-preview" type="button" disabled={busy !== ''} onClick={() => void uploadPreview()}>
        {busy === 'preview' ? 'Uploading preview...' : 'Upload preview image'}
      </button>
      : <p className="support cloud-preview-note">No preview image yet. Riverify captures one while the Showcase is open — it lands after a moment, then uploads with the next save.</p>)}
    {versions && <ul className="cloud-versions">{versions.map((entry) => <li key={entry.version}>
      <span>v{entry.version} · {new Date(entry.createdAt).toLocaleDateString()} · {megabytes(entry.bytes)}</span>
      {entry.version === copy?.version
        ? <small>current</small>
        : <button type="button" disabled={busy !== ''} onClick={() => void restore(entry.version)}>{busy === `restore-${entry.version}` ? '...' : 'Restore'}</button>}
    </li>)}</ul>}
    {notice && <p className="support cloud-notice">{notice}</p>}
    {error && <div className="error" role="alert">{error}</div>}
    {copy && <button className="cloud-delete" type="button" disabled={busy !== ''} onClick={() => void remove()}>Delete cloud copy</button>}
  </section>
}
