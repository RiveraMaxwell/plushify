import { describe, expect, it } from 'vitest'
import { currentObjFileName, sanitizeObjGroupName, serializeCurrentObj } from './objExport'
import type { PatternPiece, ProjectModel } from '../types/project'

const model: ProjectModel = {
  vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [-1, 0, 0]],
  uvs: [[0, 0], [1, 0], [0, 1]],
  faces: [
    { vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 },
    { vertices: [0, 2, 3], uvs: [0, 2, 1], pieceId: 1, seamMask: 7 },
  ],
  originalSize: [2, 1, 0],
}
const pattern: PatternPiece[] = [
  { id: 0, displayId: 0 + 1, name: 'Body / front!', faceIds: [0], colorId: 'red', rotation: 0 },
  { id: 1, displayId: 1 + 1, name: 'Body copy', faceIds: [1], colorId: 'red', templateId: 0, rotation: 0 },
]

describe('serializeCurrentObj', () => {
  it('writes vertices, UVs, grouped triangular faces, and 1-based indices', () => {
    const output = serializeCurrentObj(model, pattern)
    expect(output).toContain('v 1 0 0')
    expect(output).toContain('vt 0 1')
    expect(output).toContain('g Body_front')
    expect(output).toContain('g Body_copy')
    expect(output).toContain('f 1/1 2/2 3/3')
    expect(output).toContain('f 1/1 3/3 4/2')
    expect(output).not.toMatch(/f [^\n]*(?:^|\s)0\//m)
    expect(output.match(/^g /gm)).toHaveLength(2)
  })

  it('sanitizes group and download names', () => {
    expect(sanitizeObjGroupName('  Ear (left) / A  ')).toBe('Ear_left_A')
    expect(currentObjFileName(' My Plush! ')).toBe('my-plush-current.obj')
  })
})