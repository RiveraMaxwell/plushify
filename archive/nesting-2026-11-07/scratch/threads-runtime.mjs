// threads-runtime.mjs — the studio's `solver-runtime.worker.ts`, flattened for Node worker_threads.
//
// Role: owns the wasm instance. `initThreadPool(n)` posts `pool-init` to the coordinator through
// the `self` shim; the coordinator spawns the rayon pool workers and posts `pool-ready` back.
// After that this worker serves `solve` requests for the rest of the process's life.
//
// Why the runtime must be a worker and not the main thread: wasm-bindgen-rayon's `run()` never
// returns when the calling thread is also the coordinator. The studio keeps the three roles in
// three separate workers for exactly this reason.
import { parentPort, workerData } from 'node:worker_threads'
import { readFileSync } from 'node:fs'

const { threads, wasmJsUrl, wasmBgPath } = workerData

// `self` bridge: wasm-bindgen-rayon's startWorkers only needs postMessage + add/removeEventListener.
const listeners = new Set()
const shim = {
  postMessage: (msg) => parentPort.postMessage(msg),
  addEventListener(type, fn) { if (type === 'message') listeners.add(fn) },
  removeEventListener(type, fn) { listeners.delete(fn) },
}
// Delegate unknown keys to globalThis — sparrow's web-time reads `performance` off the global.
globalThis.self = new Proxy(shim, {
  get: (t, k) => (k in t ? t[k] : globalThis[k]),
  set(t, k, v) { t[k] = v; return true },
  has: (t, k) => k in t || k in globalThis,
})
parentPort.on('message', (data) => {
  for (const fn of listeners) fn({ data })
  if (data.type === 'solve') solve(data)
})
// sparrow's logging snippet posts through `globalThis.postMessage`, not `self.postMessage`.
globalThis.postMessage = (msg) => parentPort.postMessage(msg)

const glue = await import(wasmJsUrl)
// Node's fetch has no file: transport, so hand the glue the bytes rather than a URL.
await glue.default({ module_or_path: readFileSync(wasmBgPath) })
await glue.initThreadPool(threads)
parentPort.postMessage({ type: 'ready', threadCount: glue.thread_count() })

/** One ladder arm. `run()` blocks for the budget; the last feasible layout wins. */
function solve({ id, input, seconds, seed, clearance, preset }) {
  try {
    let best = null
    let phase = ''
    glue.run(input, seconds, seed, clearance, preset, (line) => {
      const message = JSON.parse(line)
      if (message.type === 'phase') phase = message.phase
      if (message.type === 'candidate') best = message.solution
    }, () => false)
    parentPort.postMessage({ type: 'solved', id, solution: best, phase })
  } catch (error) {
    parentPort.postMessage({ type: 'failed', id, message: String((error && error.stack) || error) })
  }
}
