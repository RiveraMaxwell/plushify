// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { ProcessedObj } from '../../geometry/obj'
import type { ImportDraft, StudioDocument } from '../../types/project'
import { analyzeImportDraft, beginImportDraft, convertImportDraft, reviseImportDraft, rotateFrameAxes, type ImportDraftLifecyclePorts } from './importDraftLifecycle'
import type { Vec3 } from '../../types/project'

const processed = {
  model: { vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], uvs: [[0, 0], [1, 0], [0, 1]], faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 }], originalSize: [1, 1, 0] },
  unreducedModel: { vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], uvs: [[0, 0], [1, 0], [0, 1]], faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 }], originalSize: [1, 1, 0] },
  pieces: [{ id: 0, displayId: 1, name: 'Piece 1', faceIds: [0], colorId: 'fabric-1', rotation: 0 }],
  diagnostics: { objectCount: 1, groupCount: 1, stretch: { score: .05 } },
} as ProcessedObj

function makePorts(analyze: ImportDraftLifecyclePorts['analyze'] = vi.fn().mockResolvedValue(processed)) {
  const drafts: ImportDraft[] = []
  const projects: StudioDocument[] = []
  const saveDraft = vi.fn(async (draft: ImportDraft) => { drafts.push(structuredClone(draft)) })
  const saveProject = vi.fn(async (project: StudioDocument) => { projects.push(structuredClone(project)) })
  return { drafts, projects, ports: { analyze, saveDraft, saveProject } satisfies ImportDraftLifecyclePorts }
}

describe('rotateFrameAxes', () => {
  it('rotates the frame 90° around Y (spin in place) without ever changing length', () => {
    const identity: { up: Vec3; front: Vec3 } = { up: [0, 1, 0], front: [0, 0, 1] }
    const first = rotateFrameAxes(identity.up, identity.front, 'y')
    expect(first.up).toEqual([0, 1, 0])
    expect(first.front[0]).toBeCloseTo(1)
    expect(first.front[1]).toBeCloseTo(0)
    expect(first.front[2]).toBeCloseTo(0)
    const second = rotateFrameAxes(first.up, first.front, 'y')
    expect(second.front[0]).toBeCloseTo(0)
    expect(second.front[2]).toBeCloseTo(-1)
    const third = rotateFrameAxes(second.up, second.front, 'y')
    expect(third.front[0]).toBeCloseTo(-1)
    expect(third.front[2]).toBeCloseTo(0)
    expect(Math.hypot(...third.up)).toBeCloseTo(1)
    expect(Math.hypot(...third.front)).toBeCloseTo(1)
  })

  it('tumbles a lying-flat model around X 90° per click without limit', () => {
    let { up, front } = rotateFrameAxes([0, 0, 1], [0, 1, 0], 'x')
    expect(up[0]).toBeCloseTo(0)
    expect(up[1]).toBeCloseTo(-1)
    expect(up[2]).toBeCloseTo(0)
    let cycles = 0
    while (cycles < 3) {
      const next = rotateFrameAxes(up, front, 'x')
      up = next.up
      front = next.front
      cycles++
    }
    expect(up[0]).toBeCloseTo(0)
    expect(up[1]).toBeCloseTo(0)
    expect(up[2]).toBeCloseTo(1)
  })

  it('spins up around Z while front stays on the axis of rotation', () => {
    const { up, front } = rotateFrameAxes([0, 1, 0], [0, 0, 1], 'z')
    expect(up[0]).toBeCloseTo(-1)
    expect(up[1]).toBeCloseTo(0)
    expect(up[2]).toBeCloseTo(0)
    expect(front).toEqual([0, 0, 1])
  })
})

describe('preparation draft lifecycle', () => {
  it('persists a queued checkpoint before analysis', async () => {
    const test = makePorts()
    const result = await beginImportDraft('shape.obj', 'v 0 0 0', test.ports)
    expect(test.drafts.map((draft) => draft.status)).toEqual(['queued', 'analyzing', 'ready'])
    expect(result.status).toBe('ready')
  })

  it('persists a failure and can retry the same draft', async () => {
    const analyze = vi.fn().mockRejectedValueOnce(new Error('bad mesh')).mockResolvedValueOnce(processed)
    const test = makePorts(analyze)
    const failed = await beginImportDraft('shape.obj', 'broken', test.ports)
    expect(failed).toMatchObject({ status: 'failed', error: 'bad mesh' })
    const recovered = await analyzeImportDraft(failed, test.ports)
    expect(recovered.status).toBe('ready')
  })

  it('saves edits and marks the draft converted after creating a project', async () => {
    const test = makePorts()
    const draft = await beginImportDraft('shape.obj', 'source', test.ports)
    const edited = await reviseImportDraft(draft, { projectName: 'Calibrated form', usePieceFamilies: true }, test.ports.saveDraft)
    const project = await convertImportDraft(edited, test.ports)
    expect(project.name).toBe('Calibrated form')
    expect(test.drafts.at(-1)).toMatchObject({ status: 'converted', convertedProjectId: project.id })
    expect(test.projects).toHaveLength(1)
  })

  it('bakes the prepared rotation into the workspace geometry and resets the frame to identity', async () => {
    const test = makePorts()
    const draft = await beginImportDraft('shape.obj', 'source', test.ports)
    // Modeled lying flat: Z up → baked so the workspace shows it standing (Y up).
    const edited = await reviseImportDraft(draft, { coordinateFrame: { up: [0, 0, 1], front: [0, 1, 0], scale: 1 } }, test.ports.saveDraft)
    const project = await convertImportDraft(edited, test.ports)
    expect(project.sourceMesh.coordinateFrame).toEqual({ right: [1, 0, 0], up: [0, 1, 0], front: [0, 0, 1] })
    const vertices = project.sourceMesh.model.vertices
    expect(vertices[1]).toEqual([-1, 0, 0])
    expect(vertices[2]).toEqual([0, 0, 1])
  })
})
