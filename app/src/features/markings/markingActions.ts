import { representativePieceId, type MarkingAsset, type PatternMarking, type PatternPiece, type ProjectModel, type Vec2, type Vec3 } from '../../types/project'

export function createMarking(assetId: string, pieceId: number, position: Vec2): PatternMarking {
  return {
    id: crypto.randomUUID(),
    assetId,
    pieceId,
    position,
    scale: 1,
    rotation: 0,
    mirrored: false,
  }
}

export async function createMarkingAsset(file: File): Promise<MarkingAsset> {
  if (file.type !== 'image/png' && !file.name.toLowerCase().endsWith('.png')) throw new Error('Choose a PNG image.')
  const image = await readFile(file)
  const dimensions = await imageDimensions(image)
  const longestSide = Math.max(dimensions.width, dimensions.height)
  return {
    id: crypto.randomUUID(),
    name: file.name.replace(/\.png$/i, '') || 'Untitled marking',
    image,
    width: 0.14 * dimensions.width / longestSide,
    height: 0.14 * dimensions.height / longestSide,
  }
}

export function removeMarkingAsset(assets: MarkingAsset[], markings: PatternMarking[], assetId: string) {
  return { markingAssets: assets.filter((asset) => asset.id !== assetId), markings: markings.filter((marking) => marking.assetId !== assetId) }
}

export function updateMarking(markings: PatternMarking[], id: string, changes: Partial<PatternMarking>): PatternMarking[] {
  return markings.map((marking) => marking.id === id ? { ...marking, ...changes, position: changes.position ?? marking.position, id } : marking)
}

export function removeMarking(markings: PatternMarking[], id: string): PatternMarking[] {
  return markings.filter((marking) => marking.id !== id)
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('The PNG could not be read.'))
    reader.onerror = () => reject(new Error('The PNG could not be read.'))
    reader.readAsDataURL(file)
  })
}

function imageDimensions(source: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight })
    image.onerror = () => reject(new Error('The selected file is not a valid PNG image.'))
    image.src = source
  })
}

export function positionFromUv(model: ProjectModel, pattern: PatternPiece[], pieceId: number, uv: Vec2): Vec3 | undefined {
  const representativeId = representativePieceId(pattern, pieceId)
  for (const face of model.faces) {
    if (representativePieceId(pattern, face.pieceId) !== representativeId) continue
    const coordinates = face.uvs.map((id) => model.uvs[id])
    const weights = barycentricWeights(uv, coordinates[0], coordinates[1], coordinates[2])
    if (!weights || weights.some((weight) => weight < -1e-5)) continue
    const vertices = face.vertices.map((id) => model.vertices[id])
    return [0, 1, 2].map((axis) => weights.reduce((sum, weight, index) => sum + weight * vertices[index][axis], 0)) as Vec3
  }
}

function barycentricWeights(point: Vec2, a: Vec2, b: Vec2, c: Vec2): Vec3 | undefined {
  const denominator = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
  if (Math.abs(denominator) < Number.EPSILON) return
  const first = ((b[1] - c[1]) * (point[0] - c[0]) + (c[0] - b[0]) * (point[1] - c[1])) / denominator
  const second = ((c[1] - a[1]) * (point[0] - c[0]) + (a[0] - c[0]) * (point[1] - c[1])) / denominator
  return [first, second, 1 - first - second]
}