// One-shot verdict across every fixture: block-level (pp-compare) + page-level (auditLayout) checks.
// Exits non-zero if any fixture shows an overlap, a gap violation, a placement outside the block,
// a missing piece, or a page with overlap.
import { readFileSync } from 'node:fs'
import { fromSparrowSolution } from '../app/src/features/print/sparrow/instance'
import { auditLayout } from '../app/src/features/lab/audit'

const NAMES = ['agumon', 'dragonite', 'grovyle', 'latias', 'miltank', 'primarina', 'umbreon']
const GAP = 0.35
const PAGE = { w: 21, h: 29.7, margin: 0.8 } // A4 + the default 8 mm margin
const printableW = PAGE.w - PAGE.margin * 2, printableH = PAGE.h - PAGE.margin * 2

const pathOf = (d: string) => [...d.matchAll(/[ML]\s*([-\d.]+)[ ,]+([-\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as [number, number])

let failures = 0
const rows: string[][] = []
for (const name of NAMES) {
  const io = JSON.parse(readFileSync(`_scratch/pp-${name}.io.json`, 'utf8'))
  const { layout } = JSON.parse(readFileSync(`_scratch/pp-${name}.layout.json`, 'utf8'))
  const instance = JSON.parse(io.input)
  const stripHeight: number = instance.strip_height
  const stripWidth: number = io.solution.strip_width
  const pieces = instance.items.map((item: { shape: { data: [number, number][] } }, id: number) => ({
    key: String(id),
    points: item.shape.data.map(([y, x]: [number, number]) => [x, y] as [number, number]),
  }))
  const app = fromSparrowSolution(io.solution, pieces)
  const block = auditLayout({ pieces: app.pieces, placements: app.placements, gap: GAP, width: stripHeight, height: stripWidth })

  let pageOverlaps = 0, pageOutside = 0, pageMissing = 0
  for (const page of layout.pages) {
    const pagePieces = page.placements.map((pl: { piece: { id: number; cutPaths: string[] } }) => {
      const outer = pathOf(pl.piece.cutPaths[0])
      const holes = pl.piece.cutPaths.slice(1).flatMap((d: string) => { const h = pathOf(d); h.reverse(); return h })
      return { key: String(pl.piece.id), points: outer, loops: holes }
    })
    const placements = page.placements.map((pl: { piece: { id: number }; x: number; y: number }) => ({ key: String(pl.piece.id), x: pl.x, y: pl.y, bin: page.index }))
    const pageAudit = auditLayout({ pieces: pagePieces, placements, gap: 0, width: printableW, height: printableH })
    if (pageAudit.overlaps) pageOverlaps++
    pageOutside += pageAudit.outside.length
    pageMissing += pageAudit.missing.length
  }

  const bad = block.overlaps > 0 || block.gapViolations > 0 || block.outside.length > 0 || block.missing.length > 0 || pageOverlaps > 0 || pageMissing > 0
  if (bad) failures++
  rows.push([
    name,
    `${app.placements.length}`,
    `${layout.pages.length}`,
    `${block.overlaps}/${block.gapViolations}/${block.outside.length}/${block.missing.length}`,
    `${pageOverlaps}/${pageMissing}`,
    bad ? 'FAIL' : 'ok',
  ])
}

const header = ['fixture', 'pieces', 'pages', 'block ov/gap/out/miss', 'page ov/miss', 'verdict']
const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)))
const line = (cells: string[]) => cells.map((c, i) => c.padEnd(widths[i])).join('  ')
console.log(line(header))
console.log(widths.map((w) => '-'.repeat(w)).join('  '))
for (const row of rows) console.log(line(row))
console.log(failures === 0 ? '\nALL 7 FIXTURES CLEAN' : `\n${failures} FIXTURE(S) WITH DEFECTS`)
if (failures) process.exitCode = 1
