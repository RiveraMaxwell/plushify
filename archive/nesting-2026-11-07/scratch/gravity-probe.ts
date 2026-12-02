/** Before/after for the bolt gravity: nest one real fixture's yard bin both ways, print the bbox. */
import { readFileSync } from 'node:fs'
import { parseProjectData } from '../app/src/persistence/riverifyArchive'
import { BOLT_CM, fabricInstances, toPiece2D, totalArea } from '../app/src/features/lab/pieces'
import { nestWithSvgNest, type Point } from '../nesting/lab/svgnest'
import { SIZE_MARGIN_CM, SIZE_GAP_CM } from '../app/src/features/lab/arms'
import { auditLayout } from '../app/src/features/lab/audit'
import { YARD_CM } from '../app/src/features/size/sizeMath'

const usable = BOLT_CM - SIZE_MARGIN_CM * 2
const names = process.argv.slice(2).filter((arg) => !arg.startsWith('--'))
const forced = Number(process.argv.find((arg) => arg.startsWith('--yards='))?.slice(8) ?? 0)
for (const name of names.length ? names : ['grovyle']) {
  const { project } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
  const { polygons } = toPiece2D(fabricInstances(project, project.materialPlan.fabrics[0]?.id ?? ''))
  const floor = forced || Math.max(1, Math.ceil(totalArea(polygons) / (usable * YARD_CM)))
  const binHeight = floor * YARD_CM - SIZE_MARGIN_CM * 2
  const cache: Record<string, Point[][]> = {}
  for (const gravity of ['width', 'length'] as const) {
    const started = performance.now()
    const run = nestWithSvgNest(polygons, { binWidth: usable, binHeight, gap: SIZE_GAP_CM, gravity, cache })
    const xs = run.placements.map((placement) => placement.x), ys = run.placements.map((placement) => placement.y)
    const width = Math.max(...xs) - Math.min(...xs), height = Math.max(...ys) - Math.min(...ys)
    const audit = auditLayout({ pieces: polygons, placements: run.placements, gap: SIZE_GAP_CM, width: usable, height: binHeight })
    console.log(`${name} ${floor} yd  gravity=${gravity.padEnd(6)} pieces x ${Math.min(...xs).toFixed(1)}..${Math.max(...xs).toFixed(1)} (${(width / usable * 100).toFixed(0)}% of ${usable} wide)  y ${(height / binHeight * 100).toFixed(0)}% of ${binHeight.toFixed(1)} long  unplaced ${run.unplaced.length}  bins ${run.binCount}  audit ${audit.overlaps} overlap / ${audit.gapViolations} gap / ${audit.outside.length} outside / ${audit.missing.length} missing  ${((performance.now() - started) / 1000).toFixed(1)}s`)
  }
}
