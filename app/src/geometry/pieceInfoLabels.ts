import { type PatternPiece, type ProjectModel, type Vec2 } from '../types/project'

export type PieceInfoMode = 'id' | 'name'

export interface PieceInfoLabel {
  pieceId: number
  text: string
  fontSize: number
  cx: number
  cy: number
  /** Degrees; 0 or 90 — text stays readable, never upside down. */
  rotation: number
  /** Pill dimensions already measured (label search used these exact sizes). */
  pillW: number
  pillH: number
  triangles: [number, number][][]
}

/** A font this small is unreadable; the piece is skipped instead of painting a smear. */
export const PIECE_LABEL_MIN_FONT = 5

/** Label font is 20% of the piece's smaller UV side so it stays inside the footprint. */
const PIECE_LABEL_RATIO = 0.2

/** Fallback text width when no canvas measure is supplied (monospace ≈ 0.6em per glyph). */
const ESTIMATED_GLYPH_WIDTH = 0.6

export type MeasureText = (text: string, fontSize: number) => number

const defaultMeasureText: MeasureText = (text, fontSize) => text.length * fontSize * ESTIMATED_GLYPH_WIDTH

const flip = (uv: Vec2, size: number): [number, number] => [uv[0] * size, (1 - uv[1]) * size]

function pointInTriangle(px: number, py: number, t: [number, number][]): boolean {
  const [a, b, c] = t
  const s1 = (px - a[0]) * (b[1] - a[1]) - (py - a[1]) * (b[0] - a[0])
  const s2 = (px - b[0]) * (c[1] - b[1]) - (py - b[1]) * (c[0] - b[0])
  const s3 = (px - c[0]) * (a[1] - c[1]) - (py - c[1]) * (a[0] - c[0])
  const anyNeg = s1 < 0 || s2 < 0 || s3 < 0
  const anyPos = s1 > 0 || s2 > 0 || s3 > 0
  return !(anyNeg && anyPos)
}

function insideFootprint(px: number, py: number, triangles: [number, number][][]): boolean {
  return triangles.some((t) => pointInTriangle(px, py, t))
}

/** True when the axis-aligned rect is fully inside the piece's triangle union. */
function rectFullyInside(cx: number, cy: number, w: number, h: number, step: number, triangles: [number, number][][]): boolean {
  const halfW = w / 2, halfH = h / 2
  const points: [number, number][] = [
    [cx - halfW, cy - halfH], [cx + halfW, cy - halfH],
    [cx - halfW, cy + halfH], [cx + halfW, cy + halfH],
  ]
  for (let x = cx - halfW; x <= cx + halfW; x += step)
    for (let y = cy - halfH; y <= cy + halfH; y += step)
      points.push([x, y])
  return points.every(([x, y]) => insideFootprint(x, y, triangles))
}

/** Try 0° (then 90°) over a grid plus the bbox center; pick the fit closest to center. */
function findPlacement(
  pillW: number, pillH: number, fontSize: number,
  bbox: { minX: number; minY: number; maxX: number; maxY: number },
  triangles: [number, number][][],
): { cx: number; cy: number; rotation: number } {
  const centerX = (bbox.minX + bbox.maxX) / 2
  const centerY = (bbox.minY + bbox.maxY) / 2
  const gridStep = Math.max(fontSize, 4)
  const fitStep = Math.max(fontSize / 3, 2)
  let best: { cx: number; cy: number; rotation: number; d2: number } | undefined

  const tryAt = (cx: number, cy: number, rotation: number) => {
    if (!rectFullyInside(cx, cy, rotation === 0 ? pillW : pillH, rotation === 0 ? pillH : pillW, fitStep, triangles)) return
    const d2 = (cx - centerX) ** 2 + (cy - centerY) ** 2
    if (!best || d2 < best.d2) best = { cx, cy, rotation, d2 }
  }

  const considerRotation = (rotation: number) => {
    const w = rotation === 0 ? pillW : pillH
    const h = rotation === 0 ? pillH : pillW
    for (let cx = bbox.minX + w / 2; cx <= bbox.maxX - w / 2 + 1e-9; cx += gridStep)
      for (let cy = bbox.minY + h / 2; cy <= bbox.maxY - h / 2 + 1e-9; cy += gridStep)
        tryAt(cx, cy, rotation)
    tryAt(centerX, centerY, rotation)
  }

  considerRotation(0)
  if (!best) considerRotation(90)
  return best ?? { cx: centerX, cy: centerY, rotation: 0 }
}

export function computePieceInfoLabels(
  model: ProjectModel, pattern: PatternPiece[], mode: PieceInfoMode, size: number,
  measureText: MeasureText = defaultMeasureText,
): PieceInfoLabel[] {
  const labels: PieceInfoLabel[] = []
  pattern.forEach((piece) => {
    const triangles: [number, number][][] = []
    let minX = Number.POSITIVE_INFINITY, maxX = Number.NEGATIVE_INFINITY
    let minY = Number.POSITIVE_INFINITY, maxY = Number.NEGATIVE_INFINITY
    piece.faceIds.forEach((faceId) => {
      const face = model.faces[faceId]
      const pts = face?.uvs.map((uvId) => flip(model.uvs[uvId], size))
      if (!pts || pts.some((p) => !p.every(Number.isFinite))) return
      triangles.push(pts)
      pts.forEach(([x, y]) => {
        minX = Math.min(minX, x); maxX = Math.max(maxX, x)
        minY = Math.min(minY, y); maxY = Math.max(maxY, y)
      })
    })
    if (!triangles.length || !Number.isFinite(minX)) return
    const fontSize = PIECE_LABEL_RATIO * Math.min(maxX - minX, maxY - minY)
    if (fontSize < PIECE_LABEL_MIN_FONT) return
    const text = mode === 'id' ? `#${piece.displayId}` : piece.name
    const textWidth = measureText(text, fontSize)
    const pillW = Math.min(textWidth + fontSize, fontSize * 8)
    const pillH = fontSize * 1.35
    const { cx, cy, rotation } = findPlacement(pillW, pillH, fontSize, { minX, minY, maxX, maxY }, triangles)
    labels.push({ pieceId: piece.id, text, fontSize, cx, cy, rotation, pillW, pillH, triangles })
  })
  return labels
}
