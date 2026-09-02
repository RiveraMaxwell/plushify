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
  seamPathFwd: string
  seamPathBwd: string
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
        const px = offsetX + a + d[0], py = offsetY + a + d[1]
        let tickX1 = px, tickY1 = py, tickX2 = px, tickY2 = py
        if (a) {
          const j = loop[(h - 1 + len) % len].point, m = loop[(h + 1) % len].point
          const b: Vec2 = [m[0] - d[0], m[1] - d[1]], v: Vec2 = [j[0] - d[0], j[1] - d[1]]
          const g = -(Math.atan2(b[1], b[0]) - Math.atan2(v[1], v[0]))
          const x = -(Math.atan2(v[1], v[0]) - Math.PI / 2) + g / 2
          tickX1 = px + a * Math.sin(x); tickY1 = py + a * Math.cos(x)
          tickX2 = px - a * Math.sin(x); tickY2 = py - a * Math.cos(x)
        }
        const k = prv
          .filter((p) => cur.includes(p))
          .map((p) => pieceNames[p])
          .filter((name): name is string => Boolean(name))
        let seamPathFwd = '', seamPathBwd = ''
        if (k.length && pending.length) {
          seamPathFwd = `M ${px} ${py}`
          for (let s = 1; s <= pending.length; s++) {
            const p = loop[(h - s + len) % len].point
            seamPathFwd += ` L ${p[0] + a + offsetX} ${p[1] + a + offsetY}`
          }
          seamPathBwd = `M ${pending[0].point[0] + a + offsetX} ${pending[0].point[1] + a + offsetY}`
          for (let s = pending.length - 1; s >= 0; s--) {
            const p = pending[s].point
            seamPathBwd += ` L ${p[0] + a + offsetX} ${p[1] + a + offsetY}`
          }
        }
        marks.push({ x: px, y: py, tickX1, tickY1, tickX2, tickY2, label: k.join(', '), seamPathFwd, seamPathBwd })
        pending = []
      } else pending.push(loop[h % len])
    }
  })
  return marks
}

/** Converts marks to SVG DOM elements (dot, tick, and textPath labels). */
export function seamMarkSvg(marks: SeamMark[], ns: string): SVGElement[] {
  const elements: SVGElement[] = []
  marks.forEach((mark, idx) => {
    const dot = document.createElementNS(ns, 'circle')
    dot.setAttribute('cx', String(mark.x)); dot.setAttribute('cy', String(mark.y))
    dot.setAttribute('r', '0.1'); dot.setAttribute('fill', 'black')
    dot.setAttribute('class', 'print-cut-dot')
    elements.push(dot)

    if (mark.tickX1 !== mark.x || mark.tickY1 !== mark.y) {
      const tick = document.createElementNS(ns, 'line')
      tick.setAttribute('x1', String(mark.tickX1)); tick.setAttribute('y1', String(mark.tickY1))
      tick.setAttribute('x2', String(mark.tickX2)); tick.setAttribute('y2', String(mark.tickY2))
      tick.setAttribute('stroke', '#666'); tick.setAttribute('stroke-width', '0.04')
      tick.setAttribute('class', 'print-cut-tick')
      elements.push(tick)
    }

    if (mark.label && mark.seamPathFwd) {
      const idF = `spf-${idx}`, idB = `spb-${idx}`
      for (const [id, d] of [[idF, mark.seamPathFwd], [idB, mark.seamPathBwd]] as const) {
        const path = document.createElementNS(ns, 'path')
        path.setAttribute('d', d); path.setAttribute('id', id)
        path.setAttribute('fill', 'none'); path.setAttribute('stroke', 'none')
        path.setAttribute('class', 'print-seam-label-path')
        elements.push(path)
      }
      for (const id of [idF, idB]) {
        const text = document.createElementNS(ns, 'text')
        text.setAttribute('font-size', '0.35'); text.setAttribute('text-anchor', 'middle')
        text.setAttribute('dominant-baseline', 'hanging'); text.setAttribute('dy', '0.1')
        text.setAttribute('fill', '#171917'); text.setAttribute('class', 'print-seam-label')
        const tp = document.createElementNS(ns, 'textPath')
        tp.setAttribute('href', `#${id}`); tp.setAttribute('startOffset', '50%')
        tp.textContent = mark.label
        text.append(tp)
        elements.push(text)
      }
    }
  })
  return elements
}