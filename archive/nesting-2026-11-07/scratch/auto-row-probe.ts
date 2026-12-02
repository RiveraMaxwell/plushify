/**
 * Auto-row Task 1: measure pages against block width on the CURRENT sparrow engine, through the
 * real app adapter (`createPrePrintLayout`), not the lab's imitation.
 *
 *   vite-node _scratch/auto-row-probe.ts                    # all 7 fixtures, offsets 0..3
 *   vite-node _scratch/auto-row-probe.ts grovyle            # one fixture
 *   vite-node _scratch/auto-row-probe.ts grovyle,agumon     # a shard
 *
 * Node has no `Worker`, so only the transport is replaced: `Worker` becomes a stand-in that runs the
 * same vendored glue `sparrow/worker.ts` runs and answers with the last feasible candidate. Every
 * line after that is shipped code. `blockColumns` pins the width, so a row always reports the width
 * it asked for — the automatic 10-page retry is deliberately bypassed here (see `printLayout.ts`).
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'

;(globalThis as { postMessage?: unknown }).postMessage = () => {}
delete (globalThis as { Worker?: unknown }).Worker

const glue = await import('../app/packages/sparrow-wasm/pkg/sparrow_lab_wasm.js')
await glue.default({ module_or_path: readFileSync('app/packages/sparrow-wasm/pkg/sparrow_lab_wasm_bg.wasm') })

/** `sparrow/worker.ts`'s core, minus the postMessage transport. */
class ShimWorker {
  onmessage: ((event: { data: unknown }) => void) | null = null
  onerror: ((event: { message: string }) => void) | null = null
  terminated = false
  terminate() { this.terminated = true }
  postMessage(request: { id: number; input: string; seconds: number; seed: string; clearance: number; preset: string }) {
    queueMicrotask(() => {
      if (this.terminated) return
      try {
        let best: unknown = null
        glue.run(request.input, request.seconds, request.seed, request.clearance, request.preset, (line: string) => {
          const message = JSON.parse(line) as { type: string; solution?: unknown }
          if (message.type === 'candidate') best = message.solution
        }, () => false)
        if (!best) this.onmessage?.({ data: { type: 'error', id: request.id, message: 'sparrow found no feasible layout.' } })
        else this.onmessage?.({ data: { type: 'done', id: request.id, solution: best } })
      } catch (reason) {
        // Construction failures throw from `glue.run` (`lib.rs` maps the optimizer error to a
        // JsValue string) and surface as this branch — the same path `worker.ts`'s `.catch` takes.
        this.onmessage?.({ data: { type: 'error', id: request.id, message: reason instanceof Error ? reason.message : String(reason) } })
      }
    })
  }
}
;(globalThis as { Worker?: unknown }).Worker = ShimWorker

const { parseProjectData } = await import('../app/src/persistence/riverifyArchive')
const { toProductionDocument } = await import('../app/src/features/lab/runLab')
const { createFullPatternLayout, createPrePrintLayout, legalBlockColumns, paperDimensions, prePrintPieces, resolvedPrintSettings } = await import('../app/src/features/print/printLayout')

const ALL = ['agumon', 'dragonite', 'grovyle', 'latias', 'miltank', 'primarina', 'umbreon']
const requested = process.argv.slice(2).find((arg) => !arg.startsWith('--'))
const fixtures = requested ? requested.split(',').map((name) => name.trim()).filter(Boolean) : ALL
const offsets = [0, 1, 2, 3]
const OUT = '_scratch/auto-row-results.jsonl'
writeFileSync(OUT, '')

for (const name of fixtures) {
  const { project: document } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
  const project = toProductionDocument(document)
  if (!project) { console.log(`${name}: no production plan, skipped`); continue }
  const advanced = resolvedPrintSettings(project.productionProfile)
  const settings = { paper: 'A4' as const, allowanceMm: project.productionProfile.allowanceMm, marginMm: advanced.marginMm, tileOverlapMm: advanced.tileOverlapMm }
  const full = createFullPatternLayout({ ...project, productionProfile: { ...project.productionProfile, allowanceMm: settings.allowanceMm } })
  const pieces = prePrintPieces(full)
  // Legal width is derived with the same helper the adapter uses, so probe and layout cannot drift.
  const [paperWidth] = paperDimensions(settings.paper, { ...advanced, marginMm: settings.marginMm, tileOverlapMm: settings.tileOverlapMm })
  const usableWidth = paperWidth - (settings.marginMm / 10) * 2
  const legal = legalBlockColumns(pieces, usableWidth, settings.tileOverlapMm / 10)
  for (const offset of offsets) {
    const columns = legal + offset
    const started = performance.now()
    try {
      const layout = await createPrePrintLayout(project, { ...settings, blockColumns: columns })
      const seconds = (performance.now() - started) / 1000
      const row = { fixture: name, paper: 'A4', offset, columns: layout.blockColumns, pages: layout.pages.length, seconds, error: '' }
      appendFileSync(OUT, `${JSON.stringify(row)}\n`)
      console.log(`${name.padEnd(10)} columns ${String(row.columns).padStart(2)}  pages ${String(row.pages).padStart(3)}  ${seconds.toFixed(1)} s`)
    } catch (error) {
      const seconds = (performance.now() - started) / 1000
      const message = error instanceof Error ? error.message : String(error)
      // A width the engine cannot construct is a measurement, not a crash: record it and move on.
      const row = { fixture: name, paper: 'A4', offset, columns, pages: null, seconds, error: message }
      appendFileSync(OUT, `${JSON.stringify(row)}\n`)
      console.log(`${name.padEnd(10)} columns ${String(columns).padStart(2)}  ERROR  ${message}`)
    }
  }
}

const rows = readFileSync(OUT, 'utf8').split(/\r?\n/).filter(Boolean)
console.log(`\nwrote ${rows.length} row(s) to ${OUT}`)
