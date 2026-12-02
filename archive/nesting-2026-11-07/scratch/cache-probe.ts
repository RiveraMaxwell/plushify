/** The yard ladder re-uses one `cacheKey` per search: pair NFPs once, bin NFPs fresh per height. */
import { readFileSync } from 'node:fs'
import { parseProjectData } from '../app/src/persistence/riverifyArchive'
import { BOLT_CM, fabricInstances, toPiece2D } from '../app/src/features/lab/pieces'
import { nestWithSvgNest } from '../app/src/features/lab/svgnest/engine'
import { SIZE_MARGIN_CM } from '../app/src/features/lab/arms'
import { YARD_CM } from '../app/src/features/size/sizeMath'

// The vendored core attaches itself to `window`/`self`; jsdom provides one in the tests, Node needs it.
;(globalThis as unknown as Record<string, unknown>).self = globalThis

const usable = BOLT_CM - SIZE_MARGIN_CM * 2
const name = process.argv.slice(2).find((arg) => !arg.startsWith('--')) ?? 'grovyle'
const { project } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
const { polygons } = toPiece2D(fabricInstances(project, project.materialPlan.fabrics[0]?.id ?? ''))

for (const yards of [1, 2, 3]) {
  const started = performance.now()
  const run = nestWithSvgNest(polygons, {
    binWidth: usable,
    binHeight: yards * YARD_CM - SIZE_MARGIN_CM * 2,
    gap: 0.5,
    gravity: 'length',
    cacheKey: `probe:${name}`,
  })
  console.log(`${name} ${yards} yd bin: ${run.binCount} bin(s), ${run.unplaced.length} unplaced, ${(performance.now() - started) / 1000} s total, ${run.nfpCount} NFPs in ${(run.nfpMs / 1000).toFixed(1)} s, place ${(run.placeMs / 1000).toFixed(1)} s`)
}
