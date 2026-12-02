/**
 * L3: the pair phase, spread over workers (`app/docs/svgnest-speed-report.md` §3.3). A serial pass
 * computes `n(n-1)/2` NFPs one at a time; they are independent, the callback is pure and the merge
 * target is a map, so the same work split across workers cannot produce a different result.
 *
 * This is a cache warmer, not a second nester. The coordinator still inflates, computes the bin NFPs
 * (they belong to one bin height) and places; anything a worker did not return it computes itself — a
 * lost worker costs time, never correctness. Which is also why the pool needs no engine changes: the
 * pass is seeded with the pairs (`NestOptions.seedCache`) instead of handing over the phase.
 *
 * Coordination stays on the main thread: a pool spawned *by* the nesting worker would nest workers
 * (`Worker` in a `Worker`, unsupported before Safari 16.4), and placement — the part that must stay
 * off the main thread — still runs in the coordinator worker.
 *
 * `ponytail:` keys are handed out round-robin, one message per worker, so no progress within a slice,
 * no cost model (an NFP on a big piece costs more than one on a small piece), and §3.2's shape memo
 * only spans one slice — a copy pair split across two workers is computed in both. Upgrade path is a
 * per-key queue with a worker asking for the next key, if the pool ever dominates the wall clock.
 */
import { nfpCacheKey, svgNestPairKeys, type NestOptions } from './engine'
import { pairOnly, readPairCache, writePairCache } from './persist'
import type { Point } from './core'
import type { Piece2D, SvgNestResult } from '../types'

/** The pool's half of the protocol; `pairWorker.ts` answers one of these per worker. */
export type PairRequest = { type: 'nfp'; id: number; pieces: Piece2D[]; options: NestOptions; keys: string[] }
export type PairReply =
  | { type: 'nfp'; id: number; cache: Record<string, Point[][]>; computed: number }
  | { type: 'error'; id: number; message: string }

/** What a pooled pass did, for the arm's note: the coordinator's own numbers arrive as the result. */
export type PoolReport = { workers: number; pairs: number; fromDisk: number; computed: number; failed: number; ms: number }

/** `place` is the coordinator worker: `run`-minus-pairs, seeded with what the pool computed. */
export type PoolTransport = {
  place: (pieces: Piece2D[], options: NestOptions, seed: Record<string, Point[][]>) => Promise<SvgNestResult>
  /** L4's store. Defaults to IndexedDB; Node (`_scratch/pool-check.ts`) hands in a map instead. */
  read?: (key: string) => Promise<Record<string, Point[][]> | null>
  write?: (key: string, cache: Record<string, Point[][]>) => Promise<void>
  /** Bin NFPs are one bin height's, so they never leave the pass that ran it. */
  pairOnly?: (cache: Record<string, Point[][]>) => Record<string, Point[][]>
}

const WORKER_CAP = 6
/** Leave one core to the page and one to the coordinator, and never spawn more than there is work. */
const poolSize = (missing: number): number =>
  Math.max(1, Math.min(WORKER_CAP, missing, (globalThis.navigator?.hardwareConcurrency ?? 2) - 1))

export const spawnPairWorker = (): Worker => new Worker(new URL('./pairWorker.ts', import.meta.url), { type: 'module' })

/** One request per worker, answered once: the slice is small enough not to need a queue. */
const ask = (worker: Worker, request: PairRequest): Promise<Extract<PairReply, { type: 'nfp' }>> => new Promise((resolve, reject) => {
  worker.onmessage = (event: MessageEvent<PairReply>) => { if (event.data.type === 'nfp') resolve(event.data); else reject(new Error(event.data.message)) }
  worker.onerror = (event) => reject(new Error(event.message || 'SVGnest pair worker crashed.'))
  worker.postMessage(request)
})

export async function nestPooled(
  pieces: Piece2D[],
  options: NestOptions,
  transport: PoolTransport,
  inject: { spawn?: () => Worker; onProgress?: (computed: number) => void } = {},
): Promise<{ result: SvgNestResult; pool: PoolReport }> {
  const started = performance.now()
  const keys = svgNestPairKeys(pieces.length)
  const persistKey = options.persist ? nfpCacheKey(options, pieces.length) : null
  const read = transport.read ?? readPairCache
  const write = transport.write ?? writePairCache
  const keepPairs = transport.pairOnly ?? pairOnly
  const seed: Record<string, Point[][]> = { ...(persistKey ? await read(persistKey) : null) }
  const missing = keys.filter((serialized) => !seed[serialized])
  // Only the pair phase's own options travel: a seed would be cloned once per worker to no purpose.
  const pairOptions: NestOptions = { ...options, seedCache: undefined, persist: false, onProgress: undefined }
  const workers = poolSize(missing.length)
  const slices = Array.from({ length: workers }, (_, index) => missing.filter((_, at) => at % workers === index)).filter((slice) => slice.length)
  const roster = slices.map(() => (inject.spawn ?? spawnPairWorker)())
  let computed = 0
  let failed = 0
  try {
    const settled = await Promise.allSettled(slices.map((slice, index) => ask(roster[index], { type: 'nfp', id: index + 1, pieces, options: pairOptions, keys: slice })))
    for (const entry of settled) {
      if (entry.status === 'rejected') { failed++; continue }
      Object.assign(seed, entry.value.cache)
      computed += entry.value.computed
      inject.onProgress?.(computed)
    }
  } finally {
    // A slice is the unit of cancellation: `stopSvgNest` kills the coordinator, and these die when
    // their slice finishes (or immediately, if it already has).
    for (const worker of roster) worker.terminate()
  }
  // The coordinator fills whatever is missing, so a failed slice shows up as a slower pass, not a wrong one.
  const result = await transport.place(pieces, options, seed)
  if (persistKey && computed) await write(persistKey, keepPairs(seed))
  return { result, pool: { workers: roster.length, pairs: keys.length, fromDisk: keys.length - missing.length, computed, failed, ms: performance.now() - started } }
}
