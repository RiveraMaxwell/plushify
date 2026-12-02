import { describe, expect, it } from 'vitest'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { migrateDocument, type Schema2Document } from './migrateDocument'
import { archiveSummary, createProjectArchive, parseProjectData } from './riverifyArchive'
import { exportPlush } from './projectImport'
import { createProjectScene } from '../features/preview/projectScenes'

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

describe('Riverify archives', () => {
  it('round-trips split project data and external marking artwork', async () => {
    const original = project()
    const archive = await createProjectArchive(migrateDocument(original), '3.0.0')
    const imported = await parseProjectData(archive)

    expect(new TextDecoder().decode(archive.slice(0, 2))).toBe('PK')
    expect(imported.source).toBe('riverify')
    expect(imported.project.id).not.toBe(original.id)
    expect(imported.project).toMatchObject({ name: original.name, sourceMesh: { model: original.model }, pieceSet: { pieces: original.pattern }, materialPlan: { fabrics: original.colors }, decorationLayer: { elements: original.markings }, productionProfile: { allowanceMm: original.settings?.seamAllowanceMm } })
    expect(imported.project.decorationLayer.assets[0]).toEqual(original.markingAssets?.[0])
  })

  it('counts only unique pattern templates in archive summaries', () => {
    const source = migrateDocument(project())
    source.pieceSet.pieces.push({ ...source.pieceSet.pieces[0], id: 1, displayId: 2, templateId: 0, name: 'Body mirror' })
    expect(archiveSummary(source)).toMatchObject({ pieces: 1, fabrics: 1, markingImages: 1 })
  })

  it('writes a canonical schema-3 document in a version-five manifest with integrity hashes', async () => {
    const files = unzipSync(await createProjectArchive(migrateDocument(project())))
    const manifest = JSON.parse(strFromU8(files['manifest.json']))
    const document = JSON.parse(strFromU8(files['document/schema-3.json']))
    expect(manifest).toMatchObject({ format: 'riverify-archive', formatVersion: 5 })
    expect(manifest.checksums['document/schema-3.json']).toMatch(/^[a-f0-9]{64}$/)
    expect(document).toMatchObject({ schemaVersion: 3, sourceMesh: expect.any(Object), cutGraph: expect.any(Object), pieceSet: expect.any(Object), materialPlan: expect.any(Object), decorationLayer: expect.any(Object), productionProfile: expect.any(Object) })
    expect(document).not.toHaveProperty('settings')
    expect(document).not.toHaveProperty('model')
    expect(document.decorationLayer.elements[0]).not.toHaveProperty('uv')
  })

  it('still imports a version-four archive, which predates scenes', async () => {
    // Version 5 added one zip entry per scene. A v4 archive has no `scenes` key at all, and the
    // checksums never covered manifest.json, so only the version stamp has to change here.
    const files = unzipSync(await createProjectArchive(migrateDocument(project())))
    const manifest = JSON.parse(strFromU8(files['manifest.json']))
    manifest.formatVersion = 4
    delete manifest.scenes
    files['manifest.json'] = strToU8(JSON.stringify(manifest))

    const imported = await parseProjectData(zipSync(files))

    expect(imported.project.scenes).toEqual([])
    expect(imported.project.sourceMesh.model).toEqual(project().model)
  })

  it('round-trips the calibration display orientation', async () => {
    const source = migrateDocument(project())
    source.sourceMesh.previewOrientation = { up: [0, 0, 1], front: [0, -1, 0] }

    const imported = await parseProjectData(await createProjectArchive(source))

    expect(imported.project.sourceMesh.previewOrientation).toEqual(source.sourceMesh.previewOrientation)
  })

  it('never emits the legacy uv alias when a source document only supplies uv coordinates', async () => {
    const legacyUvOnly = { ...project(), markings: [{ id: 'mark-1', assetId: 'eye/one', pieceId: 0, uv: [.2, .3], scale: 1.5, rotation: 25, mirrored: true }] }
    const files = unzipSync(await createProjectArchive(migrateDocument(legacyUvOnly)))
    const document = JSON.parse(strFromU8(files['document/schema-3.json']))
    expect(document.decorationLayer.elements).toHaveLength(1)
    expect(document.decorationLayer.elements[0]).not.toHaveProperty('uv')
    expect(document.decorationLayer.elements[0].position).toEqual([.2, .3])
  })

  it('round-trips project scenes as their own zip entries', async () => {
    const source = migrateDocument(project())
    const packageZip = zipSync({ 'scene.json': strToU8(JSON.stringify({ format: 'riverify-scene', formatVersion: 3, name: 'Studio shelf' })), 'scene.glb': new Uint8Array([1, 2, 3]) })
    const scene = createProjectScene('Studio shelf', packageZip)
    source.scenes = [scene]
    source.sceneId = scene.id

    const archive = await createProjectArchive(source)
    const files = unzipSync(archive)
    const manifest = JSON.parse(strFromU8(files['manifest.json']))
    const document = JSON.parse(strFromU8(files['document/schema-3.json']))
    expect(manifest.scenes).toEqual([{ id: scene.id, name: 'Studio shelf', path: `scenes/${scene.id}.zip`, createdAt: scene.createdAt }])
    // The package rides as a binary entry; the document keeps the row without the megabytes.
    expect(document.scenes).toEqual([{ id: scene.id, name: 'Studio shelf', createdAt: scene.createdAt }])
    expect(files[`scenes/${scene.id}.zip`]).toEqual(packageZip)

    const imported = await parseProjectData(archive)
    expect(imported.project.scenes).toEqual([scene])
    expect(imported.project.sceneId).toBe(scene.id)
  })

  it('keeps the scene and its package while the pointer says none', async () => {
    const source = migrateDocument(project())
    const scene = createProjectScene('Studio shelf', zipSync({ 'scene.json': strToU8('{}'), 'scene.glb': new Uint8Array([1]) }))
    source.scenes = [scene]
    source.sceneId = null

    const imported = await parseProjectData(await createProjectArchive(source))

    expect(imported.project.scenes).toEqual([scene])
    expect(imported.project.sceneId).toBeNull()
  })

  it('carries an empty scene list for a project that never imported one', async () => {
    const files = unzipSync(await createProjectArchive(migrateDocument(project())))
    const manifest = JSON.parse(strFromU8(files['manifest.json']))
    const document = JSON.parse(strFromU8(files['document/schema-3.json']))
    expect(manifest.scenes).toEqual([])
    expect(document.scenes).toEqual([])
    expect(document.sceneId).toBeNull()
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