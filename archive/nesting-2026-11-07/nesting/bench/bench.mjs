// Nesting bench — reproduces the yard counts and page counts quoted in
// `app/docs/nesting-v3-plan.md`, and the §1 "why not NFP" pair costs.
// Run: node nesting/bench/bench.mjs
//
// Not production code. This is the prototype of `app/src/features/print/contourNest.ts`,
// kept because the §1 NFP measurements only exist here. It does NOT carry the shipped
// module's floor early-break or bbox-bound prune, so its wall times are pessimistic —
// for the shipped timings read the `console.log` in `contourNest.test.ts`.
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)
const ClipperLib = require(path.join(here, '../../app/node_modules/clipper-lib/clipper.js'))

// 1e4 units/cm = 1 µm. The app's offsetting path uses 1e6; nesting does not need it
// and pays 4-5x in wall time for the extra integer width (measured, see plan §2).
const S = Number(process.env.NEST_SCALE ?? 1e4)
const YARD = 91.44
// Fixtures live with the app so vitest can import them without crossing project roots.
const DIR = path.join(here, '../../app/src/features/print/__fixtures__/nest')

const toPath = (pts) => pts.map(([x, y]) => ({ X: Math.round(x * S), Y: Math.round(y * S) }))
const toPts = (p) => p.map(({ X, Y }) => [X / S, Y / S])
const bbox = (pts) => pts.reduce((b, [x, y]) => ({ minX: Math.min(b.minX, x), minY: Math.min(b.minY, y), maxX: Math.max(b.maxX, x), maxY: Math.max(b.maxY, y) }), { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity })
const area = (pts) => Math.abs(pts.reduce((s, [x, y], i) => { const [nx, ny] = pts[(i + 1) % pts.length]; return s + x * ny - nx * y }, 0) / 2)
const translate = (pts, dx, dy) => pts.map(([x, y]) => [x + dx, y + dy])
const parsePath = (d) => [...d.matchAll(/[ML]\s*(-?[\d.]+)[ ,]+(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])])

function inflate(pts, d) {
  const off = new ClipperLib.ClipperOffset(2, 0.25 * S)
  off.AddPath(toPath(pts), ClipperLib.JoinType.jtMiter, ClipperLib.EndType.etClosedPolygon)
  const out = []
  off.Execute(out, d * S)
  if (!out.length) return pts
  return toPts(out.reduce((b, c) => (Math.abs(ClipperLib.Clipper.Area(c)) > Math.abs(ClipperLib.Clipper.Area(b)) ? c : b)))
}

// Intersection of `a` vs `b`. Any positive area is a collision — threshold only
// discards integer-rounding dust. Returns the overlap's top edge so the caller can
// drop the piece straight above it.
function overlap(a, b) {
  const c = new ClipperLib.Clipper()
  c.AddPaths([toPath(a)], ClipperLib.PolyType.ptSubject, true)
  c.AddPaths([toPath(b)], ClipperLib.PolyType.ptClip, true)
  const out = new ClipperLib.Paths()
  if (!c.Execute(ClipperLib.ClipType.ctIntersection, out, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero)) return null
  let total = 0, maxY = -Infinity
  for (const p of out) { total += Math.abs(ClipperLib.Clipper.Area(p)); for (const { Y } of p) maxY = Math.max(maxY, Y / S) }
  return total > 1e-5 * S * S ? { maxY } : null
}

// Clipper offsets outward only for counter-clockwise input. Mirrored pieces carry the
// reversed winding of their source, so a plain positive delta shrinks them.
const signedArea = (pts) => pts.reduce((s, [x, y], i) => { const [nx, ny] = pts[(i + 1) % pts.length]; return s + x * ny - nx * y }, 0) / 2
const ccw = (pts) => (signedArea(pts) < 0 ? [...pts].reverse() : pts)

