import { representativePieceId, type DecorationStroke, type MarkingAsset, type PatternMarking, type PatternPiece, type ProjectModel, type Vec2, type Vec3 } from '../types/project'

/** Stroke CRUD — immutable, mirroring the element helpers. */
export function createStroke(pieceId: number, points: Vec2[], color: string, size: number): DecorationStroke {
  return { id: crypto.randomUUID(), pieceId, points: points.map((point) => [...point] as Vec2), color, size }
}
export function updateStroke(strokes: DecorationStroke[], id: string, changes: Partial<DecorationStroke>): DecorationStroke[] {
  return strokes.map((stroke) => stroke.id === id ? { ...stroke, ...changes, id } : stroke)
}
export function removeStroke(strokes: DecorationStroke[], id: string): DecorationStroke[] {
  return strokes.filter((stroke) => stroke.id !== id)
}
export function clearStrokes(strokes: DecorationStroke[]): DecorationStroke[] {
  return strokes.length ? [] : strokes
}

/** Last edit wins: stamp the changed element above every sibling. */
export function bringToFront(elements: PatternMarking[], id: string): PatternMarking[] {
  const top = elements.reduce((max, element) => Math.max(max, element.zIndex ?? 0), 0)
  return elements.map((element) => element.id === id ? { ...element, zIndex: top + 1 } : element)
}

/**
 * Mirror a transform edit to every member of the same printable template family. The *delta*
 * is copied (position/scale/rotation/mirror/visibility flags), not the absolute UV anchor:
 * each twin keeps its own position in its own UV island. ponytail: no UV-mirror map here;
 * upgrade path is to compose the measured `mirroredUvMaps` map when twins need axis reflection.
 */
export function withSymmetry(beforeElements: PatternMarking[], afterElements: PatternMarking[], pieces: PatternPiece[], changedId: string): PatternMarking[] {
  const before = beforeElements.find((element) => element.id === changedId)
  const after = afterElements.find((element) => element.id === changedId)
  if (!before || !after) return afterElements
  const family = (pieceId: number) => representativePieceId(pieces, pieceId)
  const target = family(after.pieceId)
  const dx = after.position[0] - before.position[0]
  const dy = after.position[1] - before.position[1]
  const scaleRatio = before.scale ? after.scale / before.scale : 1
  const rotationDelta = after.rotation - before.rotation
  // Copy only fields that actually changed; untouched visibility flags may differ per twin.
  const changes: Partial<PatternMarking> = {}
  if (after.mirrored !== before.mirrored) changes.mirrored = after.mirrored
  if (after.showInPattern !== before.showInPattern) changes.showInPattern = after.showInPattern
  if (after.showIn3D !== before.showIn3D) changes.showIn3D = after.showIn3D
  return afterElements.map((element) => {
    if (element.id === changedId || family(element.pieceId) !== target) return element
    return {
      ...element,
      ...changes,
      position: [element.position[0] + dx, element.position[1] + dy] as Vec2,
      scale: element.scale * (after.scale !== before.scale ? scaleRatio : 1),
      rotation: element.rotation + (after.rotation !== before.rotation ? rotationDelta : 0),
    }
  })
}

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

/** Insert one marking per printable member of a template family. */
export function createMarkingFamily(assetId: string, pieces: PatternPiece[], pieceId: number): PatternMarking[] {
  const representativeId = representativePieceId(pieces, pieceId)
  return pieces
    .filter((piece) => representativePieceId(pieces, piece.id) === representativeId)
    .map((piece) => ({ ...createMarking(assetId, piece.id, [.5, .5]), mirrored: Boolean(piece.mirrored) }))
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