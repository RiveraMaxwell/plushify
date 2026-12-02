/** Why do the per-page arms print nearly-blank pages? Dump every tiled page's geometry. */
import { readFileSync } from 'fs'

delete (globalThis as { Worker?: unknown }).Worker
;(globalThis as { self?: unknown }).self = globalThis

const { parseProjectData } = await import('../app/src/persistence/riverifyArchive')
const { createPrintLayout, resolvedPrintSettings } = await import('../app/src/features/print/printLayout')
const { paperDimensions } = await import('../app/src/features/print/printLayout')

const names = process.argv[2] ? process.argv[2].split(',') : ['agumon']
for (const name of names) {
  const { project } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
  const settings = resolvedPrintSettings(project.productionProfile)
  const paper = project.productionProfile.paper
  const { pages } = createPrintLayout(project, paper)
  const margin = settings.marginMm / 10, overlap = settings.tileOverlapMm / 10
  const [width, height] = paperDimensions(paper, settings)
  const usableWidth = width - margin * 2, usableHeight = height - margin * 2
  const stepX = usableWidth - overlap, stepY = usableHeight - overlap
  const pageArea = usableWidth * usableHeight

  // How much of the page rect the piece actually reaches, for one tile of its grid.
  const cover = (piece: { width: number; height: number }, column: number, row: number) => {
    const w = Math.max(0, Math.min(usableWidth, piece.width - column * stepX))
    const h = Math.max(0, Math.min(usableHeight, piece.height - row * stepY))
    return (w * h) / pageArea
  }

  console.log(`\n===== ${name} on ${paper}: usable ${usableWidth.toFixed(1)}×${usableHeight.toFixed(1)} cm, ${pages.length} pages`)
  const tiled = pages.filter((page) => page.tile)
  let sliver = 0, half = 0, covered = 0
  for (const page of tiled) {
    const piece = page.placements[0].piece, tile = page.tile!
    const fill = cover(piece, tile.column - 1, tile.row - 1)
    covered += fill
    if (fill < 0.25) sliver++
    else if (fill < 0.5) half++
  }
  console.log(`  ${tiled.length} tiled pages, mean ${((covered / tiled.length) * 100).toFixed(0)}% covered`)
  console.log(`  ${sliver} tiled pages under 25% covered (a sliver), ${half} more under 50% — ${sliver + half} of ${tiled.length} = ${(((sliver + half) / tiled.length) * 100).toFixed(0)}% of the tiled pile is mostly blank`)
  const worst = tiled.map((page) => ({ page, fill: cover(page.placements[0].piece, page.tile!.column - 1, page.tile!.row - 1) })).sort((a, b) => a.fill - b.fill).slice(0, 6)
  for (const { page, fill } of worst) {
    const piece = page.placements[0].piece, tile = page.tile!
    console.log(`    page ${page.index} tile ${tile.column}.${tile.row}/${tile.columns}×${tile.rows}: ${piece.name} ${piece.width.toFixed(1)}×${piece.height.toFixed(1)} cm, ${(fill * 100).toFixed(0)}% of the page`)
  }
}
console.log('EXIT=0')

