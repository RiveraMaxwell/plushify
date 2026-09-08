import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import type { ProcessedObj } from '../../geometry/obj'
import { getImportDraft, saveImportDraft, saveProject } from '../../persistence/database'
import type { ImportDraft, ProjectModel } from '../../types/project'
import { standRotationFromFrame } from '../preview/standRotation'
import { processModel } from '../../workers/processModel'
import { Header } from '../layout/Header'
import { LoadingScreen } from '../loading/LoadingScreen'
import { PreparationPanel } from './PreparationPanel'
import { analyzeImportDraft, beginImportDraft, convertImportDraft, reviseImportDraft, type ImportDraftLifecyclePorts } from './importDraftLifecycle'
import { SAMPLE_OBJ_URL, SAMPLE_OBJ_FILE_NAME, sampleProjectName } from './sampleProject'

interface PreparationWorkspaceProps {
  PreviewComponent: ComponentType<{ model?: ProjectModel; hint?: string; hideCameraPanel?: boolean; orientationGuide?: boolean; standRotation?: [number, number, number, number] }>
}

const lifecyclePorts: ImportDraftLifecyclePorts = { analyze: processModel, saveDraft: saveImportDraft, saveProject }

export function PreparationWorkspace({ PreviewComponent }: PreparationWorkspaceProps) {
  const navigate = useNavigate()
  const { draftId } = useParams()
  const [draft, setDraft] = useState<ImportDraft>()
  const [loadingDraft, setLoadingDraft] = useState(Boolean(draftId))
  const [error, setError] = useState('')
  const [processing, setProcessing] = useState(false)

  useEffect(() => {
    if (!draftId) return
    void getImportDraft(draftId).then((stored) => {
      if (stored) setDraft(stored)
      else setError('This preparation draft no longer exists.')
      setLoadingDraft(false)
    })
  }, [draftId])

  const [searchParams] = useSearchParams()
  const sampleRequested = searchParams.get('sample') === '1'
  const triedSample = useRef(false)
  const namedSample = useRef(false)

  useEffect(() => {
    if (!sampleRequested || draftId || draft || triedSample.current) return
    triedSample.current = true
    void (async () => {
      setProcessing(true)
      try {
        const response = await fetch(SAMPLE_OBJ_URL)
        if (!response.ok) throw new Error(`Sample could not be loaded (${response.status}).`)
        const text = await response.text()
        const file = new File([text], SAMPLE_OBJ_FILE_NAME, { type: 'text/plain' })
        await loadFile(file)
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'The sample project could not be loaded.')
      } finally {
        setProcessing(false)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sampleRequested, draftId, draft])

  useEffect(() => {
    if (!sampleRequested || !draft || namedSample.current) return
    namedSample.current = true
    void updateDraft({ projectName: sampleProjectName() })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sampleRequested, draft])

  async function loadFile(file?: File) {
    if (!file) return
    setError('')
    if (!file.name.toLowerCase().endsWith('.obj')) {
      setError('Choose a Wavefront .obj file.')
      return
    }
    setProcessing(true)
    try {
      await beginImportDraft(file.name, await file.text(), lifecyclePorts, setDraft)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The preparation draft could not be saved.')
    } finally {
      setProcessing(false)
    }
  }

  async function retry() {
    if (!draft?.sourceText) return
    setProcessing(true)
    try {
      await analyzeImportDraft(draft, lifecyclePorts, setDraft)
    } finally {
      setProcessing(false)
    }
  }

  async function updateDraft(changes: Partial<ImportDraft>) {
    if (draft) await reviseImportDraft(draft, changes, lifecyclePorts.saveDraft, setDraft)
  }

  async function create() {
    if (!draft) return
    const project = await convertImportDraft(draft, lifecyclePorts, setDraft)
    navigate(`/workspace/${project.id}?tool=Cutter`)
  }

  const result = draft?.processed as ProcessedObj | undefined
  const chosenFrame = draft?.coordinateFrame
  const standRotation = useMemo(
    () => (chosenFrame ? standRotationFromFrame(chosenFrame.up, chosenFrame.front) : undefined),
    [chosenFrame],
  )
  if (loadingDraft) return <LoadingScreen />
  return (
    <main className="app-shell import-shell">
      <Header hideActions />
      <section className="workspace compact">
        <Link className="back" to="/">Back to projects</Link>
        <div className="import-heading">
          <div>
            <span className="eyebrow">Preparation workspace</span>
            <h1>Prepare in your own order.</h1>
            <p>The local draft exists before analysis and every choice can be revisited.</p>
          </div>
          {draft && <small>{draft.status.replace('-', ' ')}</small>}
        </div>
        {processing ? (
          <div className="studio-card import-studio"><LoadingScreen /></div>
        ) : (
          <div className={`studio-card import-studio${result?.model ? '' : ' without-preview'}`}>
            <PreparationPanel
              draft={draft}
              result={result}
              processing={processing}
              error={error}
              onChooseFile={(file) => void loadFile(file)}
              onChange={(changes) => void updateDraft(changes)}
              onCreate={() => void create()}
              onRetry={() => void retry()}
            />
            {result?.model && <PreviewComponent
              model={result.model}
              hint={draft?.activeTool === 'coordinate-frame' ? 'Use an orientation button to rotate the plushie, then drag the preview to check it from every side.' : undefined}
              hideCameraPanel
              orientationGuide={draft?.activeTool === 'coordinate-frame'}
              standRotation={standRotation}
            />}
          </div>
        )}
      </section>
    </main>
  )
}
