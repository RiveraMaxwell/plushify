// Audit each page of the cached layout with the lab's auditLayout (correct hole handling, the ground truth).
// Uses the REAL page-local coordinates (p.x, p.y) and pieces' cutPaths at the piece-local origin,
// so auditLayout places each piece where it actually is on the page.
import { readFileSync } from 'node:fs'
import { auditLayout } from '../app/src/features/lab/audit'
import ClipperLib from '../app/node_modules/clipper-lib/clipper.js'

const name = process.argv[2] ?? 'miltank'
const { layout } = JSON.parse(readFileSync(`_scratch/pp-${name}.layout.json`, 'utf8'))
const PAGE = { w: 21, h: 29.7, margin: 0.8 }
const printable = PAGE.w - PAGE.margin * 2
const printableH = PAGE.h - PAGE.margin * 2

function pathOf(d: string) {
  return [...d.matchAll(/[ML]\s*([-\d.]+)[ ,]+([-\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])])
}
function pieceOf(pl) {
  const outer = pathOf(pl.piece.cutPaths[0])
  const holes = pl.piece.cutPaths.slice(1).flatMap((d) => {
    const h = pathOf(d); h.reverse(); return h
  })
  return { key: String(pl.piece.id), points: outer, loops: holes }
}

let pageOverlaps = 0, pageGap = 0, pageOutside = 0, pageMissing = 0, worst = null
for (const page of layout.pages) {
  const pieces = page.placements.map(pieceOf)
  const placements = page.placements.map((p) => ({
    key: String(p.piece.id), x: p.x, y: p.y, bin: page.index,
  }))
  const audit = auditLayout({ pieces, placements, gap: 0, width: printable, height: printableH })
  if (audit.overlaps) {
    pageOverlaps++
    if (!worst || audit.samples[0].area > worst.area) {
      worst = { page: page.index, a: audit.samples[0].a, b: audit.samples[0].b, area: audit.samples[0].area, kind: audit.samples[0].kind }
    }
  }
  if (audit.gapViolations) pageGap++
  pageOutside += audit.outside.length
  pageMissing += audit.missing.length
}
console.log(`${name}: ${layout.pages.length} pages audited with auditLayout (gap=0, correct coords, holes handled)`)
console.log(`pages with any overlap:      ${pageOverlaps}/${layout.pages.length}`)
console.log(`pages with gap violation:     ${pageGap}/${layout.pages.length}`)
console.log(`placements outside the page:  ${pageOutside}`)
console.log(`missing pieces across pages:  ${pageMissing}`)
if (worst) console.log(`worst per-page overlap: page ${worst.page} ${worst.a}/${worst.b} ${worst.area.toFixed(1)}cm2 ${worst.kind}`)
