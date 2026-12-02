import { useState, type ComponentType } from 'react'
import { useNavigate } from 'react-router-dom'
import { CloudImportPanel } from '../../cloud/CloudImportPanel'
// CLOUD-SAVES: the imported copy stays linked to its cloud save, so "Update" edits the same one.
import { rememberCloudCopy, type CloudCopy } from '../../cloud/config'
import { saveProject } from '../../persistence/database'
import { MAX_PROJECT_FILE_BYTES, type ImportedProject, type ProjectImportDetails } from '../../persistence/projectImport'
import { parseProjectData } from '../../persistence/riverifyArchive'
import { isPatternTemplate, type FabricColor, type PatternPiece, type ProjectModel } from '../../types/project'
import { PatternWorkspace } from '../pattern/PatternWorkspace'
import { Header } from '../layout/Header'

interface ProjectImportWorkspaceProps {
  PreviewComponent: ComponentType<{ model?: ProjectModel; pattern?: PatternPiece[]; fabrics?: FabricColor[]; hideCameraPanel?: boolean }>
}

interface Review { file: File; imported: ImportedProject; cloud?: CloudCopy }

function formatBytes(bytes: number): string {
  return bytes < 1024 ? `${bytes} B` : bytes < 1024 ** 2 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 ** 2).toFixed(1)} MB`
}

/** Human-readable provenance for the reviewed file, e.g. "Archive v4 · document schema 3 · Riverify 3.2.1". */
function importDetailsLine(details: ProjectImportDetails): string {
  const container = details.container === 'archive' ? 'Archive' : details.container === 'json' ? 'Project file' : 'Raw project'
  const parts = [`${container}${details.formatVersion !== undefined ? ` v${details.formatVersion}` : ''}`, `document schema ${details.schemaVersion}`]
  if (details.generatorVersion) parts.push(`Riverify ${details.generatorVersion}`)
  return parts.join(' · ')
}

export function ProjectImportWorkspace({ PreviewComponent }: ProjectImportWorkspaceProps) {
  const navigate = useNavigate()
  const [review, setReview] = useState<Review>()
  const [error, setError] = useState('')
  const [parsing, setParsing] = useState(false)
  const [saving, setSaving] = useState(false)

  async function chooseFile(file?: File, cloud?: CloudCopy) {
    if (!file) return
    setError('')
    setReview(undefined)
    if (!/\.riverify$/i.test(file.name)) { setError('Choose a .riverify project file.'); return }
    if (file.size > MAX_PROJECT_FILE_BYTES) { setError('This project file is larger than the 25 MB import limit.'); return }
    setParsing(true)
    try {
      setReview({ file, imported: await parseProjectData(await file.arrayBuffer()), cloud })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The project could not be read.')
    } finally {
      setParsing(false)
    }
  }

  async function confirmImport() {
    if (!review) return
    setSaving(true)
    setError('')
    try {
      await saveProject(review.imported.project)
      if (review.cloud) rememberCloudCopy(review.imported.project.id, review.cloud)
      navigate(`/workspace/${review.imported.project.id}?tool=Showcase`, { state: { importNotice: review.imported.warnings.join(' ') } })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The project could not be saved.')
      setSaving(false)
    }
  }

  const project = review?.imported.project
  const model = project?.sourceMesh.model
  return <main className="app-shell import-shell">
    <Header backLabel="Back to dashboard" />
    <section className="workspace compact">
      <div className={`studio-card import-studio project-import-studio${model ? ' has-review' : ' without-preview'}`}>
        <section className="import-panel project-import-panel">
          {!review ? <>
            <h2>{parsing ? 'Reading file...' : 'Select a file'}</h2>
            <label className={`dropzone${parsing ? ' disabled' : ''}`} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); if (!parsing) void chooseFile(event.dataTransfer.files[0]) }}>
              <input type="file" accept=".riverify" disabled={parsing} onChange={(event) => { void chooseFile(event.target.files?.[0]); event.currentTarget.value = '' }} />
              <span className="drop-icon">{parsing ? '...' : 'SF'}</span><strong>Drop or select a .riverify file</strong>
            </label>
            <CloudImportPanel onFile={(file, cloud) => void chooseFile(file, cloud)} />
          </> : null}
          {error && <div className="error" role="alert">{error}</div>}
        </section>
        {review && model && <div className="import-review-content"><header className="import-review-header"><h2>{project.name}</h2><p className="support import-file-name">{review.file.name} · {formatBytes(review.file.size)}</p><p className="support import-details">{importDetailsLine(review.imported.details)}</p>{review.imported.warnings.length > 0 && <div className="import-warnings">{review.imported.warnings.join(' ')}</div>}</header><div className="import-preview-grid"><PatternWorkspace model={model} pieces={project.pieceSet.pieces} showLabels={false} showControls={false} /><PreviewComponent model={model} pattern={project.pieceSet.pieces} fabrics={project.materialPlan.fabrics} hideCameraPanel /></div><div className="import-review-metrics"><div><strong>{project.pieceSet.pieces.filter(isPatternTemplate).length}</strong><span>unique pieces</span></div><div><strong>{project.materialPlan.fabrics.length}</strong><span>fabrics</span></div><div><strong>{project.decorationLayer.assets.length}</strong><span>artwork</span></div><div><strong>{project.productionProfile.allowanceMm} mm</strong><span>allowance</span></div></div><div className="project-import-actions"><button type="button" disabled={saving} onClick={() => navigate('/')}>Cancel</button><label>Choose another file<input type="file" accept=".riverify" disabled={saving} onChange={(event) => { void chooseFile(event.target.files?.[0]); event.currentTarget.value = '' }} /></label><button className="primary" type="button" disabled={saving} onClick={() => void confirmImport()}>{saving ? 'Importing...' : 'Import project'} <span>→</span></button></div></div>}
      </div>
    </section>
  </main>
}