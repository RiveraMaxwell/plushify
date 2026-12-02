/**
 * L2's transport (`app/docs/sparrow-speed-plan.md` §4). jsdom has no IndexedDB, so what is pinned
 * here is the degradation — a miss and a no-op — plus the key, which is the part that decides
 * whether a stored layout is ever served to a run that would not have solved it.
 */
import { describe, expect, it } from 'vitest'
import { SPARROW_CACHE_VERSION, readSparrowCache, sparrowCacheKey, writeSparrowCache } from './persist'
import type { SparrowOptions, SparrowSolution } from './sparrowClient'

const OPTIONS: SparrowOptions = { seconds: 30, seed: '42', clearance: 0.5, preset: 'standard' }
const INSTANCE = JSON.stringify({ name: 'lab', strip_height: 148, items: [{ id: 0, demand: 1, shape: { data: [[0, 0], [20, 0], [20, 20]] } }] })
const SOLUTION: SparrowSolution = {
  strip_width: 40,
  layout: { container_id: 0, density: 0.5, placed_items: [{ item_id: 0, transformation: { rotation: 0, translation: [0, 0] } }] },
  run_time_sec: 28.3,
}

describe('sparrow persist', () => {
  it('answers null and writes nothing where there is no IndexedDB', async () => {
    expect(typeof indexedDB).toBe('undefined')
    expect(await readSparrowCache(sparrowCacheKey(INSTANCE, OPTIONS))).toBeNull()
    await expect(writeSparrowCache(sparrowCacheKey(INSTANCE, OPTIONS), SOLUTION)).resolves.toBeUndefined()
  })

  it('keys a stored layout by everything the engine answers to, and by nothing else', () => {
    const base = sparrowCacheKey(INSTANCE, OPTIONS)
    expect(base.startsWith(`${SPARROW_CACHE_VERSION}:`)).toBe(true)
    // Same inputs, same key — which is what makes a re-run hit.
    expect(sparrowCacheKey(INSTANCE, OPTIONS)).toBe(base)
    // Every knob the engine's answer depends on moves the key.
    expect(sparrowCacheKey(`${INSTANCE}x`, OPTIONS)).not.toBe(base)
    expect(sparrowCacheKey(INSTANCE, { ...OPTIONS, seconds: 60 })).not.toBe(base)
    expect(sparrowCacheKey(INSTANCE, { ...OPTIONS, seed: '43' })).not.toBe(base)
    expect(sparrowCacheKey(INSTANCE, { ...OPTIONS, clearance: 1 })).not.toBe(base)
    expect(sparrowCacheKey(INSTANCE, { ...OPTIONS, preset: 'fast' })).not.toBe(base)
  })

  // The reason the instance is hashed rather than stored: the shipped OBJ is 2.4 MB / 70k lines, and
  // a key that size would be slower to write than the layout it names.
  it('hashes the instance, so a large one still makes a short key', () => {
    const huge = JSON.stringify({ items: Array.from({ length: 70_000 }, (_, id) => ({ id, demand: 1, shape: { data: [[id, 0], [id + 1, 0], [id + 1, 1]] } })) })
    expect(huge.length).toBeGreaterThan(1_000_000)
    expect(sparrowCacheKey(huge, OPTIONS).length).toBeLessThan(80)
    // And it is still a function of the content, not of the length alone.
    expect(sparrowCacheKey(`${huge}x`, OPTIONS)).not.toBe(sparrowCacheKey(huge, OPTIONS))
  })
})
