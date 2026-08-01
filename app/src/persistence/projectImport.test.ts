import { describe, expect, it } from 'vitest'
import { migrateDocument, type Schema2Document } from './migrateDocument'
import { exportPlush, parseProjectFile, projectFileName } from './projectImport'

const currentProject = (): Schema2Document => ({
  schemaVersion: 2,
  id: 'existing-id',
  name: 'Round trip',
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
  model: {
    vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
    uvs: [[0, 0], [1, 0], [0, 1]],
    faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 }],
    originalSize: [1, 1, 1e-9],
  },
  seamEdges: ['0:1', '0:2', '1:2'],
  pattern: [{ id: 0, displayId: 1, name: 'Body', faceIds: [0], colorId: 'fabric-1', rotation: .5 }],
  colors: [{ id: 'fabric-1', name: 'Main', value: '#123456' }],
  markingAssets: [],
  markings: [],
  settings: { sizeCm: 42, seamAllowanceMm: 8 },
})

describe('Stitchform project files', () => {
  it('exports a canonical schema-3 envelope and imports it with a fresh identity', () => {
    const original = currentProject()
    const serialized = exportPlush(migrateDocument(original), '1.2.3')
    const envelope = JSON.parse(serialized)
    const imported = parseProjectFile(serialized)

    expect(envelope).toMatchObject({ format: 'stitchform-project', formatVersion: 2, generator: { name: 'Stitchform', version: '1.2.3' } })
    expect(envelope.project).toMatchObject({ schemaVersion: 3, sourceMesh: expect.any(Object), cutGraph: expect.any(Object), pieceSet: expect.any(Object), materialPlan: expect.any(Object), decorationLayer: expect.any(Object), productionProfile: expect.any(Object) })
    expect(envelope.project).not.toHaveProperty('settings')
    expect(imported.source).toBe('stitchform')
    expect(imported.project.id).not.toBe(original.id)
    expect(imported.project).toMatchObject({ name: original.name, sourceMesh: { model: original.model }, productionProfile: { allowanceMm: original.settings?.seamAllowanceMm } })
  })

  it('uses a safe project filename', () => {
    expect(projectFileName(' My Plush / v2! ')).toBe('my_plush_v2.stitchform')
    expect(projectFileName('***')).toBe('untitled-project.stitchform')
  })

  it('rejects malformed and future project files', () => {
    expect(() => parseProjectFile('{nope')).toThrow('not valid JSON')
    expect(() => parseProjectFile(JSON.stringify({ format: 'stitchform-project', formatVersion: 9, project: {} }))).toThrow('Unsupported Stitchform project version')
  })
})