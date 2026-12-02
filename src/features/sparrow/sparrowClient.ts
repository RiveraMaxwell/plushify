/**
 * Main-thread handle on `sparrow/worker.ts`: one promise per solve, cancelled by terminating the
 * workers — the same shape as `svgnestClient.ts`. The wasm API is callback-based, so the worker
 * wraps `run()` in a promise and keeps the last feasible layout.
 *
 * The client owns a small pool, not one worker, because `run()` blocks its worker for the whole
 * budget and `runLab` fires the size and print solves at once (S7, `sparrow-speed-plan.md` §3).
 */
export type SparrowPreset = 'standard' | 'fast'

/** `ExtSPSolution` from jagua-rs 0.8.3 (`probs::spp::io::ext_repr`), as the bridge exports it. */
export type SparrowSolution = {
  strip_width: number
  layout: {
    container_id: number
    density: number
    placed_items: { item_id: number; transformation: { rotation: number; translation: [number, number]; reflected?: boolean } }[]
  }
  run_time_sec: number
}

/** The listener messages the bridge forwards through `run`'s `callback`, already parsed. */
export type SparrowMessage =
  | { type: 'configuration'; configuration: string }
  | { type: 'phase'; phase: string; workers: number; initializationMs: number }
  | { type: 'candidate' | 'live'; sequence: number; report: string; elapsedMs: number; solution: SparrowSolution }
  | { type: 'finished' }
  | { type: 'solver-log'; line: string; timestamp: number }

export type SparrowOptions = { seconds: number; seed: string; clearance: number; preset: SparrowPreset }

type Pending = { resolve: (solution: SparrowSolution) => void; reject: (error: Error) => void; onMessage?: (message: SparrowMessage) => void }
type Request = { type: 'run'; id: number; input: string; seconds: number; seed: string; clearance: number; preset: SparrowPreset }
type Reply =
  | { type: 'message'; id: number; message: SparrowMessage }
  | { type: 'done'; id: number; solution: SparrowSolution }
  | { type: 'error'; id: number; message: string }

type Busy = Pending & { worker: Worker }
const idle: Worker[] = []
const live = new Set<Worker>()
const waiting: { resolve: (worker: Worker) => void; reject: (error: Error) => void }[] = []
const pending = new Map<number, Busy>()
let nextId = 1

/**
 * Two workers, because `runLab` fires the size and print solves at once and each `run()` blocks its
 * worker for the whole budget. `runSparrow` is the only entry point, so a single-scope run spawns
 * one and pays nothing.
 * ponytail: the cap matches the two arms `runLab` fires; raise it with
 * `navigator.hardwareConcurrency` if a future arm count needs more.
 */
const MAX_WORKERS = 2

function spawn(): Worker {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (event: MessageEvent<Reply>) => {
    const entry = pending.get(event.data.id)
    if (!entry) return
    if (event.data.type === 'message') { entry.onMessage?.(event.data.message); return }
    pending.delete(event.data.id)
    release(entry.worker)
    if (event.data.type === 'done') entry.resolve(event.data.solution)
    else entry.reject(new Error(event.data.message ?? 'sparrow failed.'))
  }
  worker.onerror = (event) => {
    // A crashed worker takes its own request with it; the rest of the pool keeps working.
    const error = new Error(event.message || 'sparrow worker crashed.')
    for (const [id, entry] of pending) {
      if (entry.worker !== worker) continue
      pending.delete(id)
      entry.reject(error)
    }
    live.delete(worker)
    retire(worker)
  }
  live.add(worker)
  return worker
}

function retire(worker: Worker): void {
  worker.terminate()
  const index = idle.indexOf(worker)
  if (index >= 0) idle.splice(index, 1)
}

/** Hands the worker to the next queued solve, or parks it for reuse. */
function release(worker: Worker): void {
  const next = waiting.shift()
  if (next) next.resolve(worker)
  else idle.push(worker)
}

function acquire(): Promise<Worker> {
  const ready = idle.pop()
  if (ready) return Promise.resolve(ready)
  if (live.size < MAX_WORKERS) return Promise.resolve(spawn())
  return new Promise((resolve, reject) => waiting.push({ resolve, reject }))
}

/**
 * Solves one strip-packing instance. `onMessage` sees the bridge's listener traffic, but because
 * `run()` blocks the worker for the whole budget the messages arrive in a burst when the solve
 * ends — the lab posts its progress line before the call and reads the cost off the arm's note.
 */
export async function runSparrow(input: string, options: SparrowOptions, onMessage?: (message: SparrowMessage) => void): Promise<SparrowSolution> {
  // No `Worker` (jsdom, an environment that refused one) and no wasm fallback engine: unlike
  // SVGnest there is nothing to run on the main thread, so the arm fails loudly instead.
  if (typeof Worker === 'undefined') return Promise.reject(new Error('sparrow needs a Web Worker, and this environment has none.'))
  const id = nextId++
  const worker = await acquire()
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, onMessage, worker })
    try {
      worker.postMessage({ type: 'run', id, input, ...options } satisfies Request)
    } catch (reason) {
      pending.delete(id)
      release(worker)
      reject(reason instanceof Error ? reason : new Error('sparrow could not start.'))
    }
  })
}

/** Abandons every solve in flight; the next call spawns fresh workers and re-initialises the wasm. */
export function stopSparrow(): void {
  const error = new Error('Sparrow stopped.')
  for (const entry of pending.values()) entry.reject(error)
  pending.clear()
  for (const waiter of waiting) waiter.reject(error)
  waiting.length = 0
  for (const worker of live) retire(worker)
  live.clear()
  idle.length = 0
}