// Bottom-left drop: for each candidate x, fall to the lowest y that clashes with
// nothing, then keep the global minimum y (then minimum x). The piece is inflated
// by gap/2 up front, so "no clash" *is* "the real gap is >= gap".
function drop(placed, local, lb, binW, binH, margin) {
  const w = lb.maxX - lb.minX, h = lb.maxY - lb.minY
  if (w > binW || h > binH) return null
  const overlapTop = (dx, y) => {
    const moved = translate(local, dx, y)
    let top = null
    for (const p of placed) {
      if (p.box.maxX <= lb.minX + dx || p.box.minX >= lb.minX + dx + w) continue
      const hit = overlap(moved, p.pts)
      if (hit && (top === null || hit.maxY > top)) top = hit.maxY
    }
    return top
  }
  const xs = new Set([margin])
  for (const p of placed) xs.add(Math.round(p.box.maxX * 50) / 50)
  let best = null
  for (const x of [...xs].sort((a, b) => a - b)) {
    if (x + w > margin + binW) continue
    const dx = x - lb.minX
    let y = margin - lb.minY
    let settled = false
    for (let iter = 0; iter < 80; iter++) {
      const top = overlapTop(dx, y)
      if (top === null) { settled = true; break }
      y = top - lb.minY + 0.01
    }
    if (!settled) continue
    if (lb.minY + y + h > margin + binH) continue
    if (!best || y < best.y - 1e-9 || (Math.abs(y - best.y) <= 1e-9 && x < best.x)) best = { x, y, dx }
  }
  return best
}

/** Size path: one tall bin, height is the objective. Returns the yards a bolt would need. */
function nestYards(contours, bolt, gap, margin) {
  const padded = contours.map((c) => inflate(ccw(c), gap / 2))
  const boxes = padded.map(bbox)
  const binW = bolt - margin * 2, binH = 60 * YARD
  const order = padded.map((_, i) => i).sort((a, b) => (boxes[b].maxY - boxes[b].minY) - (boxes[a].maxY - boxes[a].minY))
  const placed = [], failed = []
  for (const i of order) {
    const at = drop(placed, padded[i], boxes[i], binW, binH, margin)
    if (!at) { failed.push(i); continue }
    const pts = translate(padded[i], at.dx, at.y)
    placed.push({ i, pts, box: bbox(pts), dx: at.dx, dy: at.y })
  }
  const used = placed.reduce((m, p) => Math.max(m, p.box.maxY), 0) + margin
  const yards = Math.max(1, Math.ceil(used / YARD))
  const util = placed.reduce((s, p) => s + area(contours[p.i]), 0) / (bolt * yards * YARD)
  return { placed, failed, used, yards, util }
}

/** Print path: fixed page bin, a new bin opens when a piece fits nowhere = next page. */
function nestPages(contours, W, H, gap, margin) {
  const padded = contours.map((c) => inflate(ccw(c), gap / 2))
  const boxes = padded.map(bbox)
  const binW = W - margin * 2, binH = H - margin * 2
  const order = padded.map((_, i) => i).sort((a, b) => (boxes[b].maxY - boxes[b].minY) - (boxes[a].maxY - boxes[a].minY))
  const bins = [], failed = []
  for (const i of order) {
    let bin = bins.at(-1), at = bin ? drop(bin.placed, padded[i], boxes[i], binW, binH, margin) : null
    if (!at) { bin = { placed: [] }; bins.push(bin); at = drop(bin.placed, padded[i], boxes[i], binW, binH, margin) }
    if (!at) { failed.push(i); bins.pop(); continue }
    const pts = translate(padded[i], at.dx, at.y)
    bin.placed.push({ i, pts, box: bbox(pts) })
  }
  return { pages: bins.length, bins, failed }
}

/** Today's shipped behaviour, for the comparison column. */
function shelfPages(contours, W, H, gap, margin) {
  const boxes = contours.map(bbox)
  const order = boxes.map((_, k) => k).sort((a, b) => Math.max(boxes[b].maxX - boxes[b].minX, boxes[b].maxY - boxes[b].minY) - Math.max(boxes[a].maxX - boxes[a].minX, boxes[a].maxY - boxes[a].minY))
  if (!order.length) return 0
  let pages = 1, x = margin, y = margin, rowH = 0
  for (const k of order) {
    const b = boxes[k], w = b.maxX - b.minX, h = b.maxY - b.minY
    if (x + w > W - margin) { x = margin; y += rowH + gap; rowH = 0 }
    if (y + h > H - margin) { pages++; x = margin; y = margin; rowH = 0 }
    x += w + gap; rowH = Math.max(rowH, h)
  }
  return pages
}

