import { describe, expect, it } from 'vitest'
import { createProject, type PatternPiece, type ProjectModel } from '../types/project'
import { createProjectScene } from '../features/preview/projectScenes'
import { toStoredDocument } from './migrateDocument'
import { normalizeMarkingData, normalizeProject } from './normalizeProject'

const png = 'data:image/png;base64,cG5n'
const pattern: PatternPiece[] = [
  { id: 1, displayId: 1 + 1, name: 'Front', faceIds: [0], colorId: 'fabric-1', rotation: 0 },
  { id: 2, displayId: 2 + 1, name: 'Linked front', faceIds: [1], colorId: 'fabric-1', templateId: 1, rotation: 0 },
]
const model: ProjectModel = { vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 1]], uvs: [[0, 0], [1, 0], [0, 1]], faces: [{ vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 1, seamMask: 7 }], originalSize: [1, 1, 1] }

describe('normalizeMarkingData', () => {
  it('normalizes assets and flat instances while preserving the new format', () => {
    const result = normalizeMarkingData(
      [{ id: 'asset-1', name: 'Freckle', image: png, width: 0.12, height: 0.08 }],
      [{ id: 'mark-1', assetId: 'asset-1', pieceId: 2, uv: [0.25, 0.75], scale: 1.5, rotation: 30, mirrored: true }],
      pattern,
    )

    expect(result.assets).toEqual([{ id: 'asset-1', name: 'Freckle', image: png, width: 0.12, height: 0.08 }])
    expect(result.markings).toEqual([{
      id: 'mark-1', assetId: 'asset-1', pieceId: 1, position: [0.25, 0.75], scale: 1.5, rotation: 30, mirrored: true, zIndex: 0,
    }])
  })

  it('drops malformed assets, unknown assets, and orphaned pieces', () => {
    const result = normalizeMarkingData(
      [
        { id: 'valid', image: png, width: 0.1, height: 0.1 },
        { id: 'bad-image', image: 'https://example.com/image.png', width: 0.1, height: 0.1 },
        { id: 'bad-size', image: png, width: 0, height: 0.1 },
      ],
      [
        { id: 'valid-mark', assetId: 'valid', pieceId: 1, uv: [0.2, 0.3] },
        { id: 'unknown-asset', assetId: 'missing', pieceId: 1, uv: [0.2, 0.3] },
        { id: 'orphan', assetId: 'valid', pieceId: 99, uv: [0.2, 0.3] },
        { id: 'bad-uv', assetId: 'valid', pieceId: 1, uv: [Number.NaN, 0.3] },
      ],
      pattern,
    )

    expect(result.assets).toEqual([{ id: 'valid', name: 'Marking 1', image: png, width: 0.1, height: 0.1 }])
    expect(result.markings).toEqual([{
      id: 'valid-mark', assetId: 'valid', pieceId: 1, position: [0.2, 0.3], scale: 1, rotation: 0, mirrored: false, zIndex: 0,
    }])
  })
})

