// Sanity-check the page placements: where does each piece's min corner land, and how much of the
// piece actually falls inside its page (the rest is the neighbouring pages' slices).
import { readFileSync } from 'node:fs'
const name = process.argv[2] ?? 'miltank'
const { layout } = JSON.parse(readFileSync(`_scratch/pp-${name}.layout.json`, 'utf8'))
const [{ width: PW, height: PH }] = [layout.paper]
const M = 0.8
let negX = 0, negY = 0, posMinX = 0, posMinY = 0, total = 0
const boxes = []
for (const page of layout.pages) {
  for (const pl of page.placements) {
    const nums = pl.piece.cutPaths.join(' ').match(/-?\d+\.?\d*/g)?.map(Number) ?? []
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (let i = 0; i < nums.length; i += 2) {
      const x = pl.x + nums[i], y = pl.y + nums[i + 1]
      minX = Math.min(minX, x); maxX = Math.max(maxX, x)
      minY = Math.min(minY, y); maxY = Math.max(maxY, y)
    }
    total++
    if (pl.x < 0) negX++
    if (pl.y < 0) negY++
    // The piece's own local min corner is 0,0 (paths are shifted), so pl.x/pl.y IS the min corner.
    if (pl.x >= M - 1e-6) posMinX++
    if (pl.y >= M - 1e-6) posMinY++
    if (page.index <= 2) boxes.push({ page: page.index, id: pl.piece.displayId, x: +pl.x.toFixed(2), y: +pl.y.toFixed(2), w: +(maxX - minX).toFixed(1), h: +(maxY - minY).toFixed(1), inPageX: +(Math.min(maxX, PW - M) - Math.max(minX, M)).toFixed(1), inPageY: +(Math.min(maxY, PH - M) - Math.max(minY, M)).toFixed(1) })
  }
}
console.log(`${name}: ${total} placements across ${layout.pages.length} pages, paper ${PW}x${PH}, margin ${M}`)
console.log(`placements whose x < 0: ${negX}   y < 0: ${negY}`)
console.log(`placements whose min corner sits at/after the margin: x ${posMinX}/${total}  y ${posMinY}/${total}`)
console.table(boxes.slice(0, 8))
const outsideAll = layout.pages.flatMap((p) => p.placements)
const bad = outsideAll.filter((pl) => pl.x < M - 1e-6 || pl.y < M - 1e-6)
console.log(`placements with min corner before the margin: ${bad.length}`)
if (bad.length) console.log(bad.slice(0, 5).map((pl) => `${pl.piece.displayId}@(${pl.x.toFixed(2)},${pl.y.toFixed(2)})`).join('  '))
