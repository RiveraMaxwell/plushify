import { readFileSync } from 'node:fs'
import { parseProjectData } from '../app/src/persistence/riverifyArchive'
import { templatePieces, toPiece2D } from '../nesting/lab/pieces'
import { printContext, stackPrint } from '../nesting/lab/workspace-print'

const seconds = (ms: number) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`)

for (const name of ['agumon', 'umbreon', 'miltank']) {
  const { project } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
  const pieces = templatePieces(project)
  const cell = printContext(project, 'A3')
  const area = toPiece2D(pieces).polygons.reduce((sum, polygon) => sum + Math.abs(polygon.points.reduce((acc, [x, y], index, points) => { const [px, py] = points[(index + points.length - 1) % points.length]; return acc + (px * y - x * py) }, 0)) / 2, 0)
  const row: string[] = []
  for (const columns of [1, 2, 3, 4, 5, 6, 8, 10]) {
    const run = stackPrint(pieces, cell, columns)
    const filled = (area / (run.pages * cell.usableWidth * cell.usableHeight)) * 100
    row.push(`${columns}c ${run.pages}pg ${filled.toFixed(0)}% ${run.cut}cut ${seconds(run.ms)}`)
  }
  console.log(`\n${name} A3 (${pieces.length} pieces)` + '\n  ' + row.join('\n  '))
}
