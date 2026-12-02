/**
 * L4: pair NFPs outlive the worker that computed them (`app/docs/svgnest-speed-report.md` §3.4).
 *
 * A pair depends on the piece geometry, the gap and the simplify tolerance and on nothing else — not
 * the bin, not the yard height, not the order or the gravity — so `nfpCacheKey` (the engine's format,
 * version included) is the whole key, and a stored entry is only ever read back by a pass that would
 * have computed the same values. Second run of a document costs placement only, a page reload stops
 * resetting the work, and the yard ladder's extra attempts stop paying for pairs they already have.
 *
 * Raw IndexedDB on purpose: this is a disposable cache, so it gets its own database instead of a table
 * in the document DB (`persistence/database.ts`) — no schema version, no migration, nothing to lose.
 * Without IndexedDB (jsdom, a private window, a worker that has none) reads answer null and writes do
 * nothing, which is the same correct-but-slow pass as before L4 existed.
 */
import type { Point } from './core'
import { isPairKey } from './engine'

const DB_NAME = 'plushify-nfp'
const STORE = 'pairs'

let handle: Promise<IDBDatabase | null> | null = null

const open = (): Promise<IDBDatabase | null> => new Promise((resolve) => {
  if (typeof indexedDB === 'undefined') { resolve(null); return }
  const request = indexedDB.open(DB_NAME, 1)
  request.onupgradeneeded = () => request.result.createObjectStore(STORE)
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => resolve(null)
})

/** One connection for the page: opening per call would leak one per attempt of the yard ladder. */
const database = (): Promise<IDBDatabase | null> => handle ?? (handle = open())

async function run<T>(mode: IDBTransactionMode, request: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  const db = await database()
  if (!db) return null
  return new Promise((resolve) => {
    try {
      const pending = request(db.transaction(STORE, mode).objectStore(STORE))
      pending.onsuccess = () => resolve(pending.result)
      pending.onerror = () => resolve(null)
    } catch { resolve(null) }
  })
}

export const readPairCache = async (key: string): Promise<Record<string, Point[][]> | null> =>
  (await run<Record<string, Point[][]>>('readonly', (store) => store.get(key) as IDBRequest<Record<string, Point[][]>>)) ?? null

export const writePairCache = (key: string, cache: Record<string, Point[][]>): Promise<void> =>
  run('readwrite', (store) => store.put(cache, key)).then(() => undefined)

/** Bin NFPs are one bin height's, so they are dropped before anything leaves the pass that ran it. */
export const pairOnly = (cache: Record<string, Point[][]>): Record<string, Point[][]> =>
  Object.fromEntries(Object.entries(cache).filter(([serialized]) => isPairKey(serialized)))

/**
 * Drops every stored pair, so the next run pays for them again. The button's "start cold" path:
 * clearing the store (rather than enumerating keys) is one transaction, and the connection stays
 * open for the run that follows. Without IndexedDB there is nothing to clear.
 */
export const clearPairCache = async (): Promise<void> => {
  const db = await database()
  if (!db) return
  await new Promise<void>((resolve) => {
    try {
      const request = db.transaction(STORE, 'readwrite').objectStore(STORE).clear()
      request.onsuccess = () => resolve()
      request.onerror = () => resolve()
    } catch { resolve() }
  })
}
