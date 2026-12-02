/**
 * L3 + L4 (`app/docs/svgnest-speed-report.md` §3.3/§3.4) at fixture scale, in Node.
 *
 * Node has neither `Worker` nor IndexedDB, so this drives the pool's *orchestration* with an
 * in-process pair worker (the same `svgNestComputeKeys` `pairWorker.ts` runs) and a Map standing in
 * for L4's store — the same `read`/`write`/`pairOnly` seam `svgnestClient.ts` injects. What it checks
 * is what the pool is for: a pooled pass is the serial pass, pair for pair, and a stored cache is
 * reusable. Wall clock and the real transport are `/lab2`'s job.
 *
 * The "warm" column is what L4 buys: the pooled pass's merged cache handed straight back to a serial
 * pass — what a page reload or the yard ladder's next height gets from IndexedDB in the browser. The
 * last column is the whole second pass, reading the store instead of spawning a worker at all.
 */
import { readFileSync } from 'node:fs'
import { parseProjectData } from '../app/src/persistence/riverifyArchive'
import { toProductionDocument } from '../app/src/features/lab/runLab'
import { BOLT_CM, fabricInstances, toPiece2D } from '../app/src/features/lab/pieces'
import { SIZE_GAP_CM, SIZE_MARGIN_CM } from '../app/src/features/lab/arms'
import { nestWithSvgNest, ORDERING_NAMES, svgNestComputeKeys, type NestOptions } from '../app/src/features/lab/svgnest/engine'
import { nestPooled, type PairReply, type PairRequest } from '../app/src/features/lab/svgnest/pool'
import { pairOnly } from '../app/src/features/lab/svgnest/persist'
import { YARD_CM } from '../app/src/features/size/sizeMath'
import type { Point } from '../app/src/features/lab/svgnest/core'
import type { Piece2D } from '../app/src/features/lab/types'

// The vendored core attaches itself to `window`/`self`; jsdom provides one in the tests, Node needs it.
;(globalThis as unknown as Record<string, unknown>).self = globalThis

/** Fitted yard heights from `_scratch/ladder-cost.ts`, so the bin is fixed and the numbers comparable. */
const FITTED: Record<string, number> = { grovyle: 2, miltank: 5 }
const WORKERS = 6
const usable = BOLT_CM - SIZE_MARGIN_CM * 2
const s = (ms: number) => `${(ms / 1000).toFixed(2)}s`

/** One request, one reply, computed here instead of in a worker: the protocol without a thread. */
const inProcess = (workers: Worker[]) => (): Worker => {
  const worker = {
    onmessage: null as ((event: MessageEvent<PairReply>) => void) | null,
    onerror: null as ((event: ErrorEvent) => void) | null,
    terminate: () => {},
    postMessage: (request: PairRequest) => {
      const cache: Record<string, Point[][]> = {}
      try {
        const computed = svgNestComputeKeys(request.pieces, request.options, request.keys, cache)
        queueMicrotask(() => worker.onmessage?.({ data: { type: 'nfp', id: request.id, cache, computed } } as MessageEvent<PairReply>))
      } catch (reason) {
        console.error(`pair slice ${request.id} threw:`, reason instanceof Error ? reason.stack : reason)
        throw reason
      }
    },
  }
  workers.push(worker as unknown as Worker)
  return worker as unknown as Worker
}

async function load(name: string): Promise<Piece2D[]> {
  const { project } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
  const document = toProductionDocument(project)!
  return toPiece2D(fabricInstances(document, document.materialPlan.fabrics[0].id)).polygons
}

/** Node's stand-in for L4's IndexedDB: the same read/write/pairOnly seam the client injects. */
const store = new Map<string, Record<string, Point[][]>>()
const disk = {
  read: async (key: string) => store.get(key) ?? null,
  write: async (key: string, cache: Record<string, Point[][]>) => { store.set(key, cache) },
  pairOnly,
}

