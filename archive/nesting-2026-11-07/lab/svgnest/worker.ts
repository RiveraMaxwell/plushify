/** One SVGnest pass per message; the worker is kept alive so the NFP cache survives runs. */
import { nestWithSvgNest, type NestOptions } from './engine'
import type { Point } from './core'
import type { Piece2D } from '../types'

export type SvgNestRequest =
  | { type: 'run'; id: number; pieces: Piece2D[]; options: Omit<NestOptions, 'onProgress'> }
  /** §3.3: placement only — the pair half arrived as `seed` from `pool.ts`'s workers. */
  | { type: 'place'; id: number; pieces: Piece2D[]; options: Omit<NestOptions, 'onProgress'>; seed: Record<string, Point[][]> }

self.onmessage = (event: MessageEvent<SvgNestRequest>) => {
  const { id, pieces, options } = event.data
  try {
    const seedCache = event.data.type === 'place' ? event.data.seed : undefined
    const result = nestWithSvgNest(pieces, { ...options, seedCache, onProgress: (nfpCount) => self.postMessage({ type: 'progress', id, nfpCount }) })
    self.postMessage({ type: 'done', id, result })
  } catch (reason) {
    self.postMessage({ type: 'error', id, message: reason instanceof Error ? reason.message : 'SVGnest could not finish.' })
  }
}
