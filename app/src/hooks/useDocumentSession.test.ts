import { describe, expect, it } from 'vitest'
import { executeDocumentCommand } from './useDocumentSession'
import { createProject, type PatternPiece, type ProjectModel } from '../types/project'

const model: ProjectModel = { vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 1]], uvs: [[0, 0], [1, 0], [0, 1]], faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 1, seamMask: 7 }], originalSize: [1, 1, 1] }
const pattern: PatternPiece[] = [{ id: 1, displayId: 2, name: 'Front', faceIds: [0], colorId: 'fabric-1', rotation: 0 }]
const project = createProject('Doc', model, pattern)

describe('executeDocumentCommand', () => {
  it('toggles symmetric assignment', () => {
    expect(executeDocumentCommand(project, { type: 'set-material-symmetry', enabled: false }).materialPlan.symmetricAssignment).toBe(false)
  })

  it('keeps symmetric assignment through fabric edits', () => {
    const off = executeDocumentCommand(project, { type: 'set-material-symmetry', enabled: false })
    const next = executeDocumentCommand(off, { type: 'replace-materials', fabrics: off.materialPlan.fabrics })
    expect(next.materialPlan.symmetricAssignment).toBe(false)
  })
})