/** A pooled pass and a plain one, then the pooled cache handed back to a plain one (the L4 case). */
async function compare(name: string, pieces: Piece2D[], net: number, orderings: string[]): Promise<string> {
  const options: NestOptions = { binWidth: usable, binHeight: net, gap: SIZE_GAP_CM, orderings: orderings as NestOptions['orderings'], dedupeShapes: true, cacheKey: `${name}:${orderings.length}`, persist: true }
  let started = performance.now()
  const serial = nestWithSvgNest(pieces, options)
  const serialMs = performance.now() - started
  const roster: Worker[] = []
  let merged: Record<string, Point[][]> = {}
  started = performance.now()
  const pooled = await nestPooled(pieces, options, {
    place: (p, o, seed) => { merged = seed; return Promise.resolve(nestWithSvgNest(p, { ...o, seedCache: seed })) },
    ...disk,
  }, { spawn: inProcess(roster) })
  const poolMs = performance.now() - started
  // What L4 stores, handed back: the browser reads this from IndexedDB, the probe passes it directly.
  started = performance.now()
  const warm = nestWithSvgNest(pieces, { ...options, seedCache: merged })
  const warmMs = performance.now() - started
  // The same pass again, this time taking its pairs from the store rather than from the last pool run.
  const reread = await nestPooled(pieces, options, {
    place: (p, o, seed) => Promise.resolve(nestWithSvgNest(p, { ...o, seedCache: seed })),
    ...disk,
  }, { spawn: inProcess([]) })
  const rereadMs = performance.now() - started

  const same = JSON.stringify(pooled.result.placements) === JSON.stringify(serial.placements)
  const warmSame = JSON.stringify(warm.placements) === JSON.stringify(serial.placements)
  const rereadSame = JSON.stringify(reread.result.placements) === JSON.stringify(serial.placements)
  console.log(`${name.padEnd(10)} ${String(orderings.length).padStart(2)} orders ${String(pieces.length).padStart(3)} pcs  ${String(pooled.pool.pairs).padStart(4)} pairs  pool ${String(pooled.pool.computed).padStart(4)} computed / ${pooled.pool.failed} failed in ${roster.length}w (of ${s(pooled.pool.ms)})  serial ${String(serial.nfpCount).padStart(4)} NFPs ${s(serialMs)} / pooled ${s(poolMs)} / warm ${String(warm.nfpCount).padStart(3)} NFPs ${s(warmMs)}  cached=${Object.keys(merged).length}  same=${same && warmSame && rereadSame}`)
  if (!same) throw new Error(`${name}: the pooled pass did not reproduce the serial placements`)
  if (!warmSame) throw new Error(`${name}: the seeded pass did not reproduce the serial placements`)
  if (!rereadSame) throw new Error(`${name}: the stored pairs did not reproduce the serial placements`)
  // L4's whole point: the second pass reads the store instead of paying for a worker.
  if (reread.pool.fromDisk !== reread.pool.pairs) throw new Error(`${name}: a stored cache only covered ${reread.pool.fromDisk} of ${reread.pool.pairs} pairs`)
  if (reread.pool.computed !== 0) throw new Error(`${name}: a stored cache still computed ${reread.pool.computed} pairs`)
  // A warm cache leaves the bin NFPs only — one per distinct shape, since dedupe collapses those too.
  if (warm.nfpCount > pieces.length) throw new Error(`${name}: a warm cache still computed ${warm.nfpCount} NFPs for ${pieces.length} pieces`)
  return `${name}: ${pooled.pool.computed} pairs over ${roster.length} workers, placements identical, warm cache = ${warm.nfpCount} bin NFPs, second pass ${reread.pool.fromDisk} from disk in ${s(rereadMs)}`
}

const names = Object.keys(FITTED)
console.log('=== L3 + L4 at fixture scale, in process (Node has no `Worker` and no IndexedDB)')
console.log('=== pairs = the pool\'s work list; computed = what its workers paid for (shape dedupe, per slice)')
console.log('=== the pool\'s seconds are NOT a speed signal here: the "workers" run in this thread, one after another')
const facts: string[] = []
for (const name of names) {
  const pieces = await load(name)
  const net = FITTED[name] * YARD_CM - SIZE_MARGIN_CM * 2
  facts.push(await compare(name, pieces, net, [...ORDERING_NAMES]))
}
console.log('\n=== OK')
for (const fact of facts) console.log(`- ${fact}`)
