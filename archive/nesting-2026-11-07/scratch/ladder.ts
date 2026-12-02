/** Walk the block's height ladder one row at a time: where does SVGnest start dropping pieces? */
delete (globalThis as { Worker?: unknown }).Worker
;(globalThis as { self?: unknown }).self = globalThis

const { readFileSync } = await import('fs')
const { parseProjectData } = await import('../app/src/persistence/riverifyArchive')
const { templatePieces, toPiece2D, totalArea } = await import('../app/src/features/lab/pieces')
const { printContext, PRINT_GAP_CM, sliceBlock } = await import('../app/src/features/lab/arms')
const { nestSvgNestPooled } = await import('../app/src/features/lab/svgnestClient')
const { ORDERING_NAMES, clearNfpCaches } = await import('../app/src/features/lab/svgnest/engine')

const name = process.argv[2] ?? 'grovyle'
clearNfpCaches()
const { project } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
const pieces = templatePieces(project)
const context = printContext(project, project.productionProfile.paper)
const { polygons } = toPiece2D(pieces)
const stepX = context.usableWidth - context.overlap
const widest = polygons.reduce((wide, p) => Math.max(wide, Math.max(...p.points.map(([x]) => x)) - Math.min(...p.points.map(([x]) => x))), 0)
const blockColumns = Math.max(10, Math.ceil((widest - context.overlap) / stepX), 1)
const sheetWidth = blockColumns * context.usableWidth
const area = totalArea(polygons)
const floor = Math.max(1, Math.ceil(area / (sheetWidth * context.usableHeight)))
console.log(`${name}: ${polygons.length} pieces, ${blockColumns} cols, sheet ${sheetWidth.toFixed(1)}cm, area ${area.toFixed(0)}cm2, floor ${floor} rows`)

const boxes = new Map(polygons.map((p) => {
  const ys = p.points.map(([, y]) => y)
  return [p.key, { minY: Math.min(...ys), maxY: Math.max(...ys) }]
}))
const cacheKey = `block:0:${polygons.map((p) => p.key).join('|')}`
const from = Number(process.argv[3] ?? Math.max(1, floor - 1))
const to = Number(process.argv[4] ?? floor + 10)
const rows: { rows: number; ok: boolean; pages: number }[] = []
for (let r = from; r <= to; r++) {
  const { result } = await nestSvgNestPooled(polygons, {
    binWidth: sheetWidth, binHeight: r * context.usableHeight, gap: PRINT_GAP_CM,
    gravity: 'length', orderings: ORDERING_NAMES, dedupeShapes: true, cacheKey, persist: true,
  })
  const seated = result.placements.filter((p) => p.bin === 0)
  const spill = result.placements.length - seated.length
  let used = 0
  for (const p of seated) { const box = boxes.get(p.key); if (box) used = Math.max(used, p.y + box.maxY) }
  const sliced = sliceBlock(seated, polygons, { ...context, columns: blockColumns, usedHeight: used })
  const ok = spill === 0 && result.unplaced.length === 0
  rows.push({ rows: r, ok, pages: sliced.cells })
  console.log(`  rows ${String(r).padStart(2)} bin ${(r * context.usableHeight).toFixed(1).padStart(6)}cm: seated ${String(seated.length).padStart(2)} unplaced ${result.unplaced.length} spill ${spill} used ${used.toFixed(1).padStart(6)}cm pages ${String(sliced.cells).padStart(3)} cut ${String(sliced.cut).padStart(2)} ${ok ? 'OK' : '<< INCOMPLETE'}`)
}
// The claim `runSvgNestStackPrint`'s doc comment makes: §6/§7's `height: 'auto'` finds the tightest
// bin that seats everything, and that bin gives the same page count as the area floor plus two rows.
// If these ever disagree, the removed floor+2 estimate strategy would have won and is worth re-adding.
const tightest = rows.find((row) => row.ok)
const estimate = rows.find((row) => row.rows === floor + 2)
console.log(`tightest complete: ${tightest ? `${tightest.rows} rows -> ${tightest.pages} pages` : 'none in range'} | estimate (floor + 2 = ${floor + 2} rows): ${estimate ? `${estimate.pages} pages${estimate.ok ? '' : ' INCOMPLETE'}` : 'not walked'}`)
console.log(tightest && estimate && tightest.pages === estimate.pages ? 'VERDICT: auto height is a no-op here' : 'VERDICT: heights disagree - re-add the auto variant')
console.log('EXIT=0')
