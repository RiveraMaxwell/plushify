// app/src/features/print/seamMarks.ts — first function
import type { MeshFace, PatternPiece, Vec2 } from '../../types/project'

export function getConnectedPatterns(
  faces: MeshFace[],
  pieces: PatternPiece[],
): (uvIdx: number) => number[] {
  const uvToFace: number[] = []
  faces.forEach((face, fi) => {
    face.uvs.forEach((uv) => { uvToFace[uv] = fi })
  })
  const nodeToFaces: number[][] = []
  faces.forEach((face, fi) => {
    face.vertices.forEach((v) => {
      (nodeToFaces[v] ??= []).push(fi)
    })
  })
  const faceToPiece: number[] = []
  const canonId = new Map(pieces.map((p, i) => [p.id, i]))
  pieces.forEach((piece, pi) => {
    const canon = piece.templateId !== undefined ? canonId.get(piece.templateId) ?? pi : pi
    piece.faceIds.forEach((fi) => { faceToPiece[fi] = canon })
  })
  return (uvIdx: number): number[] => {
    const fi = uvToFace[uvIdx]
    if (fi === undefined) return []
    const face = faces[fi]
    const corner = face.uvs.indexOf(uvIdx)
    if (corner < 0) return []
    const node = face.vertices[corner]
    const pieces = nodeToFaces[node]?.map((fi) => faceToPiece[fi]) ?? []
    return [...new Set(pieces)].sort((a, b) => a - b)
  }
}

export interface SeamMark {
  x: number; y: number
  tickX1: number; tickY1: number; tickX2: number; tickY2: number
  label: string
}

/**
 * Walks each seam loop, finds junction vertices (where the connected-piece set
 * changes), and emits marks. Port of the old bundle's `Mt` (4328-4433).
 */
export function computeSeamMarks(
  loops: { idx: number; point: Vec2 }[][],
  getConnected: (uvIdx: number) => number[],
  allowanceCm: number,
  offsetX: number, offsetY: number,
  pieceName: string,
  pieceNames: string[],
): SeamMark[] {
  const marks: SeamMark[] = []
  const a = allowanceCm

  loops.forEach((loop) => {
    const o = loop.map((v) => getConnected(v.idx))
    let c = loop.findIndex((_, i) => {
      const cur = o[i], nxt = o[(i + 1) % loop.length], prv = o[(i - 1 + loop.length) % loop.length]
      return cur.some((p) => !nxt.includes(p) || !prv.includes(p))
    })
    if (c === -1) c = 0
    const len = loop.length
    let pending: { idx: number; point: Vec2 }[] = []

    for (let h = c; h <= len + c; h++) {
      const cur = o[h % len], nxt = o[(h + 1) % len], prv = o[(h - 1 + len) % len]
      const isJunction = cur.some((p) => !nxt.includes(p) || !prv.includes(p))

      if (isJunction) {
        const d = loop[h % len].point
        const px = offsetX + d[0], py = offsetY + d[1]
        let tickX1 = px, tickY1 = py, tickX2 = px, tickY2 = py
        if (a) {
          const j = loop[(h - 1 + len) % len].point, m = loop[(h + 1) % len].point
          const b: Vec2 = [m[0] - d[0], m[1] - d[1]], v: Vec2 = [j[0] - d[0], j[1] - d[1]]
          const g = -(Math.atan2(b[1], b[0]) - Math.atan2(v[1], v[0]))
          const x = -(Math.atan2(v[1], v[0]) - Math.PI / 2) + g / 2
          const tickLen = a
          tickX1 = px + tickLen * Math.sin(x); tickY1 = py + tickLen * Math.cos(x)
          tickX2 = px - tickLen * Math.sin(x); tickY2 = py - tickLen * Math.cos(x)
        }
        const k = prv
          .filter((p) => cur.includes(p))
          .map((p) => pieceNames[p])
          .filter((name): name is string => Boolean(name))
        marks.push({ x: px, y: py, tickX1, tickY1, tickX2, tickY2, label: k.join(', ') })
        pending = []
      } else pending.push(loop[h % len])
    }
  })
  return marks
}

/** Converts marks to SVG DOM elements (dot, tick, and label), each wrapped in a <g>. */
export function seamMarkSvg(marks: SeamMark[], ns: string): SVGElement[] {
  const elements: SVGElement[] = []
  marks.forEach((mark, idx) => {
    const g = document.createElementNS(ns, 'g')

    const dot = document.createElementNS(ns, 'circle')
    dot.setAttribute('cx', String(mark.x)); dot.setAttribute('cy', String(mark.y))
    dot.setAttribute('r', '0.1'); dot.setAttribute('fill', 'black')
    dot.setAttribute('class', 'print-cut-dot')
    g.append(dot)

    if (mark.tickX1 !== mark.x || mark.tickY1 !== mark.y) {
      const tick = document.createElementNS(ns, 'line')
      tick.setAttribute('x1', String(mark.tickX1)); tick.setAttribute('y1', String(mark.tickY1))
      tick.setAttribute('x2', String(mark.tickX2)); tick.setAttribute('y2', String(mark.tickY2))
      tick.setAttribute('stroke', '#666'); tick.setAttribute('stroke-width', '0.04')
      tick.setAttribute('class', 'print-cut-tick')
      g.append(tick)
    }

    if (mark.label) {
      const angle = Math.atan2(mark.tickY2 - mark.y, mark.tickX2 - mark.x) * 180 / Math.PI
      const text = document.createElementNS(ns, 'text')
      text.setAttribute('x', String(mark.x)); text.setAttribute('y', String(mark.y))
      text.setAttribute('transform', `rotate(${angle} ${mark.x} ${mark.y})`)
      text.setAttribute('font-size', '0.35'); text.setAttribute('text-anchor', 'middle')
      text.setAttribute('dominant-baseline', 'hanging'); text.setAttribute('dy', '0.1')
      text.setAttribute('fill', '#171917'); text.setAttribute('class', 'print-seam-label')
      text.textContent = mark.label
      g.append(text)
    }

    elements.push(g)
  })
  return elements
}