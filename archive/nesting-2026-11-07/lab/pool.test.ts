/**
 * L3/L4 (`app/docs/svgnest-speed-report.md` §3.3/§3.4) at the seam that matters: a pooled pass has to
 * be the serial pass, bit for bit — the pool is a cache warmer, so a lost or misfiled pair shows up as
 * a different layout, not merely as a slower one. The transport is driven in-process here (jsdom has
 * no `Worker`, and the browser worker pair is exercised by `_scratch/pool-check.ts`).
 */
import { describe, expect, it } from 'vitest'
import { NFP_CACHE_VERSION, nestWithSvgNest, nfpCacheKey, svgNestComputeKeys, svgNestPairKeys, type NestOptions } from './svgnest/engine'
import { nestPooled, type PairReply, type PairRequest } from './svgnest/pool'
import { pairOnly, readPairCache, writePairCache } from './svgnest/persist'
import type { Point } from './svgnest/core'
import type { Piece2D } from './types'

const square = (key: string, size: number): Piece2D => ({ key, points: [[0, 0], [size, 0], [size, size], [0, size]] })
/** Two sizes, two copies each: shape dedupe has something to share and the piece order matters. */
const PIECES = [square('a', 30), square('b', 30), square('c', 20), square('d', 20)]
const OPTIONS: NestOptions = { binWidth: 60, binHeight: 60, gap: 0.5, orderings: ['area', 'height'], dedupeShapes: true }

/** The pair keys a cache holds; bin NFPs are the ones tied to one bin height. */
const pairKeysOf = (cache: Record<string, Point[][]>): string[] => Object.keys(cache).filter((key) => !key.startsWith('{"A":-1'))

/** The coordinator's half of a pooled pass, in process: placement with the pairs it was handed. */
const seededPass = (pieces: Piece2D[], options: NestOptions, seed: Record<string, Point[][]>) =>
  Promise.resolve(nestWithSvgNest(pieces, { ...options, seedCache: seed }))

/** One request, one reply, computed here instead of in a worker: the protocol without a browser. */
function inProcessPairWorker(workers: { terminated: number }[]): () => Worker {
  return () => {
    const state = { terminated: 0 }
    workers.push(state)
    const worker = {
      onmessage: null as ((event: MessageEvent<PairReply>) => void) | null,
      onerror: null as ((event: ErrorEvent) => void) | null,
      terminate: () => { state.terminated++ },
      postMessage: (request: PairRequest) => {
        const cache: Record<string, Point[][]> = {}
        const computed = svgNestComputeKeys(request.pieces, request.options, request.keys, cache)
        queueMicrotask(() => worker.onmessage?.({ data: { type: 'nfp', id: request.id, cache, computed } } as MessageEvent<PairReply>))
      },
    }
    return worker as unknown as Worker
  }
}

