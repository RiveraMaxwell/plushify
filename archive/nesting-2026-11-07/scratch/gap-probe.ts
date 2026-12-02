/**
 * Per-page fill for every print arm: how much of each page the pieces really cover, the largest
 * empty rectangle left in it, and which whole pieces would fit in that hole.
 *
 * Every arm hands back page-local placements, so one measurement serves all of them.
 */
import { readFileSync } from 'fs'

delete (globalThis as { Worker?: unknown }).Worker
;(globalThis as { self?: unknown }).self = globalThis

const { parseProjectData } = await import('../app/src/persistence/riverifyArchive')
const { templatePieces, toPiece2D, pieceKey } = await import('../app/src/features/lab/pieces')
const { printContext } = await import('../app/src/features/lab/arms')
const { runLab } = await import('../app/src/features/lab/runLab')
const { clearNfpCaches } = await import('../app/src/features/lab/svgnest/engine')

const names = process.argv[2] ? process.argv[2].split(',') : ['agumon']
const inside = (x: number, y: number, points: [number, number][]) => { let hit = false; for (let i = 0, j = points.length - 1; i < points.length; j = i++) { const [xi, yi] = points[i], [xj, yj] = points[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit } return hit }

/** Largest all-free axis-aligned rectangle on a `cols × rows` boolean grid (histogram sweep). */
function biggestFree(occupied: boolean[][], cols: number, rows: number): { w: number; h: number } {
  const height = new Array(cols).fill(0)
  let best = { w: 0, h: 0 }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) height[c] = occupied[r][c] ? 0 : height[c] + 1
    const stack: number[] = []
    for (let c = 0; c <= cols; c++) {
      const h = c === cols ? 0 : height[c]
      while (stack.length && height[stack[stack.length - 1]] >= h) {
        const top = stack.pop()!
        const width = stack.length ? c - stack[stack.length - 1] - 1 : c
        if (width * height[top] > best.w * best.h) best = { w: width, h: height[top] }
      }
      stack.push(c)
    }
  }
  return best
}

for (const name of names) {
  clearNfpCaches()
  const { project } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
  const context = printContext(project, project.productionProfile.paper)
  const templates = templatePieces(project)
  const { polygons } = toPiece2D(templates)
  const byKey = new Map(polygons.map((p) => [p.key, p]))
  const nameOf = new Map(templates.map((piece) => [pieceKey(piece), `${piece.name} ${piece.width.toFixed(1)}×${piece.height.toFixed(1)}`]))
  const boxes = new Map(polygons.map((p) => { const xs = p.points.map(([x]) => x), ys = p.points.map(([, y]) => y); return [p.key, { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }] }))
  const run = await runLab(project, { fabricId: project.materialPlan.fabrics[0]?.id ?? '', paper: project.productionProfile.paper, columns: 10, svgNest: true, scope: 'print' }, () => {}, () => {})

  console.log(`\n===== ${name}: paper ${context.width}×${context.height}, usable ${context.usableWidth.toFixed(1)}×${context.usableHeight.toFixed(1)}, ${polygons.length} pieces`)
  const cell = 0.5
  const gw = Math.ceil(context.usableWidth / cell), gh = Math.ceil(context.usableHeight / cell)

  for (const arm of run.print) {
    const holes: string[] = []
    let waste = 0, pages = 0
    arm.pageRows.forEach((held, index) => {
      pages++
      const occupied: boolean[][] = Array.from({ length: gh }, () => new Array(gw).fill(false))
      let covered = 0, samples = 0
      for (let r = 0; r < gh; r++) for (let c = 0; c < gw; c++) {
        const x = (c + 0.5) * cell, y = (r + 0.5) * cell
        samples++
        if (held.some((p) => { const poly = byKey.get(p.key); return poly && inside(x - p.x, y - p.y, poly.points) })) { occupied[r][c] = true; covered++ }
      }
      const free = biggestFree(occupied, gw, gh)
      const hole = { w: free.w * cell, h: free.h * cell }
      waste += (samples - covered) / samples
      const room = polygons.filter((p) => { const b = boxes.get(p.key)!, w = b.maxX - b.minX, h = b.maxY - b.minY; return (w <= hole.w && h <= hole.h) || (h <= hole.w && w <= hole.h) }).map((p) => p.key)
      if (room.length) {
        // The tile this page is: `createPrintLayout` offsets the piece by `margin - column * stepX`.
        const first = held[0]
        const column = Math.round((context.margin - first.x) / (context.usableWidth - context.overlap))
        const row = Math.round((context.margin - first.y) / (context.usableHeight - context.overlap))
        holes.push(`page ${index + 1}: ${((1 - covered / samples) * 100).toFixed(0)}% empty, hole ${hole.w.toFixed(1)}×${hole.h.toFixed(1)} cm, holds ${held.map((p) => `${p.key} (${nameOf.get(p.key)})`).join('+')} at tile ${column}.${row}, would take ${room.join(', ')}`)
      }
    })
    console.log(`\n-- ${arm.arm}: ${arm.pages} pages, ${arm.cut ?? 0} cut, ${arm.missing ?? 0} missing, mean fill ${((1 - waste / pages) * 100).toFixed(0)}%`)
    if (holes.length) { console.log(`   ${holes.length} of ${pages} pages have a hole a whole piece would fit into:`); holes.slice(0, 14).forEach((line) => console.log(`   ${line}`)); if (holes.length > 14) console.log(`   … ${holes.length - 14} more`) }
    else console.log('   no page has a hole a whole piece would fit into')
  }
}
console.log('EXIT=0')
