import { createProject, representativePieceId, type DecorationAsset, type DecorationElement, type FabricColor, type MeshFace, type PatternPiece, type StudioDocument, type Vec2, type Vec3 } from '../../types/project'

type JsonObject = Record<string, unknown>

/** One-way adapter for historical Plushify JSON. Original-format fields do not escape this module. */
export function importPlushifyProject(value: unknown, warnings: string[] = []): StudioDocument {
  if (!isObject(value)) throw new Error('This .plush file does not contain a project object.')
  if (!Array.isArray(value.nodes) || !Array.isArray(value.faces)) throw new Error('Unsupported .plush file: model nodes and faces are missing.')
  const vertices = tuples(value.nodes, 3, 'model nodes') as Vec3[]
  const uvs = tuples(value.patternCoordinates, 2, 'pattern coordinates') as Vec2[]
  if (!vertices.length || !uvs.length) throw new Error('Unsupported .plush file: geometry or UV coordinates are empty.')
  const colors = convertColors(value.color), pattern = convertPattern(value.pattern, colors)
  const owners = new Map<number, number>()
  pattern.forEach((piece) => piece.faceIds.forEach((faceId) => {
    if (owners.has(faceId)) throw new Error(`Legacy pattern face ${faceId} belongs to more than one piece.`)
    owners.set(faceId, piece.id)
  }))
  const faces = value.faces.map((entry, faceId): MeshFace => {
    if (!isObject(entry)) throw new Error(`Legacy face ${faceId} is invalid.`)
    const nodes = triple(entry.nodes), uvIds = triple(entry.patternCoordinateIdx)
    if (!nodes || !uvIds) throw new Error(`Legacy face ${faceId} is missing triangle indices.`)
    if (nodes.some((id) => id < 0 || id >= vertices.length)) throw new Error(`Legacy face ${faceId} references a missing model node.`)
    if (uvIds.some((id) => id < 0 || id >= uvs.length)) throw new Error(`Legacy face ${faceId} references a missing pattern coordinate.`)
    const pieceId = owners.get(faceId)
    if (pieceId === undefined) throw new Error(`Legacy face ${faceId} does not belong to a pattern piece.`)
    return { vertices: nodes, uvs: uvIds, pieceId, seamMask: Math.max(0, Math.min(7, Math.trunc(finite(entry.seamInfo) ?? 0))) }
  })
  const project = createProject(text(value.name) ?? 'Imported model', { vertices, uvs, faces, originalSize: ranges(vertices) }, pattern)
  project.materialPlan = { fabrics: colors }
  const decoration = convertDecoration(value.marking, pattern)
  project.decorationLayer = decoration
  const size = positive(value.size) ?? 50, allowance = isObject(value.settings) ? nonNegative(value.settings.seamAllowance) ?? 6 : 6
  project.sourceMesh.modelToPhysicalScale = size / project.sourceMesh.model.originalSize[2]; project.productionProfile = { allowanceMm: allowance, paper: 'A4' }
  const sourceCount = Array.isArray(value.marking) ? value.marking.reduce((count, asset) => count + (isObject(asset) && Array.isArray(asset.instances) ? asset.instances.length : 0), 0) : 0
  if (project.decorationLayer.elements.length < sourceCount) warnings.push(`${sourceCount - project.decorationLayer.elements.length} invalid marking${sourceCount - project.decorationLayer.elements.length === 1 ? '' : 's'} skipped.`)
  return project
}

