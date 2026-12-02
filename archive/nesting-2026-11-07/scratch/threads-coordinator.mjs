// threads-coordinator.mjs — the studio's `solver.worker.ts` (coordinator) under Node worker_threads.
//
// The studio splits the solver across three workers:
//   solver.worker.ts         coordinator — idle; owns the pool; forwards pool-init / pool-ready
//   solver-runtime.worker.ts runtime     — owns the wasm instance; initThreadPool() + run()
//   rayon.worker.ts          pool        — N workers; each calls wbg_rayon_start_worker(receiver)
//
// This module is the coordinator. The probe's main process runs it, and `threads-runtime.mjs`
// is the runtime. Collapsing all three onto the main thread deadlocks: rayon's pool boots and
// `thread_count()` reports correctly, but `run()` never returns and every thread sits at 0% CPU.
//
// Plain .mjs on purpose: vite-node's SSR transform parses `.mjs` as JavaScript, so TS annotations
// here are a parse error.
import { Worker } from 'node:worker_threads'
import { pathToFileURL } from 'node:url'

/** Pool worker: the studio's `rayon.worker.ts`. Registers its listener before any pool-init lands. */
const rayonSource = (wasmJsUrl, wasmBgPath) => `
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
  import(${JSON.stringify(wasmJsUrl)}).then(async (wasm) => {
    await wasm.default({ module_or_path: readFileSync(${JSON.stringify(wasmBgPath)}), memory: data.init.memory })
    parentPort.postMessage({ type: 'ready' })
    wasm.wbg_rayon_start_worker(data.receiver)
  }).catch((e) => parentPort.postMessage({ type: 'error', message: String((e && e.stack) || e) }))
})
`

/**
 * Boot the threads runtime and its rayon pool. Resolves once `thread_count()` is known.
 * Returns `solve()`, which drives one ladder arm over postMessage.
 */
export async function bootThreadPool(n, pkgDir) {
  const wasmJsUrl = pathToFileURL(`${pkgDir}/sparrow_lab_wasm.js`).href
  const wasmBgPath = `${pkgDir}/sparrow_lab_wasm_bg.wasm`

  const runtime = new Worker(new URL('./threads-runtime.mjs', import.meta.url), {
    workerData: { threads: n, wasmJsUrl, wasmBgPath },
  })
  const pool = []
  const pending = new Map()
  let seq = 0
  let markReady
  const readyPromise = new Promise((resolve) => { markReady = resolve })

  runtime.on('message', (data) => {
    if (data.type === 'pool-init') {
      const { threads } = data
      let up = 0
      for (let i = 0; i < threads; i++) {
        const w = new Worker(rayonSource(wasmJsUrl, wasmBgPath), { eval: true })
        w.on('message', (m) => {
          if (m.type === 'ready' && ++up === threads) runtime.postMessage({ type: 'pool-ready' })
          else if (m.type === 'error') runtime.postMessage({ type: 'pool-error', message: m.message })
        })
        w.on('error', (e) => runtime.postMessage({ type: 'pool-error', message: String(e) }))
        w.postMessage(data)
        pool.push(w)
      }
      return
    }
    // sparrow's diagnostic logger is chatty and is not part of the measurement.
    if (data.type === 'solver-log') return
    if (data.type === 'ready') { markReady({ threadCount: data.threadCount }); return }
    if (data.type === 'solved' || data.type === 'failed') {
      const slot = pending.get(data.id)
      if (!slot) return
      pending.delete(data.id)
      if (data.type === 'solved') slot.resolve({ solution: data.solution, phase: data.phase })
      else slot.reject(new Error(data.message))
    }
  })
  runtime.on('error', (e) => { for (const slot of pending.values()) slot.reject(e) })

  const { threadCount } = await readyPromise
  return {
    threadCount,
    solve(input, seconds, seed, clearance, preset) {
      const id = ++seq
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject })
        runtime.postMessage({ type: 'solve', id, input, seconds, seed, clearance, preset })
      })
    },
    close() { pool.forEach((w) => w.terminate()); runtime.terminate() },
  }
}
