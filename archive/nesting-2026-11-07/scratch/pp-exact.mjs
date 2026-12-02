// Exact check: clip every placement's cut outline to the page rect and intersect pairwise.
// Distinguishes "a big piece is legitimately cut across a seam" from "two pieces print on top of
// each other", which is what a visual mess actually is.
import { readFileSync } from 'node:fs'
import ClipperLib from '../app/node_modules/clipper-lib/clipper.js'

const name = process.argv[2] ?? 'miltank'
const { layout, ms } = JSON.parse(readFileSync(`_scratch/pp-${name}.layout.json`, 'utf8'))
const pageW = 21, pageH = 29.7, margin = 0.8
const SCALE = 1e4

const toPath = (d) => [...d.matchAll(/[ML]\s*([-\d.]+)[ ,]+([-\d.]+)/g)].map((m) => ({ X: Number(m[1]) * SCALE, Y: Number(m[2]) * SCALE }))
const area = (loops) => loops.reduce((sum, loop) => sum + Math.abs(ClipperLib.Clipper.Area(loop)), 0) / (SCALE * SCALE)
const clipRect = [{ X: margin * SCALE, Y: margin * SCALE }, { X: (pageW - margin) * SCALE, Y: margin * SCALE },
  { X: (pageW - margin) * SCALE, Y: (pageH - margin) * SCALE }, { X: margin * SCALE, Y: (pageH - margin) * SCALE }]
const intersect = (a, b) => {
  const c = new ClipperLib.Clipper()
  c.AddPaths(a, ClipperLib.PolyType.ptSubject, true)
  c.AddPaths(b, ClipperLib.PolyType.ptClip, true)
  const out = new ClipperLib.Paths()
  c.Execute(ClipperLib.ClipType.ctIntersection, out, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero)
  return out
}
const clipToPage = (path) => intersect([path], [clipRect])

console.log(`${name}: ${layout.pieces.length} pieces, ${layout.pages.length} pages, ${(ms / 1000).toFixed(1)} s`)
let overlapping = 0, totalInk = 0, overlaps = []
for (const page of layout.pages) {
  const ink = page.placements.map(({ piece, x, y }) => ({
    id: piece.id, x, y,
    loops: piece.cutPaths.map((d) => clipToPage(toPath(d).map((p) => ({ X: p.X + x * SCALE, Y: p.Y + y * SCALE })))),
  }))
  for (const entry of ink) totalInk += entry.loops.reduce((s, l) => s + area(l), 0)
  for (let i = 0; i < ink.length; i++) for (let j = i + 1; j < ink.length; j++) {
    let shared = 0
    for (const a of ink[i].loops) for (const b of ink[j].loops) shared += area(intersect(a, b))
    if (shared > 0.01) { overlapping++; overlaps.push({ page: page.index, a: ink[i].id, b: ink[j].id, shared }) }
  }
}
const pageArea = (pageW - margin * 2) * (pageH - margin * 2)
overlaps.sort((l, r) => r.shared - l.shared)
console.log(`visible ink per page: ${(totalInk / layout.pages.length).toFixed(0)} cm2 of ${pageArea.toFixed(0)} printable (${((totalInk / layout.pages.length / pageArea) * 100).toFixed(0)}%)`)
console.log(`pages where two pieces print on top of each other: ${new Set(overlaps.map((o) => o.page)).size}/${layout.pages.length} (${overlapping} pairs)`)
console.log(`worst: ${overlaps.slice(0, 6).map((o) => `p${o.page} ${o.a}/${o.b} ${o.shared.toFixed(1)}cm2`).join(', ')}`)

// Is loops[0] the outer loop? The yard path sorts by area; this path does not.
let notOuter = 0
for (const piece of layout.pieces) {
  const areas = piece.cutPaths.map((d) => Math.abs(ClipperLib.Clipper.Area(toPath(d))))
  if (areas.length > 1 && areas[0] !== Math.max(...areas)) {
    notOuter++
    if (notOuter <= 5) console.log(`  piece ${piece.id} (${piece.displayId}): loops[0] is ${(areas[0] / (SCALE * SCALE)).toFixed(1)} cm2, largest is ${(Math.max(...areas) / (SCALE * SCALE)).toFixed(1)} cm2  <-- loops[0] IS A HOLE`)
  }
}
console.log(`pieces whose first loop is not the outer loop: ${notOuter}`)