describe('normalizeProject schema-3 documents', () => {
  const project = createProject('Normalized', model, pattern)

  it('preserves valid production allowance including zero', () => {
    expect(normalizeProject({ ...project, productionProfile: { allowanceMm: 0, paper: 'A4' } }).productionProfile.allowanceMm).toBe(0)
  })

  it('repairs malformed production allowance', () => {
    expect(normalizeProject({ ...project, productionProfile: { allowanceMm: -2, paper: 'A4' } }).productionProfile.allowanceMm).toBe(6)
  })

  it('defaults fabric width to 150cm and preserves valid values', () => {
    expect(normalizeProject(project).productionProfile.fabricWidthCm).toBe(150)
    expect(normalizeProject({ ...project, productionProfile: { allowanceMm: 6, paper: 'A4', fabricWidthCm: 110 } }).productionProfile.fabricWidthCm).toBe(110)
    expect(normalizeProject({ ...project, productionProfile: { allowanceMm: 6, paper: 'A4', fabricWidthCm: -5 } }).productionProfile.fabricWidthCm).toBe(150)
  })

  it('preserves a valid display orientation and discards malformed values', () => {
    const previewOrientation = { up: [0, 0, 1] as [number, number, number], front: [0, -1, 0] as [number, number, number] }
    expect(normalizeProject({ ...project, sourceMesh: { ...project.sourceMesh, previewOrientation } }).sourceMesh.previewOrientation).toEqual(previewOrientation)
    const malformed = { ...project, sourceMesh: { ...project.sourceMesh, previewOrientation: { up: [0, 1], front: [0, 0, 1] } } } as unknown as typeof project
    expect(normalizeProject(malformed).sourceMesh.previewOrientation).toBeUndefined()
  })

  it('normalizes advanced print settings while preserving valid custom lines', () => {
    const productionProfile = { allowanceMm: 6, paper: 'A4' as const, advanced: { ...project.productionProfile.advanced!, marginMm: 99, scaleCorrectionPercent: 20, cutLine: { visible: false, color: '#123456', widthMm: .8, pattern: 'dotted' as const } } }
    const normalized = normalizeProject({ ...project, productionProfile }).productionProfile.advanced
    expect(normalized).toMatchObject({ marginMm: 30, scaleCorrectionPercent: 90, cutLine: { visible: false, color: '#123456', widthMm: .8, pattern: 'dotted' } })
    expect(normalized?.showPageNumbers).toBe(true)
  })

  it('renumbers untouched importer names by printable template', () => {
    const oldPattern = [
      { id: 0, displayId: 0 + 1, name: 'Piece 1', faceIds: [0], colorId: 'fabric-1', rotation: 0 },
      { id: 1, displayId: 1 + 1, name: 'Piece 2', faceIds: [1], colorId: 'fabric-1', templateId: 0, rotation: 0 },
      { id: 2, displayId: 2 + 1, name: 'Piece 3', faceIds: [2], colorId: 'fabric-1', rotation: 0 },
      { id: 3, displayId: 3 + 1, name: 'Custom ear', faceIds: [3], colorId: 'fabric-1', rotation: 0 },
    ]
    const normalized = normalizeProject({ ...project, pieceSet: { pieces: oldPattern } })

    expect(normalized.pieceSet.pieces.map((piece) => piece.name)).toEqual(['Piece 1', 'Piece 1 copy 2', 'Piece 2', 'Custom ear'])
  })

  it('includes legacy pieces in printing unless they explicitly opt out', () => {
    const normalized = normalizeProject({ ...project, pieceSet: { pieces: [{ ...pattern[0] }, { ...pattern[1], includeInPrint: false }] } })

    expect(normalized.pieceSet.pieces.map((piece) => piece.includeInPrint)).toEqual([true, false])
  })

  it('defaults symmetric assignment to enabled', () => {
    expect(normalizeProject(project).materialPlan.symmetricAssignment).toBe(true)
  })

  it('preserves an explicit symmetric assignment off', () => {
    const stored = { ...project, materialPlan: { fabrics: project.materialPlan.fabrics, symmetricAssignment: false } }
    expect(normalizeProject(stored).materialPlan.symmetricAssignment).toBe(false)
  })

  it('round-trips symmetric assignment through a stored document', () => {
    const stored = { ...project, materialPlan: { fabrics: project.materialPlan.fabrics, symmetricAssignment: false } }
    const restored = normalizeProject(JSON.parse(JSON.stringify(toStoredDocument(stored))))
    expect(restored.materialPlan.symmetricAssignment).toBe(false)
  })

  it('leaves fabrics without fur settings untouched and defaults preserved for consumers', () => {
    // Old documents round-trip byte-stable: normalize never invents fur data.
    // Part 3's UI applies DEFAULT_FUR_SETTINGS (0cm/100/0/45°) when fur is absent.
    expect(normalizeProject(project).materialPlan.fabrics[0].fur).toBeUndefined()
  })

  it('preserves valid fur settings and clamps bad values', () => {

describe('project scene normalization', () => {
  const project = createProject('Scenes', model, pattern)
  const scene = createProjectScene('Studio shelf', new Uint8Array([1, 2, 3]))

  it('keeps scene packages and the active pointer', () => {
    const normalized = normalizeProject({ ...project, scenes: [scene], sceneId: scene.id })
    expect(normalized.scenes).toEqual([scene])
    expect(normalized.sceneId).toBe(scene.id)
  })

  it('falls back to the first scene when the pointer is missing or stale', () => {
    // A project saved before scenes existed has no pointer; a hand-edited one can point at a scene
    // that is not there. Both open on a scene the project does have, rather than on nothing.
    expect(normalizeProject({ ...project, scenes: [scene] }).sceneId).toBe(scene.id)
    expect(normalizeProject({ ...project, scenes: [scene], sceneId: 'gone' }).sceneId).toBe(scene.id)
  })

  it('keeps an explicit "none" pointer while the packages stay in the project', () => {
    const normalized = normalizeProject({ ...project, scenes: [scene], sceneId: null })
    expect(normalized.sceneId).toBeNull()
    expect(normalized.scenes).toEqual([scene])
  })

  it('drops rows that are not readable scene packages', () => {
    const rows = [scene, { id: 'bad', name: 'Bad', createdAt: 'now', package: 'data:image/png;base64,cG5n' }, { id: 'incomplete', name: 'Incomplete' }]
    const normalized = normalizeProject({ ...project, scenes: rows } as unknown as typeof project)
    expect(normalized.scenes).toEqual([scene])
    expect(normalized.sceneId).toBe(scene.id)
    // An empty list is still a list: a project with no scene reports "none" rather than undefined.
    expect(normalizeProject(project)).toMatchObject({ scenes: [], sceneId: null })
  })
})

    const stored = { ...project, materialPlan: { fabrics: [{ ...project.materialPlan.fabrics[0], fur: { pileLengthCm: 1.2, density: 80, structure: 3, bendDeg: -10 } }], symmetricAssignment: true } }
    expect(normalizeProject(stored).materialPlan.fabrics[0].fur).toEqual({ pileLengthCm: 1.2, density: 80, structure: 2, bendDeg: 0 })
  })

  it('preserves the fur lighting flag and leaves it absent when unset', () => {
    const off = { ...project, materialPlan: { fabrics: [{ ...project.materialPlan.fabrics[0], fur: { pileLengthCm: 1, density: 75, structure: 0, bendDeg: 45, lighting: false } }], symmetricAssignment: true } }
    expect(normalizeProject(off).materialPlan.fabrics[0].fur).toEqual({ pileLengthCm: 1, density: 75, structure: 0, bendDeg: 45, lighting: false })
    // A fur object that never set lighting keeps it absent, so the renderer uses the default (on).
    const unset = { ...project, materialPlan: { fabrics: [{ ...project.materialPlan.fabrics[0], fur: { pileLengthCm: 1, density: 75, structure: 0, bendDeg: 45 } }], symmetricAssignment: true } }
    expect(normalizeProject(unset).materialPlan.fabrics[0].fur!.lighting).toBeUndefined()
  })
})