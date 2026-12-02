/** SVG output: the two workspace previews, drawn from whichever arm produced the layout. */
import type { Piece2D, Placement } from './types'

const fill = (index: number): string => `hsl(${(index * 47) % 360} 62% 78%)`
/** Inline SVGs share one document id namespace, so every panel needs its own clip id. */
let clipId = 0

/**
 * Label size for one number. The base fits two digits; every extra digit costs 20%, so a 3-digit
 * page number is `0.8 ×` base and a 4-digit one `0.8² ×` base — long numbers stay inside a cell
 * without the single-digit ones shrinking with them.
 */
export function labelSize(base: number, value: number): number {
  return Number((base * 0.8 ** Math.max(0, String(value).length - 2)).toFixed(4))
}

function pathData(points: [number, number][], dx = 0, dy = 0): string {
  return `${points.map(([x, y], index) => `${index ? 'L' : 'M'}${(x + dx).toFixed(2)} ${(y + dy).toFixed(2)}`).join(' ')} Z`
}

/** One path for the whole piece: outer loop plus holes, `evenodd` so holes punch through. */
function piecePath(piece: { points: [number, number][]; loops?: [number, number][][] }, dx: number, dy: number): string {
  return (piece.loops ?? [piece.points]).map((loop) => pathData(loop, dx, dy)).join(' ')
}

/** Size workspace preview: bolt strip, yard lines every `yardCm`, pieces at their placements. */
export function boltSvg({ width, height, pieces, placements, yardCm, title, labels = true }: {
  width: number
  height: number
  pieces: Piece2D[]
  placements: Placement[]
  yardCm: number
  title: string
  /** Number each yard band. On by default; the caller's toggle turns it off. */
  labels?: boolean
}): string {
  const byKey = new Map(pieces.map((piece, index) => [piece.key, { piece, index }]))
  const yards = Math.ceil(height / yardCm)
  const lines = Array.from({ length: yards + 1 }, (_, index) => {
    const y = index * yardCm
    return `<line x1="0" y1="${y}" x2="${width}" y2="${y}" stroke="#94a3b8" stroke-width="${index ? 0.3 : 0.6}" stroke-dasharray="${index ? '2 1.4' : 'none'}"/>`
  }).join('')
  const shapes = placements.map((placement) => {
    const hit = byKey.get(placement.key)
    if (!hit) return ''
    return `<path d="${piecePath(hit.piece, placement.x, placement.y)}" fill="${fill(hit.index)}" fill-rule="evenodd" stroke="#334155" stroke-width="0.12"/>`
  }).join('')
  // One number per yard band, sized from the band's short side (80% of it), so it scales with the
  // sheet instead of being a fixed small label. Translucent: it sits over the pieces.
  const base = Math.min(width, yardCm) * 0.8
  const numbers = labels ? Array.from({ length: yards }, (_, index) =>
    `<text x="${width / 2}" y="${(index + 0.5) * yardCm}" font-size="${labelSize(base, index + 1)}" text-anchor="middle" dominant-baseline="middle" fill="#0f172a" fill-opacity="0.3">${index + 1}</text>`).join('') : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width * 4}" height="${height * 4}">
<title>${title}</title>
<rect width="${width}" height="${height}" fill="#f8fafc"/>
${lines}
${shapes}
${numbers}
</svg>`
}

export type Page = { width: number; height: number; placements: Placement[] }

/** Print workspace preview: one panel per paper page, pages laid out in a grid. */
export function pagesSvg({ pages, pieces, margin, title, gridColumns, labels = true }: {
  pages: Page[]
  pieces: Piece2D[]
  margin: number
  title: string
  /** Pages per row. Defaults to a square-ish preview; a block passes its own page width. */
  gridColumns?: number
  /** Number each page. On by default; the caller's toggle turns it off. */
  labels?: boolean
}): string {
  const byKey = new Map(pieces.map((piece, index) => [piece.key, { piece, index }]))
  const first = pages[0] ?? { width: 21, height: 29.7, placements: [] }
  const columns = Math.max(1, gridColumns ?? Math.min(5, Math.ceil(Math.sqrt(pages.length))))
  const rows = Math.max(1, Math.ceil(pages.length / columns))
  const gap = 1.5
  const width = columns * first.width + (columns + 1) * gap
  const height = rows * first.height + (rows + 1) * gap
  // A tiled page is one oversized piece parked at a negative offset, so a page is a *slice* of
  // it: PrintStudio clips cut lines to the safe area, and so must the preview.
  const clip = `page-safe-${clipId++}`
  // Same rule as the yard strip: 80% of the page's short *usable* side (A4 portrait → 0.8 × 19.4 = 15.52),
  // which is why it has to sit in the middle — it no longer fits in the margin strip.
  const base = (Math.min(first.width, first.height) - margin * 2) * 0.8
  const panels = pages.map((page, index) => {
    const column = index % columns, row = Math.floor(index / columns)
    const dx = gap + column * (first.width + gap), dy = gap + row * (first.height + gap)
    const shapes = page.placements.map((placement) => {
      const hit = byKey.get(placement.key)
      if (!hit) return ''
      return `<path d="${piecePath(hit.piece, placement.x, placement.y)}" fill="${fill(hit.index)}" fill-rule="evenodd" stroke="#334155" stroke-width="0.12"/>`
    }).join('')
    return `<g transform="translate(${dx} ${dy})">
<rect width="${page.width}" height="${page.height}" fill="#fff" stroke="#64748b" stroke-width="0.2"/>
<rect x="${margin}" y="${margin}" width="${page.width - margin * 2}" height="${page.height - margin * 2}" fill="none" stroke="#cbd5e1" stroke-width="0.1" stroke-dasharray="1 0.6"/>
<g clip-path="url(#${clip})">${shapes}</g>
${labels ? `<text x="${page.width / 2}" y="${page.height / 2}" font-size="${labelSize(base, index + 1)}" text-anchor="middle" dominant-baseline="middle" fill="#0f172a" fill-opacity="0.3">${index + 1}</text>` : ''}
</g>`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width * 6}" height="${height * 6}">
<title>${title}</title>
<defs><clipPath id="${clip}"><rect x="${margin}" y="${margin}" width="${first.width - margin * 2}" height="${first.height - margin * 2}"/></clipPath></defs>
<rect width="${width}" height="${height}" fill="#e2e8f0"/>
${panels}
</svg>`
}
