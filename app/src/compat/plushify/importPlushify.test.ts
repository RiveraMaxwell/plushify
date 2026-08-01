import { describe, expect, it } from 'vitest'
import { importPlushifyProject } from './importPlushify'

describe('original Plushify compatibility', () => {
  const legacy = {
    name: 'Legacy fox',
    nodes: [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
    patternCoordinates: [[0, 0], [1, 0], [0, 1]],
    faces: [{ nodes: [0, 1, 2], patternCoordinateIdx: [0, 1, 2], seamInfo: 5 }],
    pattern: [{ faces: [0], name: 'Ear', color: 0, rotation: Math.PI / 4 }],
    color: [{ name: 'Rust', color: '#a04b31' }],
    marking: [{ name: 'Eye', img: 'data:image/png;base64,cG5n', width: .1, height: .1, instances: [{ piece: 0, x: .2, y: .3, scale: 1.5, rotation: Math.PI / 2, mirror: true }] }],
    size: 63,
    settings: { seamAllowance: 9 },
  }

  it('converts original geometry, settings, colors, and marking units', () => {
    const project = importPlushifyProject(legacy)
    expect(project.sourceMesh.model.faces[0]).toEqual({ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 5 })
    expect(project.pieceSet.pieces[0]).toMatchObject({ name: 'Ear', colorId: 'fabric-1', rotation: Math.PI / 4 })
    expect(project.materialPlan.fabrics[0]).toMatchObject({ name: 'Rust', value: '#a04b31' })
    expect(project.productionProfile.allowanceMm).toBe(9)
    expect(project.decorationLayer.elements[0]).toMatchObject({ pieceId: 0, position: [.2, .3], scale: 1.5, rotation: 90, mirrored: true })
  })

  it('rejects missing and out-of-range legacy references', () => {
    expect(() => importPlushifyProject({ ...legacy, faces: [{ ...legacy.faces[0], nodes: [0, 1, 99] }] })).toThrow('missing model node')
    expect(() => importPlushifyProject({ ...legacy, pattern: [{ ...legacy.pattern[0], faces: [] }] })).toThrow('does not belong to a pattern piece')
  })
})