/** One slice of a pool's pair list (§3.3): `pool.ts` splits the keys and merges what comes back. */
import { svgNestComputeKeys } from './engine'
import type { Point } from './core'
import type { PairReply, PairRequest } from './pool'

self.onmessage = (event: MessageEvent<PairRequest>) => {
  const { id, pieces, options, keys } = event.data
  try {
    const cache: Record<string, Point[][]> = {}
    const computed = svgNestComputeKeys(pieces, options, keys, cache)
    self.postMessage({ type: 'nfp', id, cache, computed } satisfies PairReply)
  } catch (reason) {
    self.postMessage({ type: 'error', id, message: reason instanceof Error ? reason.message : 'SVGnest pairs could not finish.' } satisfies PairReply)
  }
}
