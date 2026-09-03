import { type PatternPiece, type ProjectModel, type Vec2 } from '../types/project'
import { largestInscribedCircle } from '../features/print/printLayout'

export type PieceInfoMode = 'id' | 'name'

export interface PieceInfoLabel {
  pieceId: number
  text: string
  fontSize: number
  cx: number
  cy: number
  /**
   * Degrees. 0/90/180/270 plus the piece's dominant-axis angle (any value,
   * e.g. a piece UV'd diagonally gets a diagonal label); the bake rotates by this.
   */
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

/** True when the pill rect (rotated by `rotation`°, centred at cx,cy) is fully inside the piece. */
function rectFullyInside(
  cx: number, cy: number, w: number, h: number, rotation: number, step: number,
  triangles: [number, number][][],
): boolean {
  const rad = rotation * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad)
  const halfW = w / 2, halfH = h / 2
  const points: [number, number][] = []
  for (let u = -halfW; u <= halfW + 1e-9; u += step)
    for (let v = -halfH; v <= halfH + 1e-9; v += step)
      points.push([cx + u * cos - v * sin, cy + u * sin + v * cos])
  return points.every(([x, y]) => insideFootprint(x, y, triangles))
}

/**
 * Outer boundary loop of the piece's triangle union (canvas-pixel space). Interior
 * edges are shared by two triangles; boundary edges appear once. Returns the largest
 * closed loop, so the inscribed-circle anchor is found in the main island.
 */
function trianglesOutline(triangles: [number, number][][]): Vec2[] {
  const pkey = (p: Vec2) => `${p[0]},${p[1]}`
  const edges = new Map<string, [Vec2, Vec2]>()
  triangles.forEach((t) => {
    for (let i = 0; i < 3; i++) {
      const a = t[i], b = t[(i + 1) % 3]
      const key = [pkey(a), pkey(b)].sort().join('|')
      if (edges.has(key)) edges.delete(key); else edges.set(key, [a, b])
    }
  })
  const adj = new Map<string, Vec2[]>()
  const add = (from: string, to: Vec2) => {
    const list = adj.get(from)
    if (list) list.push(to); else adj.set(from, [to])
  }
  edges.forEach(([a, b]) => { add(pkey(a), b); add(pkey(b), a) })
  const loops: Vec2[][] = []
  const seen = new Set<string>()
  edges.forEach(([a, b]) => {
    const start = pkey(a)
    if (seen.has(`${start}|${pkey(b)}`)) return
    const loop: Vec2[] = [a, b]
    const visited = new Set([pkey(b)])
    let cur = b, closed = false
    while (!closed) {
      const next = (adj.get(pkey(cur)) ?? []).find((p) => pkey(p) !== pkey(loop[loop.length - 2]))
      if (!next) break
      if (pkey(next) === start) { closed = true; break }
      if (visited.has(pkey(next))) break // degenerate graph (T-junction): reject this walk
      seen.add(`${pkey(cur)}|${pkey(next)}`)
      visited.add(pkey(next))
      loop.push(next)
      cur = next
    }
    // loop already starts at `a`; only accept when the walk returned to it.
    if (closed && loop.length > 3) loops.push(loop)
  })
  const area = (loop: Vec2[]) => loop.reduce((sum, [x, y], i) => {
    const [nx, ny] = loop[(i + 1) % loop.length]
    return sum + x * ny - nx * y
  }, 0)
  return loops.reduce((best, loop) => Math.abs(area(loop)) > Math.abs(area(best)) ? loop : best, loops[0] ?? [])
}

/**
 * Dominant axis of the piece in degrees [0,180): the principal axis of the outline
 * vertices (PCA). Rotated labels align to it. Axis-symmetric pieces have no dominant
 * axis (eigenvalues nearly equal) → 0, keeping labels horizontal.
 */
