import { describe, expect, it } from 'vitest'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { migrateDocument, type Schema2Document } from './migrateDocument'
import { createProjectArchive, parseProjectData } from './stitchformArchive'
import { exportPlush } from './projectImport'

function project(): Schema2Document {
  return {
    schemaVersion: 2, id: 'source-id', name: 'Encrypted fox', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    model: { vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], uvs: [[0, 0], [1, 0], [0, 1]], faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 7 }], originalSize: [1, 1, 1e-9] },
    seamEdges: ['0:1', '0:2', '1:2'],
    pattern: [{ id: 0, displayId: 1, name: 'Body', faceIds: [0], colorId: 'fabric-1', rotation: 0 }],
    colors: [{ id: 'fabric-1', name: 'Rust', value: '#a04b31' }],
    markingAssets: [{ id: 'eye/one', name: 'Eye', image: 'data:image/png;base64,cG5n', width: .1, height: .1 }],
    markings: [{ id: 'mark-1', assetId: 'eye/one', pieceId: 0, position: [.2, .3], scale: 1.5, rotation: 25, mirrored: true }],
    settings: { sizeCm: 55, seamAllowanceMm: 7 },
  }
}

describe('Stitchform archives', () => {
  it('round-trips split project data and external marking artwork', async () => {
    const original = project()
    const archive = await createProjectArchive(migrateDocument(original), '3.0.0')
    const imported = await parseProjectData(archive)

    expect(new TextDecoder().decode(archive.slice(0, 2))).toBe('PK')
    expect(imported.source).toBe('stitchform')
    expect(imported.project.id).not.toBe(original.id)
    expect(imported.project).toMatchObject({ name: original.name, sourceMesh: { model: original.model }, pieceSet: { pieces: original.pattern }, materialPlan: { fabrics: original.colors }, decorationLayer: { elements: original.markings }, productionProfile: { allowanceMm: original.settings?.seamAllowanceMm } })
    expect(imported.project.decorationLayer.assets[0]).toEqual(original.markingAssets?.[0])
  })

  it('writes a canonical schema-3 document in a version-four manifest with integrity hashes', async () => {
    const files = unzipSync(await createProjectArchive(migrateDocument(project())))
    const manifest = JSON.parse(strFromU8(files['manifest.json']))
    const document = JSON.parse(strFromU8(files['document/schema-3.json']))
    expect(manifest).toMatchObject({ format: 'stitchform-archive', formatVersion: 4 })
    expect(manifest.checksums['document/schema-3.json']).toMatch(/^[a-f0-9]{64}$/)
    expect(document).toMatchObject({ schemaVersion: 3, sourceMesh: expect.any(Object), cutGraph: expect.any(Object), pieceSet: expect.any(Object), materialPlan: expect.any(Object), decorationLayer: expect.any(Object), productionProfile: expect.any(Object) })
    expect(document).not.toHaveProperty('settings')
    expect(document).not.toHaveProperty('model')
    expect(document.decorationLayer.elements[0]).not.toHaveProperty('uv')
  })

  it('never emits the legacy uv alias when a source document only supplies uv coordinates', async () => {
    const legacyUvOnly = { ...project(), markings: [{ id: 'mark-1', assetId: 'eye/one', pieceId: 0, uv: [.2, .3], scale: 1.5, rotation: 25, mirrored: true }] }
    const files = unzipSync(await createProjectArchive(migrateDocument(legacyUvOnly)))
    const document = JSON.parse(strFromU8(files['document/schema-3.json']))
    expect(document.decorationLayer.elements).toHaveLength(1)
    expect(document.decorationLayer.elements[0]).not.toHaveProperty('uv')
    expect(document.decorationLayer.elements[0].position).toEqual([.2, .3])
  })

  it('rejects modified project entries', async () => {
    const files = unzipSync(await createProjectArchive(migrateDocument(project())))
    files['document/schema-3.json'] = strToU8('{}')

    await expect(parseProjectData(zipSync(files))).rejects.toThrow('integrity check')
  })

  it('continues to import version-one JSON exports', async () => {
    const imported = await parseProjectData(new TextEncoder().encode(exportPlush(migrateDocument(project()))))
    expect(imported.project.name).toBe('Encrypted fox')
  })
})