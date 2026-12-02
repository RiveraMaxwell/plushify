/**
 * threads-arch-test.ts — §13 (7) decisive test.
 *
 * Question: does wasm-bindgen-rayon complete a solve under Node when the *runtime* is a worker
 * thread, exactly as the studio runs it? The probe's earlier shim flattened the studio's three
 * roles onto the main thread and deadlocked at 0% CPU with the pool fully booted
 * (`thread_count()` correct, `run()` never returning).
 *
 * The studio's layout (sparrow-studio/web/src/workers/):
 *   solver.worker.ts          coordinator — idle; owns the pool; forwards pool-init / pool-ready
 *   solver-runtime.worker.ts  runtime     — owns the wasm instance; initThreadPool() + run()
 *   rayon.worker.ts           pool        — N workers; each calls wbg_rayon_start_worker(receiver)
 *
 * Reproduced here under Node worker_threads:
 *   main thread (this file)  = coordinator
 *   threads-runtime.mjs      = runtime
 *   spawned rayon workers    = pool
 *
 *   vite-node _scratch/threads-arch-test.ts [threads] [seconds]
 */
import { readFileSync } from 'node:fs'
import { Worker } from 'node:worker_threads'
import { pathToFileURL } from 'node:url'

const THREADS_N = Math.max(1, Number(process.argv[2]) || 3)
const SECONDS = Number(process.argv[3]) || 30
const PKG = 'app/src/features/lab/sparrow/wasm/pkg-threads'

delete (globalThis as { Worker?: unknown }).Worker
;(globalThis as { self?: unknown }).self = globalThis
;(globalThis as { postMessage?: unknown }).postMessage = () => {}

const { parseProjectData } = await import('../app/src/persistence/riverifyArchive')
const { BOLT_CM, fabricInstances, toPiece2D } = await import('../app/src/features/lab/pieces')
const { SIZE_GAP_CM, SIZE_MARGIN_CM } = await import('../app/src/features/lab/arms')
const { toSparrowInstance } = await import('../app/src/features/lab/runLab')

const { project } = await parseProjectData(new Uint8Array(readFileSync('test_file/agumon.riverify')))
const fabricId = project.materialPlan.fabrics[0]?.id ?? ''
const polygons = toPiece2D(fabricInstances(project, fabricId)).polygons
const input = toSparrowInstance(polygons, BOLT_CM - SIZE_MARGIN_CM * 2)

const clock = () => new Date().toTimeString().slice(0, 8)
const log = (line: string) => console.log(`${clock()} ${line}`)
const started = Date.now()

const wasmJsUrl = pathToFileURL(`${PKG}/sparrow_lab_wasm.js`).href
const wasmBgPath = `${PKG}/sparrow_lab_wasm_bg.wasm`

/** Pool worker: the studio's rayon.worker.ts. Registers its listener before any pool-init lands. */
const rayonSource = (url: string) => `
const { parentPort } = require('worker_threads')
const { readFileSync } = require('fs')
const listeners = []
const shim = {
  postMessage: (msg) => parentPort.postMessage(msg),
  addEventListener: (type, fn) => { if (type === 'message') listeners.push(fn) },
  removeEventListener: (type, fn) => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1) },
}
globalThis.self = new Proxy(shim, {
  get: (t, k) => (k in t ? t[k] : globalThis[k]),
  set: (t, k, v) => { t[k] = v; return true },
  has: (t, k) => k in t || k in globalThis,
})
parentPort.on('message', (data) => { for (const fn of listeners.slice()) fn({ data }) })
// sparrow's logging snippet posts through globalThis.postMessage, not self.postMessage.
globalThis.postMessage = (msg) => parentPort.postMessage(msg)
parentPort.on('message', (data) => {
  if (data.type !== 'pool-init') return
  import(${JSON.stringify(url)}).then(async (wasm) => {
    await wasm.default({ module_or_path: readFileSync(${JSON.stringify(wasmBgPath)}), memory: data.init.memory })
    parentPort.postMessage({ type: 'ready' })
    wasm.wbg_rayon_start_worker(data.receiver)
  }).catch((e) => parentPort.postMessage({ type: 'error', message: String((e && e.stack) || e) }))
})
`

log(`instance: ${polygons.length} pieces · threads ${THREADS_N} · budget ${SECONDS} s`)
log(`input: ${typeof input}, ${input.length} bytes, head ${input.slice(0, 90)}`)

const runtime = new Worker(new URL('./threads-runtime.mjs', import.meta.url), {
  workerData: { input, seconds: SECONDS, seed: '1', clearance: SIZE_GAP_CM, preset: 'standard', threads: THREADS_N, wasmJsUrl, wasmBgPath },
})

let pool: Worker[] = []
const shutdown = (code: number) => { pool.forEach((w) => w.terminate()); runtime.terminate(); process.exit(code) }
// Watchdog: a hung rayon dispatch must not hang the harness.
const watchdog = setTimeout(() => { log(`TIMEOUT after ${((Date.now() - started) / 1000).toFixed(0)} s — rayon never completed the solve`); shutdown(2) }, (SECONDS + 60) * 1000)

runtime.on('message', (data: Record<string, unknown>) => {
  if (data.type === 'pool-init') {
    const { threads } = data as { threads: number }
    log(`coordinator: pool-init for ${threads} rayon worker(s)`)
    let ready = 0
    pool = Array.from({ length: threads }, (_, i) => {
      const w = new Worker(rayonSource(wasmJsUrl), { eval: true })
      w.on('message', (m: Record<string, unknown>) => {
        if (m.type === 'ready' && ++ready === threads) {
          log('coordinator: all rayon workers ready -> pool-ready')
          runtime.postMessage({ type: 'pool-ready' })
        } else if (m.type === 'error') log(`rayon worker ${i} error: ${m.message}`)
      })
      w.on('error', (e) => log(`rayon worker ${i} threw: ${e}`))
      w.postMessage(data)
      return w
    })
    return
  }
  if (data.type === 'ready') { log(`runtime ready — initThreadPool -> ${data.poolCount}, thread_count ${data.threadCount}`); return }
  // sparrow's diagnostic logger is chatty; it is not part of the measurement.
  if (data.type === 'solver-log') return
  if (data.type === 'candidate') { log(`candidate: strip ${(data.solution as { strip_width: number }).strip_width.toFixed(1)} cm`); return }
  if (data.type === 'done') {
    clearTimeout(watchdog)
    log(`DONE — strip ${(data.solution as { strip_width: number } | null)?.strip_width.toFixed(1) ?? 'none'} cm, phase ${data.phase}, ${((Date.now() - started) / 1000).toFixed(1)} s wall`)
    shutdown(0)
  }
  if (data.type === 'error') { log(`runtime error: ${data.message}`); shutdown(1) }
  log(`runtime: ${JSON.stringify(data).slice(0, 200)}`)
})
runtime.on('error', (e) => { log(`runtime threw: ${e}`); shutdown(1) })
