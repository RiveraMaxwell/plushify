// Reads _scratch/pp-<name>.layout.json (written by pp-direct.mts) and checks invariants.
import { readFileSync } from 'node:fs'

const name = process.argv[2] ?? 'miltank'
const { layout, ms } = JSON.parse(readFileSync(`_scratch/pp-${name}.layout.json`, 'utf8'))

const pageW = 21, pageH = 29.7, margin = 0.8, overlap = 0.6
const usableW = pageW - margin * 2, usableH = pageH - margin * 2
console.log(`${name}: ${layout.pieces.length} pieces, ${layout.pages.length} pages, ${(ms / 1000).toFixed(1)} s`)

// 1) duplicate ids?
const ids = layout.pages.flatMap((p) => p.placements.map((pl) => pl.piece.id))
const dupes = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))]
console.log(`duplicated piece.id across placements: ${dupes.length ? dupes.join(',') : 'none'}`)

// 2) per piece, the set of (page-local) positions it is drawn at must tile its bbox without
//    overlapping copies landing on the same page.
// 3) each piece's cut outline: parse svg, translate by (x,y), compute bbox overlap between
//    any two placements on the same page.
function pts(d) {
  return [...d.matchAll(/[ML]\s*([-\d.]+)[ ,]+([-\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])])
}
function loopArea(d) {
  const p = pts(d)
  return p.reduce((s, [x, y], i) => { const [nx, ny] = p[(i + 1) % p.length]; return s + x * ny - nx * y }, 0) / 2
}

let overlapPairs = 0
const pageAreas = []
for (const page of layout.pages) {
  const entries = page.placements.map(({ piece, x, y }) => {
    const polys = piece.cutPaths.map(pts)
    return { id: piece.id, x, y, polys, area: piece.cutPaths.reduce((s, d) => s + Math.abs(loopArea(d)), 0) }
  })
  pageAreas.push(entries.reduce((s, e) => s + e.area, 0))
  for (let i = 0; i < entries.length; i++) for (let j = i + 1; j < entries.length; j++) {
    // crude AABB overlap of the two placements' cut outlines
    const a = entries[i], b = entries[j]
    const axs = a.polys.flat().map((p) => a.x + p[0]), bxs = b.polys.flat().map((p) => b.x + p[0])
    const ays = a.polys.flat().map((p) => a.y + p[1]), bys = b.polys.flat().map((p) => b.y + p[1])
    const aminX = Math.min(...axs), amaxX = Math.max(...axs), bminX = Math.min(...bxs), bmaxX = Math.max(...bxs)
    const aminY = Math.min(...ays), amaxY = Math.max(...ays), bminY = Math.min(...bys), bmaxY = Math.max(...bys)
    if (aminX < bmaxX && bminX < amaxX && aminY < bmaxY && bminY < amaxY) {
      overlapPairs++
      if (overlapPairs <= 10) console.log(`  OVERLAP page ${page.index}: ${a.id}@(${a.x.toFixed(1)},${a.y.toFixed(1)}) vs ${b.id}@(${b.x.toFixed(1)},${b.y.toFixed(1)})`)
    }
  }
}

// 4) page coverage sanity: A4 printable area = 19.4 x 28.1 = 545 cm2; report filled fraction.
const maxArea = usableW * usableH
const avg = pageAreas.reduce((s, a) => s + a, 0) / pageAreas.length
console.log(`page placements that overlap (AABB): ${overlapPairs}`)
console.log(`avg cut-outline area per page: ${avg.toFixed(0)} cm2 of ${maxArea.toFixed(0)}`)
console.log(`max cut-outline area per page: ${Math.max(...pageAreas).toFixed(0)}`)

// 5) how many distict pieces get placed at all vs only as empty pages
const placed = new Set(layout.pages.flatMap((p) => p.placements.map((pl) => pl.piece.id)))
console.log(`distinct ids placed: ${placed.size}/${layout.pieces.length}`)
