/** Main-thread handle on `worker.ts`: one promise per pass, cancelled by terminating the worker. */
import { nestPooled, type PoolReport } from './svgnest/pool'
import { pairOnly, readPairCache, writePairCache } from './svgnest/persist'
import type { Piece2D, SvgNestResult } from './types'
import type { Point } from './svgnest/core'
import type { NestOptions } from './svgnest/engine'
import { nestWithSvgNest } from './svgnest/engine'

type Options = Omit<NestOptions, 'onProgress'> & { onProgress?: (nfpCount: number) => void }
type Pending = { resolve: (result: SvgNestResult) => void; reject: (error: Error) => void; onProgress?: (nfpCount: number) => void }
/** `run` is a whole pass; `place` is the half of a pooled pass the coordinator still owns (§3.3). */
type Request = { type: 'run' | 'place'; id: number; pieces: Piece2D[]; options: Options; seed?: Record<string, Point[][]> }
type Reply = { type: 'done' | 'error' | 'progress'; id: number; result?: SvgNestResult; message?: string; nfpCount?: number }

let worker: Worker | null = null
let nextId = 1
const pending = new Map<number, Pending>()

function spawn(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('./svgnest/worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (event: MessageEvent<Reply>) => {
    const entry = pending.get(event.data.id)
    if (!entry) return
    if (event.data.type === 'progress') { entry.onProgress?.(event.data.nfpCount ?? 0); return }
    pending.delete(event.data.id)
    if (event.data.type === 'done' && event.data.result) entry.resolve(event.data.result)
    else entry.reject(new Error(event.data.message ?? 'SVGnest failed.'))
  }
  worker.onerror = (event) => {
    const error = new Error(event.message || 'SVGnest worker crashed.')
    for (const entry of pending.values()) entry.reject(error)
    pending.clear()
    worker?.terminate()
    worker = null
  }
  return worker
}

function request(message: Omit<Request, 'id'>): Promise<SvgNestResult> {
  const id = nextId++
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, onProgress: message.type === 'run' ? message.options.onProgress : undefined })
    try {
      spawn().postMessage({ ...message, id, options: { ...message.options, onProgress: undefined } })
    } catch (reason) {
      pending.delete(id)
      reject(reason instanceof Error ? reason : new Error('SVGnest could not start.'))
    }
  })
}

export const nestSvgNest = (pieces: Piece2D[], options: Options): Promise<SvgNestResult> => request({ type: 'run', pieces, options })

const IDLE_POOL: PoolReport = { workers: 0, pairs: 0, fromDisk: 0, computed: 0, failed: 0, ms: 0 }

/**
 * The lab's SVGnest: the pass `nestSvgNest` runs, with its pair NFPs computed in a pool of workers
 * (§3.3) and, when `options.persist` is set, kept in IndexedDB for the next run (§3.4). The report is
 * what the lab's arm notes it as costing; the placements are the serial pass's, exactly.
 */
export async function nestSvgNestPooled(pieces: Piece2D[], options: Options): Promise<{ result: SvgNestResult; pool: PoolReport }> {
  // No `Worker` (jsdom, an environment that refused one) is no reason to lose the pass: the pool only
  // ever adds work, so the engine runs here and returns the same placements.
  if (typeof Worker === 'undefined') return { result: nestWithSvgNest(pieces, options), pool: IDLE_POOL }
  return nestPooled(pieces, options, {
    place: (pieces, options, seed) => request({ type: 'place', pieces, options, seed }),
    read: readPairCache,
    write: writePairCache,
    pairOnly,
  }, { onProgress: options.onProgress })
}

/** Abandons every pass in flight; the next call spawns a fresh worker and cache. */
export function stopSvgNest(): void {
  worker?.terminate()
  worker = null
  const error = new Error('SVGnest stopped.')
  for (const entry of pending.values()) entry.reject(error)
  pending.clear()
}
