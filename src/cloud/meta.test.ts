import { describe, expect, it } from 'vitest'
import { createProject } from '../types/project'
import { cloudMeta } from './meta'

const project = createProject('Cloud fox', {
  vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
  uvs: [[0, 0], [1, 0], [0, 1]],
  faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 }],
  originalSize: [1, 1, 1],
}, [{ id: 0, displayId: 1, name: 'Body', faceIds: [0], colorId: 'fabric-1', rotation: 0 }])

describe('cloud caption metadata', () => {
  it('measures the project the way the vault table shows it', async () => {
    const meta = await cloudMeta(project)
    expect(meta).toMatchObject({ projectId: project.id, pieces: 1, colors: 1 })
    // Identity frame at 50 cm per model unit, flat triangle: length 0, width 50, height 50.
    expect(meta.size).toEqual([0, 50, 50])
    expect(meta.pages).toBeGreaterThanOrEqual(1)
  })

  it('still names the project when it has no pieces to measure', async () => {
    const uncut = createProject('Uncut', { vertices: [], uvs: [], faces: [], originalSize: [1, 1, 1] }, [])
    expect((await cloudMeta(uncut)).pieces).toBe(0)
    expect((await cloudMeta(uncut)).projectId).toBe(uncut.id)
  })
})