function dominantAngle(loop: Vec2[]): number {
  if (loop.length < 3) return 0
  const n = loop.length
  const mx = loop.reduce((s, [x]) => s + x, 0) / n, my = loop.reduce((s, [, y]) => s + y, 0) / n
  let cxx = 0, cyy = 0, cxy = 0
  loop.forEach(([x, y]) => { cxx += (x - mx) ** 2; cyy += (y - my) ** 2; cxy += (x - mx) * (y - my) })
  const trace = cxx + cyy, disc = Math.hypot(cxx - cyy, 2 * cxy)
  const lMin = Math.max((trace - disc) / 2, 0), lMax = (trace + disc) / 2
  // No strong axis (square-like) → keep the label horizontal.
  if (lMin / lMax < 1 / 1.2) return ((0.5 * Math.atan2(2 * cxy, cxx - cyy) * 180 / Math.PI) + 360) % 180
  return 0
}

const normDeg = (deg: number) => ((deg % 360) + 360) % 360

/**
 * Best label placement. Anchor = the piece's largest inscribed circle (same
 * positioning the print layout uses for `print-piece-label`). Try rotations
 * {0,90,180,270} plus the piece's dominant-axis angle (any value) at the anchor
 * first, then across a grid over the bbox; rank by distance to anchor, then by how
 * well the label aligns with the dominant axis, then smallest absolute angle.
 */
function findPlacement(
  pillW: number, pillH: number, fontSize: number,
  bbox: { minX: number; minY: number; maxX: number; maxY: number },
  triangles: [number, number][][],
): { cx: number; cy: number; rotation: number } {
  const centerX = (bbox.minX + bbox.maxX) / 2
  const centerY = (bbox.minY + bbox.maxY) / 2
  const loop = trianglesOutline(triangles)
  const preferred = dominantAngle(loop)
  let anchor: Vec2 | undefined
  if (loop.length >= 3) {
    const { anchor: [ax, ay], radius } = largestInscribedCircle(
      loop, Math.max(bbox.maxX - bbox.minX, .001), Math.max(bbox.maxY - bbox.minY, .001))
    if (Number.isFinite(ax) && Number.isFinite(ay) && radius > 0) anchor = [ax, ay]
  }
  const refX = anchor?.[0] ?? centerX, refY = anchor?.[1] ?? centerY

  const gridStep = Math.max(fontSize, 4)
  const fitStep = Math.max(fontSize / 3, 2)
  const rotations = Array.from(new Set([
    0, 90, 180, 270,
    normDeg(preferred), normDeg(preferred + 90), normDeg(preferred + 180), normDeg(preferred + 270),
  ]))
  let best: { cx: number; cy: number; rotation: number; d2: number; ang: number; abs: number } | undefined
  const consider = (cx: number, cy: number, rotation: number) => {
    if (!rectFullyInside(cx, cy, pillW, pillH, rotation, fitStep, triangles)) return
    const d2 = (cx - refX) ** 2 + (cy - refY) ** 2
    const lineDev = Math.min(Math.abs(normDeg(rotation - preferred)), Math.abs(normDeg(rotation - preferred - 180)))
    const ang = Math.min(lineDev, 180 - lineDev) / 90 // 0 = aligned with dominant axis, 1 = perpendicular
    const abs = Math.min(normDeg(rotation), 360 - normDeg(rotation)) / 180 // smaller = closer to 0° (readable)
    if (!best || d2 + 1e-6 < best.d2
      || (Math.abs(d2 - best.d2) <= 1e-6 && ang + 1e-9 < best.ang)
      || (Math.abs(d2 - best.d2) <= 1e-6 && Math.abs(ang - best.ang) <= 1e-9 && abs < best.abs)) {
      best = { cx, cy, rotation, d2, ang, abs }
    }
  }
  rotations.forEach((rotation) => {
    if (anchor) consider(anchor[0], anchor[1], rotation)
    consider(centerX, centerY, rotation)
  })
  if (!best) {
    rotations.forEach((rotation) => {
      for (let cx = bbox.minX + pillW / 2; cx <= bbox.maxX - pillW / 2 + 1e-9; cx += gridStep)
        for (let cy = bbox.minY + pillH / 2; cy <= bbox.maxY - pillH / 2 + 1e-9; cy += gridStep)
          consider(cx, cy, rotation)
    })
  }
  return best ? { cx: best.cx, cy: best.cy, rotation: best.rotation } : { cx: refX, cy: refY, rotation: preferred }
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
