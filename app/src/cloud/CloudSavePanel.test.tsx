import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createProject } from '../types/project'
import { CloudSavePanel } from './CloudSavePanel'
import { rememberCloudCopy } from './config'

const project = createProject('Cloud fox', {
  vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
  uvs: [[0, 0], [1, 0], [0, 1]],
  faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 }],
  originalSize: [1, 1, 1],
}, [{ id: 0, displayId: 1, name: 'Body', faceIds: [0], colorId: 'fabric-1', rotation: 0 }])

const cloudId = 'A7K3M9P2QR5TVXY8B1C4D6E0FZ'

describe('CloudSavePanel', () => {
  afterEach(() => { cleanup(); vi.unstubAllEnvs(); localStorage.clear() })

  it('renders nothing when the build has no cloud URL', () => {
    vi.stubEnv('VITE_CLOUD_URL', '')
    const { container } = render(<CloudSavePanel project={project} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('asks for the first upload, then offers an update for a remembered copy', () => {
    vi.stubEnv('VITE_CLOUD_URL', 'https://cloud.test')
    const first = render(<CloudSavePanel project={project} />)
    expect(screen.getByRole('button', { name: /save to cloud/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/invite code/i)).toBeInTheDocument()
    first.unmount()

    rememberCloudCopy(project.id, { cloudId, version: 2, savedAt: '2026-10-25T00:00:00.000Z' })
    render(<CloudSavePanel project={project} />)
    expect(screen.getByRole('button', { name: /update cloud copy v2/i })).toBeInTheDocument()
    expect((screen.getByLabelText('Cloud link') as HTMLInputElement).value.endsWith(cloudId)).toBe(true)
  })

  it('asks for a preview when the cloud copy has none, and offers to upload one once captured', () => {
    vi.stubEnv('VITE_CLOUD_URL', 'https://cloud.test')
    rememberCloudCopy(project.id, { cloudId, version: 1, savedAt: '2026-10-25T00:00:00.000Z' })
    const first = render(<CloudSavePanel project={project} />)
    expect(screen.getByText(/no preview image yet/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /upload preview image/i })).not.toBeInTheDocument()
    first.unmount()

    const captured = { ...project, thumbnail: 'data:image/png;base64,iVBORw0KGgo=' }
    render(<CloudSavePanel project={captured} />)
    expect(screen.getByRole('button', { name: /upload preview image/i })).toBeInTheDocument()
    expect(screen.queryByText(/no preview image yet/i)).not.toBeInTheDocument()
  })
})
