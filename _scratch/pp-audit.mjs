// Audit the BLOCK that createPrePrintLayout handed sparrow, using the app's own mapping
// (fromSparrowSolution) and the lab's auditLayout. If placements overlap here, the mess is in the
// nester input or the mapping; if they don't, it's the page slicing.
import { readFileSync } from 'node:fs'
import ClipperLib from '../app/node_modules/clipper-lib/clipper.js'

const name = process.argv[2] ?? 'miltank'
const { input, solution, options } = JSON.parse(readFileSync(`_scratch/pp-${name}.io.json`, 'utf8'))
const instance = JSON.parse(input)
const pieces = instance.items.map((item, id) => ({
  key: String(id),
  // the instance swaps (x,y) → (y,x); un-swap to get sheet-frame points
  points: item.shape.data.map(([y, x]) => [x, y]),
}))

const PAGE = { paper: 'A4', usableWidth: 21 - 0.8 * 2 } // hard-coded to match pp-direct settings
const stripHeight = instance.strip_height
const blockColumns = Math.max(10, Math.ceil(stripHeight / PAGE.usableWidth))
const blockWidth = blockColumns * PAGE.usableWidth

const SCALE = 1e4
const area = (loop) => Math.abs(ClipperLib.Clipper.Area(loop)) / (SCALE * SCALE)
const pathOf = (pts) => pts.map(([x, y]) => ({ X: x * SCALE, Y: y * SCALE }))

// Reconstruct placements the way fromSparrowSolution does: rotation baked into points, x = across.
const placements = []
for (const item of solution.layout.placed_items) {
  const piece = pieces[item.item_id]
  if (!piece) continue
  const radians = (item.transformation.rotation * Math.PI) / 180
  const cos = Math.cos(radians), sin = Math.sin(radians)
  const [along, across] = item.transformation.translation
  const turned = piece.points.map(([x, y]) => [-y * sin + x * cos, y * cos + x * sin])
  placements.push({ key: piece.key, x: across, y: along, points: turned })
  console.log(`  item ${item.item_id}: rotation=${item.transformation.rotation} across=${across.toFixed(1)} along=${along.toFixed(1)} area=${area(pathOf(turned)).toFixed(0)}cm2`)
}

const stripW = solution.strip_width
console.log(`\nblock: ${placements.length}/${pieces.length} placed, strip ${stripHeight.toFixed(1)} wide × ${stripW.toFixed(1)} long`)

let overlapPairs = 0, outside = 0
const byKey = new Map(placements.map((p) => [p.key, p.points]))
for (let i = 0; i < placements.length; i++) for (let j = i + 1; j < placements.length; j++) {
  const a = byKey.get(placements[i].key), b = byKey.get(placements[j].key)
  const pa = pathOf(a.map(([x, y]) => [x + placements[i].x, y + placements[i].y]))
  const pb = pathOf(b.map(([x, y]) => [x + placements[j].x, y + placements[j].y]))
  const axs = a.map(([x]) => placements[i].x + x), ays = a.map(([, y]) => placements[i].y + y)
  const bxs = b.map(([x]) => placements[j].x + x), bys = b.map(([, y]) => placements[j].y + y)
  if (Math.min(...axs) < Math.max(...bxs) && Math.min(...bxs) < Math.max(...axs) && Math.min(...ays) < Math.max(...bys) && Math.min(...bys) < Math.max(...ays)) {
    const c = new ClipperLib.Clipper()
    c.AddPath(pa, ClipperLib.PolyType.ptSubject, true)
    c.AddPath(pb, ClipperLib.PolyType.ptClip, true)
    const out = new ClipperLib.Paths()
    c.Execute(ClipperLib.ClipType.ctIntersection, out)
    const shared = out.reduce((s, loop) => s + area(loop), 0)
    if (shared > 0.01) { overlapPairs++; if (overlapPairs <= 8) console.log(`  OVERLAP ${placements[i].key} & ${placements[j].key}: ${shared.toFixed(1)} cm2`) }
  }
  if (Math.max(...axs) > stripHeight + 1e-6) outside++
  if (Math.max(...ays) > stripW + 1e-6) outside++
}
console.log(`block-space overlap pairs: ${overlapPairs}; pieces exceeding strip bounds: ${outside}`)
console.log(`rotation histogram: ${JSON.stringify(placements.reduce((c, p) => ({ ...c, [p.rotation]: (c[p.rotation] ?? 0) + 1 }), {}))}`)
