/** Same loop the `/lab` page runs: every fixture through every fast arm, printed as the summary rows. */
import { runLab } from '../app/src/features/lab/runLab'
import { fixtureSource, fixtureNames } from '../app/src/features/lab/sources'
import { boltSvg, pagesSvg } from '../app/src/features/lab/render'
import { BOLT_CM, toPiece2D } from '../app/src/features/lab/pieces'
import { YARD_CM } from '../app/src/features/size/sizeMath'

// The page fetches `/__lab/...`; Node needs the origin spelled out.
const local = globalThis.fetch
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
  local(typeof input === 'string' && input.startsWith('/') ? `http://localhost:5199${input}` : input, init)) as typeof fetch

const list = await fixtureNames()
if (!list.length) throw new Error('no fixtures — is the dev server on :5199 up?')
let panelsTotal = 0
for (const name of list) {
  const started = performance.now()
  const project = await fixtureSource(name).load()
  const run = await runLab(project, { fabricId: project.materialPlan.fabrics[0]?.id ?? '', paper: project.productionProfile.paper, columns: 10, svgNest: false }, () => {}, () => {})
  const size = run.size.map((arm) => `${arm.arm} ${arm.yards} yd`).join(' · ')
  const pages = run.print.map((arm) => `${arm.arm} ${arm.pages}`).join(' · ')
  console.log(`${name.padEnd(10)} ${String(run.polygons.length).padStart(3)}p  ${size}  |  ${pages}  ${((performance.now() - started) / 1000).toFixed(1)}s`)
  // What the page actually builds inline: one strip per size arm, one grid per print arm (24 pages).
  const printPolygons = toPiece2D(run.templates).polygons
  const grid = (arm: (typeof run.print)[number]) => pagesSvg({
    pages: arm.pageRows.map((placements) => ({ width: run.context.width, height: run.context.height, placements })),
    pieces: printPolygons, margin: run.context.margin, title: 'p', gridColumns: arm.columns,
  })
  // The bug this probe exists to catch: an arm counting pages it cannot draw (the tiled pile).
  const drawn = (svg: string) => svg.match(/<g transform=/g)?.length ?? 0
  for (const arm of run.print) {
    if (drawn(grid(arm)) !== arm.pages) throw new Error(`${name}: ${arm.arm} reports ${arm.pages} pages but draws ${drawn(grid(arm))}`)
  }
  const panels = [
    ...run.size.map((arm) => boltSvg({ width: BOLT_CM, height: arm.yards * YARD_CM, pieces: run.polygons, placements: arm.placements, yardCm: YARD_CM, title: 'y' })),
    ...run.print.map(grid),
  ]
  panelsTotal += panels.reduce((sum, svg) => sum + svg.length, 0)
  const sizes = (svg: string) => [...new Set(svg.match(/font-size="([\d.]+)"/g) ?? [])].join(' ')
  console.log(`           ${panels.length} panels, ${(panels.reduce((sum, svg) => sum + svg.length, 0) / 1000).toFixed(0)} kB of SVG, label sizes ${sizes(panels[0])} / ${sizes(panels[2])}`)
}
console.log(`ok - ${list.length} documents, ${(panelsTotal / 1e6).toFixed(1)} MB of inline SVG in total`)