describe('nested SVGnest pair pool', () => {
  it('lists every pair a pass can look up, once each, in the worker\'s own key format', () => {
    const keys = svgNestPairKeys(PIECES.length)
    expect(keys).toHaveLength(6)
    expect(new Set(keys).size).toBe(6)
    expect(JSON.parse(keys[0])).toEqual({ A: 0, B: 1, inside: false, Arotation: 0, Brotation: 0 })
    expect(svgNestPairKeys(1)).toEqual([])
  })

  // What one pool worker does. A value under the wrong key would place the seeded pass differently,
  // so the assertion is on the pass, not on the cache.
  it('computes the keys it is given, and a pass seeded with them places identically', () => {
    const cache: Record<string, Point[][]> = {}
    const computed = svgNestComputeKeys(PIECES, OPTIONS, svgNestPairKeys(PIECES.length), cache)
    expect(pairKeysOf(cache)).toHaveLength(6)
    expect(computed).toBeLessThan(6)   // 'a'|'b' is one shape pair paid for four times over

    const plain = nestWithSvgNest(PIECES, { ...OPTIONS, orderings: ['area'] })
    const seeded = nestWithSvgNest(PIECES, { ...OPTIONS, orderings: ['area'], seedCache: cache })
    expect(seeded.placements).toEqual(plain.placements)
    expect(seeded.fitness).toBe(plain.fitness)
    expect(seeded.binCount).toBe(plain.binCount)
    // Nothing but the bin NFPs was left to compute, and shape dedupe collapses those too: four
    // pieces in two shape classes are two bin NFPs, and not one pair.
    expect(seeded.nfpCount).toBe(2)
  })

  it('runs the whole orchestration in process and returns the serial result', async () => {
    const workers: { terminated: number }[] = []
    const { result, pool } = await nestPooled(PIECES, OPTIONS, { place: seededPass }, { spawn: inProcessPairWorker(workers) })
    const serial = nestWithSvgNest(PIECES, OPTIONS)

    expect(result.placements).toEqual(serial.placements)
    expect(result.fitness).toBe(serial.fitness)
    expect(result.ordering).toBe(serial.ordering)
    expect(pool.pairs).toBe(6)
    expect(pool.fromDisk).toBe(0)
    // Every missing pair is computed, none twice. No equality: shape dedupe only spans one worker's
    // slice, so a copy pair split across two workers is paid for in both (see `pool.ts`).
    expect(pool.computed).toBeGreaterThan(0)
    expect(pool.computed).toBeLessThanOrEqual(pool.pairs)
    expect(pool.failed).toBe(0)
    expect(pool.workers).toBe(workers.length)
    expect(pool.workers).toBeGreaterThan(0)
    expect(workers.every((worker) => worker.terminated === 1)).toBe(true)
  })

  // A worker that dies costs the coordinator time, not the answer: it fills the gaps itself (§3.3).
  it('places correctly, if slower, when a pair worker fails', async () => {
    let spawned = 0
    const spawn = () => {
      spawned++
      const worker = { postMessage: () => queueMicrotask(() => worker.onerror?.({ message: 'boom' } as ErrorEvent)), terminate: () => {}, onmessage: null, onerror: null } as unknown as Worker
      return worker
    }
    const { result, pool } = await nestPooled(PIECES, OPTIONS, { place: seededPass }, { spawn })
    expect(pool.failed).toBe(spawned)
    expect(pool.failed).toBeGreaterThan(0)
    expect(pool.computed).toBe(0)
    expect(result.placements).toEqual(nestWithSvgNest(PIECES, OPTIONS).placements)
  })

  it('keeps the pairs a re-run can reuse and drops the ones tied to a bin height', () => {
    const cache: Record<string, Point[][]> = {}
    svgNestComputeKeys(PIECES, OPTIONS, svgNestPairKeys(PIECES.length), cache)
    cache[JSON.stringify({ A: -1, B: 0, inside: true, Arotation: 0, Brotation: 0 })] = [[{ x: 0, y: 0 }]]
    const kept = pairOnly(cache)
    expect(pairKeysOf(kept)).toHaveLength(6)
    expect(Object.keys(kept).some((key) => key.startsWith('{"A":-1'))).toBe(false)
  })

  it('answers null and writes nothing where there is no IndexedDB', async () => {
    expect(typeof indexedDB).toBe('undefined')
    expect(await readPairCache('nothing-stored')).toBeNull()
    await expect(writePairCache('nothing-stored', {})).resolves.toBeUndefined()
  })

  // L4's premise, as a check: a stored cache is reusable across bins, papers and yard heights.
  it('keys a stored cache by what changes the pairs, and by nothing else', () => {
    const base = nfpCacheKey(OPTIONS, PIECES.length)
    expect(base.startsWith(`${NFP_CACHE_VERSION}:`)).toBe(true)
    expect(nfpCacheKey({ ...OPTIONS, binWidth: 999, binHeight: 999, orderings: ['width'], gravity: 'length' }, PIECES.length)).toBe(base)
    expect(nfpCacheKey({ ...OPTIONS, gap: 0.35 }, PIECES.length)).not.toBe(base)
    expect(nfpCacheKey({ ...OPTIONS, simplify: 0.1 }, PIECES.length)).not.toBe(base)
    expect(nfpCacheKey({ ...OPTIONS, cacheKey: 'other-document' }, PIECES.length)).not.toBe(base)
    expect(nfpCacheKey(OPTIONS, PIECES.length + 1)).not.toBe(base)
  })
})
