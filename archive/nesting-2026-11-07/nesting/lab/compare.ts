/**
 * The lab: Size workspace vs Print workspace, three nester arms, three real documents.
 *
 *   app/node_modules/.bin/vite-node nesting/lab/compare.ts            # everything
 *   ... compare.ts --fixtures=agumon --papers=A3 --orderings=area     # quick pass
 *   ... compare.ts --skip-svgnest                                     # instant
 *
 * Arms:
 *   original — the app's shipped shelf packer (`fitYardLayout` / `createPrintLayout`)
 *   contour  — `app/src/features/print/contourNest.ts`, the Bottom-Left nester
 *   svgnest  — `nesting/SVGnest`, headless, area-descending seed, no GA (see svgnest.ts)
 *
 * Output: a table on stdout, `REPORT.md` (lab root, exportable — hand this file to a reviewer),
 * the same text at `out/REPORT.md` (folded into index.html), and one SVG per (fixture, workspace, arm).
 */
import { execSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseProjectData } from '../../app/src/persistence/riverifyArchive'
import type { PaperSize, ProductionDocument } from '../../app/src/features/print/printLayout'
import { fabricInstances, templatePieces, totalArea, toPiece2D } from './pieces'
import { contourSize, originalSize, SIZE_GAP_CM, SIZE_MARGIN_CM, svgnestSize, type SizeRun } from './workspace-size'
import { contourPrint, originalPrint, printContext, PRINT_GAP_CM, stackPrint, svgnestPrint, type PrintRun } from './workspace-print'
import { boltSvg, pagesSvg } from './render'
import { YARD_CM } from '../../app/src/features/size/sizeMath'

const OUT = join(import.meta.dirname, 'out')
/** Lab root, outside the gitignored `out/`, so a run can be handed over as one file. */
const REPORT = join(import.meta.dirname, 'REPORT.md')
const BOLT_CM = 150

type Flags = { fixtures: string[]; papers: PaperSize[]; orderings: ('area' | 'height' | 'longest' | 'width')[]; svgnest: boolean; svgnestSize: boolean; svgnestPrint: boolean; report: boolean; runSize: boolean; runPrint: boolean; stackColumns?: number }
/**
 * Default population: every `.riverify` in `test_file/`, sorted, so adding a document adds a row.
 * `readdirSync` throws if `compare.ts` is run from anywhere but the repo root — which is where
 * `load()` reads the documents from anyway.
 */
const allFixtures = readdirSync('test_file')
  .filter((file) => file.endsWith('.riverify'))
  .map((file) => file.slice(0, -'.riverify'.length))
  .sort()
const flags: Flags = { fixtures: allFixtures, papers: ['A3'], orderings: ['area'], svgnest: true, svgnestSize: true, svgnestPrint: true, report: true, runSize: true, runPrint: true }
for (const argument of process.argv.slice(2)) {
  if (argument === '--skip-svgnest') flags.svgnest = false
  // The Size SVGnest arm searches yard heights upward and costs ~10 min per document; the Print
  // arm is seconds to a minute. `--svgnest-arms=print` keeps the interesting half.
  else if (argument === '--svgnest-arms=print') { flags.svgnestSize = false }
  else if (argument === '--svgnest-arms=size') { flags.svgnestPrint = false }
  else if (argument === '--keep-report') flags.report = false
  else if (argument === '--size-only') flags.runPrint = false
  else if (argument === '--print-only') flags.runSize = false
  else if (argument.startsWith('--stack-columns=')) flags.stackColumns = Math.max(1, Number(argument.slice(16)) || 1)
  else if (argument.startsWith('--fixtures=')) flags.fixtures = argument.slice(11).split(',').map((name) => name.trim())
  else if (argument.startsWith('--papers=')) flags.papers = argument.slice(9).split(',').map((name) => name.trim()) as PaperSize[]
  else if (argument.startsWith('--orderings=')) flags.orderings = argument.slice(12).split(',').map((name) => name.trim()) as Flags['orderings']
}

/** Wall time as a human reads it: seconds, or minutes and seconds past a minute. */
const ms = (value: number): string => {
  if (value < 60000) return `${(value / 1000).toFixed(value < 1000 ? 2 : 1)} s`
  const minutes = Math.floor(value / 60000)
  return `${minutes} min ${Math.round((value % 60000) / 1000)} s`
}
const problems = (audit: { overlaps: number; gapViolations: number; outside: string[]; missing: string[] }, gap: number): string => {
  const flags: string[] = []
  if (audit.overlaps) flags.push(`${audit.overlaps} overlap`)
  if (audit.gapViolations) flags.push(`${audit.gapViolations} gap<${gap}`)
  if (audit.outside.length) flags.push(`${audit.outside.length} outside`)
  if (audit.missing.length) flags.push(`${audit.missing.length} unplaced`)
  return flags.join(', ')
}
const sizeCell = (run: SizeRun): string => {
  const issue = problems(run.audit, SIZE_GAP_CM)
  return `${run.yards} yd / ${ms(run.ms)}${issue ? ` (${issue})` : ''}`
}
const printCell = (run: PrintRun): string => {
  const notes: string[] = []
  if (run.audit) {
    const issue = problems(run.audit, PRINT_GAP_CM)
    if (issue) notes.push(issue)
  }
  if (run.cut) notes.push(`${run.cut} cut`)
  if (run.missing) notes.push(`${run.missing} unplaced`)
  return `${run.pages} pg / ${ms(run.ms)}${notes.length ? ` (${notes.join(', ')})` : ''}`
}

