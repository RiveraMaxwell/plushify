import { isPatternTemplate, type PatternPiece, type ProjectModel, type Vec2 } from '../types/project'

export interface UvMapPiece {
  id: number
  displayId: number
  name: string
  path: string
  seamPath: string
  center: Vec2
  labelFontSize: number
  linkedCount: number
  viewBox: string
  /** Direction line endpoints in the flipped display space (matches `path`), when set. */
  direction?: [Vec2, Vec2]
  directionType?: 'stretch' | 'nap'
}


export interface UvMapGeometry {
  viewBox: string
  flipY: number
  pieces: UvMapPiece[]
  point: (uv: Vec2) => Vec2
}

export function buildUvMapGeometry(model: ProjectModel, pattern: PatternPiece[]): UvMapGeometry {
  const representativePieces = pattern.filter(isPatternTemplate)
  const linkedCounts = new Map<number, number>()
  pattern.forEach((piece) => {
    const representativeId = piece.templateId ?? piece.id
    linkedCounts.set(representativeId, (linkedCounts.get(representativeId) ?? 0) + 1)
  })
  const usedUvIds = new Set<number>()
  representativePieces.forEach((piece) => piece.faceIds.forEach((faceId) =>
    model.faces[faceId]?.uvs.forEach((uvId) => usedUvIds.add(uvId))))

  let minX = Number.POSITIVE_INFINITY, maxX = Number.NEGATIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY, maxY = Number.NEGATIVE_INFINITY
  usedUvIds.forEach((uvId) => {
    const uv = model.uvs[uvId]
    if (!uv) return
    minX = Math.min(minX, uv[0]); maxX = Math.max(maxX, uv[0])
    minY = Math.min(minY, uv[1]); maxY = Math.max(maxY, uv[1])
  })
  if (!Number.isFinite(minX)) minX = maxX = minY = maxY = 0
  const width = Math.max(maxX - minX, .1), height = Math.max(maxY - minY, .1)
  const padding = Math.max(width, height) * .12, flipY = maxY + minY
  const point = (uv: Vec2): Vec2 => [uv[0], flipY - uv[1]]

  const pieces = representativePieces.map((piece) => {
    const path: string[] = [], seamPath: string[] = []
    let labelCenter: Vec2 = [0, 0], labelRadius = 0
    let pieceMinX = Number.POSITIVE_INFINITY, pieceMaxX = Number.NEGATIVE_INFINITY
    let pieceMinY = Number.POSITIVE_INFINITY, pieceMaxY = Number.NEGATIVE_INFINITY
    piece.faceIds.forEach((faceId) => {
      const face = model.faces[faceId]
      if (!face) return
      const points = face.uvs.map((uvId) => point(model.uvs[uvId]))
      path.push(`M${points.map((value) => value.join(' ')).join('L')}Z`)
      points.forEach(([x, y]) => {
        pieceMinX = Math.min(pieceMinX, x); pieceMaxX = Math.max(pieceMaxX, x)
        pieceMinY = Math.min(pieceMinY, y); pieceMaxY = Math.max(pieceMaxY, y)
      })
      const sides = points.map((point, index) => Math.hypot(point[0] - points[(index + 1) % 3][0], point[1] - points[(index + 1) % 3][1]))
      const perimeter = sides.reduce((sum, side) => sum + side, 0)
      const twiceArea = Math.abs((points[1][0] - points[0][0]) * (points[2][1] - points[0][1]) - (points[2][0] - points[0][0]) * (points[1][1] - points[0][1]))
      const radius = perimeter ? twiceArea / perimeter : 0
      if (radius > labelRadius) {
        // The incenter and inradius define a circle guaranteed to remain inside this face.
        labelCenter = [
          (sides[1] * points[0][0] + sides[2] * points[1][0] + sides[0] * points[2][0]) / perimeter,
          (sides[1] * points[0][1] + sides[2] * points[1][1] + sides[0] * points[2][1]) / perimeter,
        ]
        labelRadius = radius
      }
      face.uvs.forEach((_, edge) => {
        if ((face.seamMask & (1 << edge)) === 0) return
        const a = points[edge], b = points[(edge + 1) % 3]
        seamPath.push(`M${a.join(' ')}L${b.join(' ')}`)
      })
    })
    const linkedCount = linkedCounts.get(piece.id) ?? 1
    const secondaryLabel = `Piece_ID ${piece.displayId}`
    const longestLabel = Math.max(piece.name.length, secondaryLabel.length, 1)
    const pieceWidth = Math.max(pieceMaxX - pieceMinX, 0)
    const pieceHeight = Math.max(pieceMaxY - pieceMinY, 0)
    const fittedSize = Math.min(.07, pieceWidth * .9 / (longestLabel * .58), pieceHeight * .36)
    // Clipping guarantees containment; this floor keeps labels legible on highly triangulated pieces.
    const labelFontSize = Math.max(.026, Number.isFinite(fittedSize) ? fittedSize : labelRadius)
    const pieceSize = Math.max(pieceWidth, pieceHeight, .001)
    const piecePadding = pieceSize * .08
    const centerX = (pieceMinX + pieceMaxX) / 2, centerY = (pieceMinY + pieceMaxY) / 2
    let viewWidth = pieceWidth + piecePadding * 2, viewHeight = pieceHeight + piecePadding * 2
    const previewRatio = 1
    if (viewWidth / viewHeight < previewRatio) viewWidth = viewHeight * previewRatio
    else viewHeight = viewWidth / previewRatio
    return {
      id: piece.id,
      displayId: piece.displayId,
      name: piece.name,
      path: path.join(''),
      seamPath: seamPath.join(''),
      center: labelCenter,
      labelFontSize,
      linkedCount,
      viewBox: `${centerX - viewWidth / 2} ${centerY - viewHeight / 2} ${viewWidth} ${viewHeight}`,
      direction: piece.direction ? [point(piece.direction[0]), point(piece.direction[1])] : undefined,
      directionType: piece.direction ? (piece.directionType ?? 'nap') : undefined,
    } satisfies UvMapPiece

  })

  return { viewBox: `${minX - padding} ${minY - padding} ${width + padding * 2} ${height + padding * 2}`, flipY, pieces, point }
}