function convertDecoration(value: unknown, pattern: PatternPiece[]): { assets: DecorationAsset[]; elements: DecorationElement[] } {
  if (!Array.isArray(value)) return { assets: [], elements: [] }
  const assets: DecorationAsset[] = [], elements: DecorationElement[] = [], pieceIds = new Set(pattern.map((piece) => piece.id))
  value.forEach((entry, assetIndex) => {
    if (!isObject(entry) || !Array.isArray(entry.instances)) return
    const image = text(entry.img ?? entry.image), width = positive(entry.width), height = positive(entry.height)
    if (!image || !width || !height || !/^data:image\/(png|svg\+xml)[;,]/i.test(image)) return
    const assetId = text(entry.id) ?? `imported-asset-${assetIndex + 1}`
    assets.push({ id: assetId, name: text(entry.name) ?? `Artwork ${assetIndex + 1}`, image, width: Math.min(width, 2), height: Math.min(height, 2) })
    entry.instances.forEach((instance, instanceIndex) => {
      if (!isObject(instance)) return
      const x = finite(instance.x), y = finite(instance.y), pieceId = finite(instance.piece)
      if (x === undefined || y === undefined || pieceId === undefined || !pieceIds.has(pieceId)) return
      elements.push({ id: text(instance.id) ?? `imported-element-${assetIndex + 1}-${instanceIndex + 1}`, assetId, pieceId: representativePieceId(pattern, pieceId), position: [x, y], scale: positive(instance.scale) ?? 1, rotation: (finite(instance.rotation) ?? 0) * 180 / Math.PI, mirrored: instance.mirror === true || instance.mirrored === true })
    })
  })
  return { assets, elements }
}

function convertPattern(value: unknown, colors: FabricColor[]): PatternPiece[] {
  if (!Array.isArray(value) || !value.length) throw new Error('Unsupported .plush file: pattern pieces are missing.')
  return value.map((entry, index) => {
    const item = isObject(entry) ? entry : {}, faceIds = Array.isArray(item.faces) ? item.faces : []
    if (!faceIds.every(Number.isInteger)) throw new Error(`Legacy pattern piece ${index + 1} has invalid face references.`)
    const colorIndex = Number.isInteger(item.color) ? item.color as number : 0
    return { id: index, templateId: Number.isInteger(item.linkedWith) ? item.linkedWith as number : index, displayId: index + 1, name: text(item.name) ?? `Piece ${index + 1}`, faceIds: faceIds as number[], colorId: colors[colorIndex]?.id ?? colors[0].id, rotation: finite(item.rotation) ?? 0 }
  })
}

function convertColors(value: unknown): FabricColor[] {
  if (!Array.isArray(value) || !value.length) return [{ id: 'fabric-1', name: 'Main fabric', value: '#999999' }]
  return value.map((entry, index) => { const item = isObject(entry) ? entry : undefined; return { id: `fabric-${index + 1}`, name: text(item?.name) ?? `Fabric ${index + 1}`, value: typeof entry === 'string' ? entry : text(item?.color) ?? '#999999' } })
}

function tuples(value: unknown, length: number, label: string): number[][] { if (!Array.isArray(value)) throw new Error(`The project is missing ${label}.`); return value.map((entry, index) => { if (!Array.isArray(entry) || entry.length < length || entry.slice(0, length).some((item) => finite(item) === undefined)) throw new Error(`Invalid ${label} entry at index ${index}.`); return entry.slice(0, length) as number[] }) }
function ranges(vertices: Vec3[]): Vec3 { const min = [...vertices[0]], max = [...vertices[0]]; vertices.forEach((vertex) => vertex.forEach((value, axis) => { min[axis] = Math.min(min[axis], value); max[axis] = Math.max(max[axis], value) })); return max.map((value, axis) => Math.max(value - min[axis], 1e-9)) as Vec3 }
function triple(value: unknown): [number, number, number] | undefined { return Array.isArray(value) && value.length === 3 && value.every(Number.isInteger) ? value as [number, number, number] : undefined }
function isObject(value: unknown): value is JsonObject { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function text(value: unknown): string | undefined { return typeof value === 'string' && value.trim() ? value : undefined }
function finite(value: unknown): number | undefined { return typeof value === 'number' && Number.isFinite(value) ? value : undefined }
function positive(value: unknown): number | undefined { const number = finite(value); return number !== undefined && number > 0 ? number : undefined }
function nonNegative(value: unknown): number | undefined { const number = finite(value); return number !== undefined && number >= 0 ? number : undefined }