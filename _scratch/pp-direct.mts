/**
 * Diagnostic for the `/pre-print` path, driven through the REAL app adapter
 * (`createPrePrintLayout`), not the lab's imitation. Node has no Web Worker, so only the transport
 * is replaced: `Worker` becomes a stand-in that runs the same vendored glue `sparrow/worker.ts`
 * runs and answers with the last feasible candidate. Everything after that is shipped code.
 *
 * Writes, for inspection by `pp-exact.mjs`:
 *   _scratch/pp-<name>.io.json      the instance sparrow was given + the solution it returned
 *   _scratch/pp-<name>.layout.json  the pages the adapter produced
 */
import { readFileSync, writeFileSync } from 'node:fs'

;(globalThis as { postMessage?: unknown }).postMessage = () => {}
delete (globalThis as { Worker?: unknown }).Worker
const name = process.argv[2] ?? 'miltank'
const started = performance.now()

const glue = await import('../app/packages/sparrow-wasm/pkg/sparrow_lab_wasm.js')
await glue.default({ module_or_path: readFileSync('app/packages/sparrow-wasm/pkg/sparrow_lab_wasm_bg.wasm') })
writeFileSync(`_scratch/pp-${name}.progress.json`, JSON.stringify({ stage: 'wasm-loaded', t: Math.round(performance.now() - started) }))

/** `sparrow/worker.ts`'s core, minus the postMessage transport. Records what it was asked. */
class ShimWorker {
  onmessage: ((event: { data: unknown }) => void) | null = null
  onerror: ((event: { message: string }) => void) | null = null
  terminated = false
  terminate() { this.terminated = true }
  postMessage(request: { id: number; input: string; seconds: number; seed: string; clearance: number; preset: string }) {
    trace.input = request.input
    trace.options = { seconds: request.seconds, seed: request.seed, clearance: request.clearance, preset: request.preset }
    queueMicrotask(() => {
      if (this.terminated) return
      try {
        let best: unknown = null
        glue.run(request.input, request.seconds, request.seed, request.clearance, request.preset, (line: string) => {
          const message = JSON.parse(line) as { type: string; solution?: unknown }
          if (message.type === 'candidate') best = message.solution
        }, () => false)
        if (!best) this.onmessage?.({ data: { type: 'error', id: request.id, message: 'sparrow found no feasible layout.' } })
        else { trace.solution = best; this.onmessage?.({ data: { type: 'done', id: request.id, solution: best } }) }
      } catch (reason) {
        this.onerror?.({ message: reason instanceof Error ? reason.message : String(reason) })
      }
    })
  }
}
const trace: { input?: string; options?: unknown; solution?: unknown } = {}
;(globalThis as { Worker?: unknown }).Worker = ShimWorker

const { parseProjectData } = await import('../app/src/persistence/riverifyArchive')
const { toProductionDocument } = await import('../app/src/features/lab/runLab')
const { createPrePrintLayout, PAPER_SIZES } = await import('../app/src/features/print/printLayout')

const settings = { paper: 'A4' as const, allowanceMm: 10, marginMm: 8, tileOverlapMm: 6 }
const { project } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
const document = toProductionDocument(project)
if (!document) throw new Error(`${name} has no production plan`)
writeFileSync(`_scratch/pp-${name}.progress.json`, JSON.stringify({ stage: 'project-parsed', t: Math.round(performance.now() - started) }))

writeFileSync(`_scratch/pp-${name}.progress.json`, JSON.stringify({ stage: 'layout-start', t: Math.round(performance.now() - started) }))
const layout = await createPrePrintLayout(document, settings)
const ms = performance.now() - started
writeFileSync(`_scratch/pp-${name}.progress.json`, JSON.stringify({ stage: 'layout-done', t: Math.round(ms) }))

writeFileSync(`_scratch/pp-${name}.io.json`, JSON.stringify(trace))
writeFileSync(`_scratch/pp-${name}.layout.json`, JSON.stringify({ ms, layout }))

const [paperW, paperH] = PAPER_SIZES[settings.paper]
const margin = settings.marginMm / 10
console.log(`${name}: ${layout.pieces.length} pieces → ${layout.pages.length} pages in ${(ms / 1000).toFixed(1)} s`)
console.log(`paper ${paperW}×${paperH}  margin ${margin}  instance items ${(JSON.parse(trace.input ?? '{"items":[]}') as { items: unknown[] }).items.length}`)
console.log(`strip_height asked: ${(JSON.parse(trace.input ?? '{}') as { strip_height?: number }).strip_height?.toFixed(2)}  strip_width returned: ${(trace.solution as { strip_width?: number })?.strip_width?.toFixed(2)}`)


// Per page: how much of the drawn content sits inside the printable area.
let offPage = 0, negative = 0
const seen = new Map<number, number[]>()
layout.pages.forEach((page, index) => {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const { piece, x, y } of page.placements) {
    const numbers = piece.cutPaths.join(' ').match(/-?\d+\.?\d*/g)?.map(Number) ?? []
    for (let i = 0; i < numbers.length; i += 2) {
      const px = x + numbers[i], py = y + numbers[i + 1]
      minX = Math.min(minX, px); maxX = Math.max(maxX, px)
      minY = Math.min(minY, py); maxY = Math.max(maxY, py)
    }
    const list = seen.get(piece.displayId) ?? []
    list.push(index + 1)
    seen.set(piece.displayId, list)
  }
  const outside = minX < margin - 1e-6 || minY < margin - 1e-6 || maxX > paperW - margin + 1e-6 || maxY > paperH - margin + 1e-6
  if (outside) offPage++
  if (minX < 0 || minY < 0) negative++
  console.log(`  page ${String(index + 1).padStart(2)}: ${String(page.placements.length).padStart(2)} pieces  x[${minX.toFixed(2)}, ${maxX.toFixed(2)}] y[${minY.toFixed(2)}, ${maxY.toFixed(2)}]${outside ? '  <-- OUTSIDE printable area' : ''}`)
})

const split = [...seen.entries()].filter(([, pages]) => pages.length > 1)
console.log(`\npages with content outside the printable area: ${offPage}/${layout.pages.length}`)
console.log(`pages with negative coordinates: ${negative}`)
console.log(`pieces spanning more than one page: ${split.length} (${split.slice(0, 8).map(([id, pages]) => `${id}→${pages.join('+')}`).join(' ')})`)
console.log(`distinct pieces drawn: ${seen.size}/${layout.pieces.length}`)