async function load(name: string): Promise<{ project: ProductionDocument; fabricId: string }> {
  const { project } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
  return { project, fabricId: project.materialPlan.fabrics[0]?.id ?? '' }
}

async function main() {
  mkdirSync(OUT, { recursive: true })
  const sizeTable: string[] = ['| fixture | pcs | area floor | original | contour | svgnest |', '|---|---|---|---|---|---|']
  const printTable: string[] = ['| fixture | paper | placed/total | tiled | original | contour | svgnest | stack |', '|---|---|---|---|---|---|---|---|']
  const facts: string[] = []

  for (const name of flags.fixtures) {
    const { project, fabricId } = await load(name)
    const instances = fabricInstances(project, fabricId)
    const { polygons, skipped } = toPiece2D(instances)
    if (skipped.length) facts.push(`${name}: ${skipped.length} piece(s) had no usable outer cut path`)
    if (!polygons.length) { facts.push(`${name}: no pieces on fabric ${fabricId}`); continue }

    // ---- Size workspace: fabric forecast / cutting preview
    const floor = totalArea(polygons) / ((BOLT_CM - SIZE_MARGIN_CM * 2) * YARD_CM)
    if (flags.runSize) {
      const original = originalSize(project, fabricId, polygons)
      const contour = contourSize(polygons)
      const svgnest = flags.svgnest && flags.svgnestSize ? svgnestSize(polygons, { orderings: flags.orderings }) : null
      sizeTable.push(`| ${name} | ${polygons.length} | ${floor.toFixed(2)} yd | ${sizeCell(original)} | ${sizeCell(contour)} | ${svgnest ? sizeCell(svgnest) : 'skipped'} |`)
      // A shipped arm that reports yards while leaving pieces out is the worst kind of wrong: the
      // forecast reads as a quote. Say it in words, not only in the table's `(N unplaced)` note.
      if (original.unplaced.length) {
        facts.push(`${name}: original quotes ${original.yards} yd but leaves ${original.unplaced.length}/${polygons.length} pieces unplaced; contour packs ${polygons.length - contour.unplaced.length}/${polygons.length} into ${contour.yards} yd`)
      }
      const sheetHeight = (run: SizeRun) => run.yards * YARD_CM
      writeFileSync(join(OUT, `${name}-size-original.svg`), boltSvg({ width: BOLT_CM, height: sheetHeight(original), pieces: polygons, placements: original.placements, yardCm: YARD_CM, title: `${name} size / original` }))
      writeFileSync(join(OUT, `${name}-size-contour.svg`), boltSvg({ width: BOLT_CM, height: sheetHeight(contour), pieces: polygons, placements: contour.placements, yardCm: YARD_CM, title: `${name} size / contour` }))
      if (svgnest) writeFileSync(join(OUT, `${name}-size-svgnest.svg`), boltSvg({ width: BOLT_CM, height: sheetHeight(svgnest), pieces: polygons, placements: svgnest.placements, yardCm: YARD_CM, title: `${name} size / svgnest` }))
    }

    // ---- Print workspace: pages (one footprint per template, as the Print path builds it)
    if (!flags.runPrint) continue
    const printPieces = templatePieces(project)
    const printPolygons = toPiece2D(printPieces).polygons
    for (const paper of flags.papers) {
      const context = printContext(project, paper)
      const originalPages = originalPrint(project, paper)
      // The per-page arms inherit the tiled pile (`PrintRun.tiledRows`): nesting cannot shrink a
      // piece, so contour and svgnest draw the same tiled pages the shipped layout produced.
      const tiledRows = originalPages.tiledRows
      const contourPages = contourPrint(printPieces, context, tiledRows)
      const svgnestPages = flags.svgnest && flags.svgnestPrint ? svgnestPrint(printPieces, context, tiledRows) : null
      const stackPages = stackPrint(printPieces, context, flags.stackColumns)
      printTable.push(`| ${name} | ${paper} | ${contourPages.placements.length}/${printPieces.length} | ${contourPages.tiled} | ${printCell(originalPages)} | ${printCell(contourPages)} | ${svgnestPages ? printCell(svgnestPages) : 'skipped'} | ${printCell(stackPages)} |`)
      // One panel per page the arm reports: `pageRows` is every page it counts, pile included. The
      // stack panel has no tiling at all — oversized pieces are cut like everything else.
      const asPages = (run: PrintRun) => run.pageRows.map((placements) => ({ width: context.width, height: context.height, placements }))
      writeFileSync(join(OUT, `${name}-${paper}-print-original.svg`), pagesSvg({ pages: asPages(originalPages), pieces: printPolygons, margin: context.margin, title: `${name} ${paper} / original` }))
      writeFileSync(join(OUT, `${name}-${paper}-print-contour.svg`), pagesSvg({ pages: asPages(contourPages), pieces: printPolygons, margin: context.margin, title: `${name} ${paper} / contour` }))
      writeFileSync(join(OUT, `${name}-${paper}-print-stack.svg`), pagesSvg({ pages: asPages(stackPages), pieces: printPolygons, margin: context.margin, title: `${name} ${paper} / ${stackPages.arm.replace('-', ' ')}c · ${stackPages.pages} pages · ${stackPages.cut} cut`, gridColumns: stackPages.columns }))
      if (svgnestPages) writeFileSync(join(OUT, `${name}-${paper}-print-svgnest.svg`), pagesSvg({ pages: asPages(svgnestPages), pieces: printPolygons, margin: context.margin, title: `${name} ${paper} / svgnest` }))
      // An arm that counts pages it cannot draw is the bug the React lab had (`printRun`): every page
      // it reports has to be one of the rows the panels are built from.
      for (const arm of [originalPages, contourPages, ...(svgnestPages ? [svgnestPages] : []), stackPages]) {
        if (arm.pageRows.length !== arm.pages) facts.push(`${name} ${paper}: ${arm.arm} reports ${arm.pages} pages but draws ${arm.pageRows.length}`)
      }
      facts.push(`${name} ${paper}: ${contourPages.placements.length}/${printPieces.length} templates fit a page; ${contourPages.tiled} tiled pages in the per-page arms, none in the stack`)
      facts.push(`${name} ${paper}: ${stackPages.arm.replace('-', ' ')}c = ${stackPages.pages} pages for all ${stackPages.pieces} pieces (${stackPages.cut} cut at seams; block ${stackPages.sheet!.width.toFixed(0)} × ${stackPages.sheet!.height.toFixed(0)} cm) vs ${contourPages.pages} per-page`)
    }
  }

  const stamp = new Date().toISOString()
  const gitSha = (() => {
    try {
      return execSync('git rev-parse --short HEAD', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    } catch {
      return 'unknown'
    }
  })()
  const report = [
    '# Nesting lab — original vs contour vs SVGnest',
    '',
    `Generated ${stamp}. Bolt ${BOLT_CM} cm, margin ${SIZE_MARGIN_CM} cm, gap ${SIZE_GAP_CM} cm, yard = ${YARD_CM} cm.`,
    'Every arm consumes the same cut contours, produced by the app itself.',
    '',
    '## Run',
    '',
    `- command: \`vite-node nesting/lab/compare.ts ${process.argv.slice(2).join(' ') || '(no flags)'}\``,
    `- size arm: ${flags.runSize ? 'on' : 'skipped'} · print arm: ${flags.runPrint ? 'on' : 'skipped'} · svgnest: ${flags.svgnest ? [flags.svgnestSize ? 'size' : null, flags.svgnestPrint ? 'print' : null].filter(Boolean).join(' + ') || 'off' : 'skipped'} · stack columns: ${flags.stackColumns ?? 'auto (≥ widest piece)'}`,
    `- fixtures: ${flags.fixtures.join(', ')} · papers: ${flags.papers.join(', ')} · svgnest orderings: ${flags.orderings.join(', ')}`,
    `- node ${process.version} on ${process.platform}, commit ${gitSha}`,
    '- panels: `out/index.html` (`vite-node nesting/lab/view.ts`) · plan: `app/docs/print-page-stack-plan.md`',
    '- times are wall clock for one cold nest; SVGnest is a single area-descending seed, no GA (see README)',
    '',
    ...(flags.runSize
      ? ['## Size workspace (fabric forecast / cutting preview)', '', ...sizeTable]
      : ['## Size workspace (fabric forecast / cutting preview)', '', 'Skipped this run (`--print-only`).']),
    '',
    ...(flags.runPrint
      ? ['## Print workspace (pages)', '', ...printTable]
      : ['## Print workspace (pages)', '', 'Skipped this run (`--size-only`).']),
    '',
    '## Notes',
    '',
    ...(facts.length ? facts.map((fact) => `- ${fact}`) : ['- none']),
    '',
  ].join('\n')
  if (flags.report) {
    writeFileSync(REPORT, report)
    writeFileSync(join(OUT, 'REPORT.md'), report)
  }
  console.log(sizeTable.join('\n'))
  console.log('')
  console.log(printTable.join('\n'))
  console.log('')
  console.log(facts.join('\n'))
  if (flags.report) console.log(`\nreport: ${REPORT}\npanels: ${join(OUT, 'index.html')}`)
}

await main()
