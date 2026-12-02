/**
 * Import page → "Open a cloud save": paste the link (or the id) a save was shared with, fetch the
 * bytes and hand them to the existing review screen as a File. The cloud is a byte source, not a
 * second importer — parsing, review and saving stay in ProjectImportWorkspace.
 */
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PROJECT_MIME_TYPE, projectFileName } from '../persistence/projectImport'
import { ownedBuffer } from '../persistence/riverifyArchive'
import { downloadCloudProject, fetchCloudProject } from './client'
import { cloudEnabled, parseCloudId, type CloudCopy } from './config'
import './cloud.css'

export function CloudImportPanel({ onFile }: { onFile: (file: File, cloud?: CloudCopy) => void }) {
  const [params] = useSearchParams()
  const [value, setValue] = useState(() => params.get('cloud') ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const autoLoaded = useRef(false)

  useEffect(() => {
    // No dependency array on purpose: `useSearchParams` returns a new object every render. The ref is
    // what makes it once-only, and the URL gate keeps a plain build from fetching anything.
    const shared = params.get('cloud')
    if (!shared || autoLoaded.current || !cloudEnabled()) return
    autoLoaded.current = true
    void load(shared)
  })

  if (!cloudEnabled()) return null

  async function load(input: string): Promise<void> {
    const cloudId = parseCloudId(input)
    if (!cloudId) {
      setError('That is not a Riverify cloud link or id.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const meta = await fetchCloudProject(cloudId)
      if (meta.hasPassword) throw new Error('This cloud save is password-protected. Open Riverify with the password locally — cloud import cannot unlock it yet.')
      const bytes = await downloadCloudProject(cloudId)
      onFile(new File([ownedBuffer(bytes)], projectFileName(meta.name), { type: PROJECT_MIME_TYPE }), { cloudId, version: meta.version, savedAt: meta.updatedAt })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The cloud save could not be downloaded.')
    } finally {
      setBusy(false)
    }
  }

  return <section className="cloud-panel cloud-import">
    <h3>Open a cloud save</h3>
    <p className="support">Paste the link a save was shared with, or its id.</p>
    <div className="cloud-actions">
      <input className="cloud-link" aria-label="Cloud link or id" placeholder="https://…/import?cloud=…" value={value} spellCheck={false} onChange={(event) => setValue(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !busy) void load(value) }} />
      <button type="button" disabled={busy} onClick={() => void load(value)}>{busy ? 'Downloading...' : 'Open'}</button>
    </div>
    {error && <div className="error" role="alert">{error}</div>}
  </section>
}