// audit: padded contours must be mutually disjoint and inside the sheet, AND the raw
// cut contours must not cross each other — the padded test alone is vacuous if an
// inflation ever goes inward (that is exactly the bug mirrored pieces caused).
function audit(placed, contours, binW, binH) {
  let clashes = 0, outside = 0, cutOverlaps = 0
  const raw = placed.map((p) => translate(contours[p.i], p.dx, p.dy))
  for (let i = 0; i < placed.length; i++) {
    const b = placed[i].box
    if (b.minX < -0.01 || b.maxX > binW + 0.01 || b.minY < -0.01 || b.maxY > binH + 0.01) outside++
    for (let k = i + 1; k < placed.length; k++) {
      if (overlap(placed[i].pts, placed[k].pts)) clashes++
      if (overlap(raw[i], raw[k])) cutOverlaps++
    }
  }
  return { clashes, outside, cutOverlaps }
}

// ---------------------------------------------------------------- yard bench
const PAPERS = { A4: [21, 29.7], A3: [29.7, 42], Letter: [21.59, 27.94] }
const YARD_GAP = 0.5, YARD_MARGIN = 1
const PRINT_GAP = 0.35, PRINT_MARGIN = 0.8

const fixtures = fs.readdirSync(DIR).filter((f) => f.endsWith('.json') && f !== 'index.json').sort()
console.log(`\nNEST_SCALE=${S}\n`)
console.log('fabric forecast / cutting (Size path) — bolt 150 cm, gap 0.5, margin 1')
console.log('fixture   pcs  baseline  BL   area-floor  util   ms   gap-clash  cut-cross  outside  unplaced')
let worstMs = 0
for (const file of fixtures) {
  const j = JSON.parse(fs.readFileSync(path.join(DIR, file), 'utf8'))
  const contours = j.pieces.map((p) => parsePath(p.outer))
  const t0 = performance.now()
  const r = nestYards(contours, j.boltWidthCm, YARD_GAP, YARD_MARGIN)
  const ms = performance.now() - t0
  worstMs = Math.max(worstMs, ms)
  const a = audit(r.placed, contours, j.boltWidthCm, r.yards * YARD)
  const cut = contours.reduce((s, c) => s + area(c), 0)
  console.log(`${file.replace('.json', '').padEnd(9)} ${String(contours.length).padStart(2)}   ${String(j.baseline.yards).padStart(2)} yd     ${String(r.yards).padStart(2)} yd  ${(cut / j.boltWidthCm / YARD).toFixed(2).padStart(9)} yd  ${(r.util * 100).toFixed(1).padStart(4)}%  ${ms.toFixed(0).padStart(4)}  ${String(a.clashes).padStart(9)}  ${String(a.cutOverlaps).padStart(9)}  ${String(a.outside).padStart(7)}  ${String(r.failed.length).padStart(8)}`)
}

// --------------------------------------------------------------- page bench
console.log('\npaper print (Print path) — one footprint per template, gap 0.35, margin 0.8')
console.log('fixture   paper   fit/total  shelf  BL   ms')
for (const file of fixtures) {
  const j = JSON.parse(fs.readFileSync(path.join(DIR, file), 'utf8'))
  const seen = new Set()
  const templates = j.pieces.filter((p) => { const k = `${p.displayId}`; if (seen.has(k)) return false; seen.add(k); return true }).map((p) => parsePath(p.outer))
  for (const [paper, [a, b]] of Object.entries(PAPERS)) {
    const [W, H] = [b, a] // landscape, matching the app's paperDimensions
    const usableW = W - PRINT_MARGIN * 2, usableH = H - PRINT_MARGIN * 2
    const fitting = templates.filter((c) => { const bb = bbox(c); return bb.maxX - bb.minX <= usableW && bb.maxY - bb.minY <= usableH })
    if (!fitting.length) { console.log(`${file.replace('.json', '').padEnd(9)} ${paper.padEnd(7)} 0/${templates.length} fit the page — all tiled`); continue }
    const t0 = performance.now()
    const r = nestPages(fitting, W, H, PRINT_GAP, PRINT_MARGIN)
    const ms = performance.now() - t0
    console.log(`${file.replace('.json', '').padEnd(9)} ${paper.padEnd(7)} ${String(fitting.length).padStart(2)}/${String(templates.length).padStart(2)}     ${String(shelfPages(fitting, W, H, PRINT_GAP, PRINT_MARGIN)).padStart(3)}   ${String(r.pages).padStart(2)}  ${ms.toFixed(0).padStart(4)}`)
  }
}
console.log(`\nworst Size-path time: ${worstMs.toFixed(0)} ms`)

