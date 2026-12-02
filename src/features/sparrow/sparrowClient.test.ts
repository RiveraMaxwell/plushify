// @vitest-environment node
/**
 * The S7 worker pool. jsdom has no `Worker`, so `lab.test.tsx` mocks the whole client away and
 * this file drives the pool itself against a stand-in worker: the pool is the only new logic in
 * S7, and its failure modes — a queued solve leaking on Stop, a crash taking the wrong request
 * with it — are invisible to every other test in the suite.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SparrowOptions, SparrowSolution } from './sparrowClient'

const OPTIONS: SparrowOptions = { seconds: 30, seed: '42', clearance: 0.5, preset: 'standard' }
const SOLUTION: SparrowSolution = {
  strip_width: 10,
  layout: { container_id: 0, density: 0.5, placed_items: [{ item_id: 0, transformation: { rotation: 0, translation: [0, 0] } }] },
  run_time_sec: 1,
}

/** Stands in for `sparrow/worker.ts`: records what it was posted and lets the test answer. */
class FakeWorker {
  static instances: FakeWorker[] = []
  onmessage: ((event: { data: unknown }) => void) | null = null
  onerror: ((event: { message: string }) => void) | null = null
  sent: unknown[] = []
  terminated = false
  constructor(url: URL, options: unknown) { void url; void options; FakeWorker.instances.push(this) }
  postMessage(data: unknown) { this.sent.push(data) }
  terminate() { this.terminated = true }
  /** The worker answering a request, as `sparrowClient`'s `onmessage` sees it. */
  reply(data: unknown) { this.onmessage?.({ data }) }
  crash(message: string) { this.onerror?.({ message }) }
}

/** A fresh module, so the pool's `idle`/`live`/`pending` state starts empty and ids restart at 1. */
const client = async () => {
  vi.resetModules()
  return import('./sparrowClient')
}

/** `acquire()` resolves in a microtask, so the postMessage needs one tick to land. */
const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('sparrowClient pool', () => {
  beforeEach(() => {
    FakeWorker.instances = []
    vi.stubGlobal('Worker', FakeWorker)
  })
  it('spawns a second worker for a second concurrent solve', async () => {
    const { runSparrow } = await client()
    const first = runSparrow('a', OPTIONS)
    const second = runSparrow('b', OPTIONS)
    await tick()
    // Two solves in flight, two workers, one postMessage each — the whole point of S7.
    expect(FakeWorker.instances).toHaveLength(2)
    expect(FakeWorker.instances[0].sent[0]).toMatchObject({ type: 'run', id: 1, input: 'a' })
    expect(FakeWorker.instances[1].sent[0]).toMatchObject({ type: 'run', id: 2, input: 'b' })
    // Either can land first; neither waits on the other.
    FakeWorker.instances[1].reply({ type: 'done', id: 2, solution: SOLUTION })
    expect(await second).toBe(SOLUTION)
    FakeWorker.instances[0].reply({ type: 'done', id: 1, solution: SOLUTION })
    expect(await first).toBe(SOLUTION)
  })

  it('queues past the cap and reuses the freed worker instead of spawning a third', async () => {
    const { runSparrow } = await client()
    const first = runSparrow('a', OPTIONS)
    const second = runSparrow('b', OPTIONS)
    const third = runSparrow('c', OPTIONS)
    await tick()
    expect(FakeWorker.instances).toHaveLength(2)
    expect(FakeWorker.instances[1].sent).toHaveLength(1)
    // Freeing one hands the queued solve straight to it, with no new worker and no new wasm init.
    FakeWorker.instances[0].reply({ type: 'done', id: 1, solution: SOLUTION })
    await tick()
    expect(FakeWorker.instances).toHaveLength(2)
    expect(FakeWorker.instances[0].sent[1]).toMatchObject({ type: 'run', id: 3, input: 'c' })
    FakeWorker.instances[0].reply({ type: 'done', id: 3, solution: SOLUTION })
    expect(await third).toBe(SOLUTION)
    FakeWorker.instances[1].reply({ type: 'done', id: 2, solution: SOLUTION })
    await Promise.all([first, second])
  })

  it('an error reply rejects that solve and puts its worker back in the pool', async () => {
    const { runSparrow } = await client()
    const failed = runSparrow('a', OPTIONS)
    await tick()
    FakeWorker.instances[0].reply({ type: 'error', id: 1, message: 'sparrow found no feasible layout.' })
    await expect(failed).rejects.toThrow('sparrow found no feasible layout.')
    // The worker was parked, not dropped, so the next solve reuses it.
    const next = runSparrow('b', OPTIONS)
    await tick()
    expect(FakeWorker.instances).toHaveLength(1)
    expect(FakeWorker.instances[0].sent[1]).toMatchObject({ type: 'run', id: 2, input: 'b' })
    FakeWorker.instances[0].reply({ type: 'done', id: 2, solution: SOLUTION })
    expect(await next).toBe(SOLUTION)
  })

  it('a crashed worker fails only its own solve, and the pool carries on', async () => {
    const { runSparrow } = await client()
    const doomed = runSparrow('a', OPTIONS)
    const survivor = runSparrow('b', OPTIONS)
    await tick()
    FakeWorker.instances[0].crash('sparrow worker crashed.')
    await expect(doomed).rejects.toThrow('sparrow worker crashed.')
    expect(FakeWorker.instances[0].terminated).toBe(true)
    // The other worker is untouched and still answers.
    FakeWorker.instances[1].reply({ type: 'done', id: 2, solution: SOLUTION })
    expect(await survivor).toBe(SOLUTION)
  })

  it('stopSparrow rejects the in-flight solve and the queued one, then starts clean', async () => {
    const { runSparrow, stopSparrow } = await client()
    const first = runSparrow('a', OPTIONS)
    const second = runSparrow('b', OPTIONS)
    const queued = runSparrow('c', OPTIONS)
    await tick()
    stopSparrow()
    // The queued solve has no worker yet, so it has to be rejected too or it hangs forever.
    await expect(first).rejects.toThrow('Sparrow stopped.')
    await expect(second).rejects.toThrow('Sparrow stopped.')
    await expect(queued).rejects.toThrow('Sparrow stopped.')
    expect(FakeWorker.instances.every((worker) => worker.terminated)).toBe(true)
    // The pool is empty again, so the next solve spawns from scratch.
    const after = runSparrow('d', OPTIONS)
    await tick()
    expect(FakeWorker.instances).toHaveLength(3)
    expect(FakeWorker.instances[2].sent[0]).toMatchObject({ type: 'run', id: 4, input: 'd' })
    FakeWorker.instances[2].reply({ type: 'done', id: 4, solution: SOLUTION })
    expect(await after).toBe(SOLUTION)
  })
})

  afterEach(() => vi.unstubAllGlobals())
