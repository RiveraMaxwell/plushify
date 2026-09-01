import { describe, expect, it } from 'vitest'
import { buildUvMapGeometry } from './uvMap'
import type { PatternPiece, ProjectModel, Vec2, Vec3 } from '../types/project'

describe('buildUvMapGeometry', () => {
  it('collapses many triangle faces into one path per representative piece', () => {
    const faceCount = 5_000
    const vertices: Vec3[] = Array.from({ length: faceCount + 2 }, (_, index) => [index, index % 2, 0] as Vec3)
    const uvs: Vec2[] = vertices.map(([x, y]) => [x, y])
    const model: ProjectModel = {
      vertices,
      uvs,
      faces: Array.from({ length: faceCount }, (_, index) => ({ vertices: [index, index + 1, index + 2], uvs: [index, index + 1, index + 2], pieceId: 0, seamMask: index === 0 ? 7 : 0 } as ProjectModel['faces'][number])),
      originalSize: [faceCount, 1, 0],
    }
    const pattern: PatternPiece[] = [{ id: 0, displayId: 0 + 1, name: 'Body', faceIds: model.faces.map((_, index) => index), colorId: 'fabric-1', rotation: 0 }]
    const started = performance.now()
    const result = buildUvMapGeometry(model, pattern)
    expect(result.pieces).toHaveLength(1)
    expect(result.pieces[0].path.match(/M/g)).toHaveLength(faceCount)
    expect(result.pieces[0].seamPath.match(/M/g)).toHaveLength(3)
    expect(result.pieces[0].labelFontSize).toBeGreaterThan(0)
    expect(result.pieces[0].labelFontSize).toBeLessThanOrEqual(.07)
    const viewBox = result.pieces[0].viewBox.split(' ').map(Number)
    expect(viewBox).toHaveLength(4)
    expect(viewBox[2] / viewBox[3]).toBeCloseTo(1)
    expect(performance.now() - started).toBeLessThan(1_000)
  })
})