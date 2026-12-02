/**
 * L2: solved layouts outlive the worker that computed them (`app/docs/sparrow-speed-plan.md` §4).
 *
 * A layout is a pure function of `(instance JSON, seconds, seed, clearance, preset)` — §13 (2) proved
 * material determinism 14/14 — so a stored entry is only ever read back by an arm that would have
 * solved the same thing. A re-run of an unchanged document costs placement only, and a page reload
 * stops resetting the work, which closes the asymmetry
 * `sparrow-vs-svgnest-comparison-plan.md:38` records ("sparrow has no cache at all").
 *
 * Raw IndexedDB on purpose, in its own database rather than a table in the document DB: this is a
 * disposable cache, so there is no schema version, no migration and nothing to lose. Without
 * IndexedDB (jsdom, a private window, a worker that has none) reads answer null and writes do
 * nothing, which is the same correct-but-slow pass as before L2 existed.
 */
import type { SparrowOptions, SparrowSolution } from './sparrowClient'

const DB_NAME = 'plushify-sparrow'
const STORE = 'solutions'
/** Oldest-first eviction keeps the store near this; a solution is a few hundred KB at most. */
const CAP = 50

/** Bump when a stored key's meaning changes — a wasm rebuild under `sparrow/pkg/` is one. */
export const SPARROW_CACHE_VERSION = 1

type Entry = { solution: SparrowSolution; savedAt: number }

let handle: Promise<IDBDatabase | null> | null = null

const open = (): Promise<IDBDatabase | null> => new Promise((resolve) => {
  if (typeof indexedDB === 'undefined') { resolve(null); return }
  const request = indexedDB.open(DB_NAME, 1)
  request.onupgradeneeded = () => request.result.createObjectStore(STORE)
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => resolve(null)
})

/** One connection for the page: opening per call would leak one per arm per run. */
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

/**
 * cyrb53, a 53-bit non-crypto hash. Synchronous and dependency-free on purpose: `crypto.subtle` is
 * absent over plain HTTP and in a private window, and a cache that throws there is worse than one
 * that misses. 53 bits is ~9e15, so collisions are not a practical concern at any document count a
 * single operator generates.
 */
const hash = (text: string): string => {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ code, 2654435761)
    h2 = Math.imul(h2 ^ code, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

/**
 * The key: the version, then a hash of everything the engine's answer depends on. The instance is
 * hashed rather than stored because it is large (the shipped OBJ is 2.4 MB / 70k lines) and the key
 * is all that is needed to tell two instances apart.
 */
export const sparrowCacheKey = (instance: string, options: SparrowOptions): string =>
  `${SPARROW_CACHE_VERSION}:${hash(instance)}:${options.seconds}:${options.seed}:${options.clearance}:${options.preset}`

export const readSparrowCache = async (key: string): Promise<SparrowSolution | null> =>
  (await run<Entry>('readonly', (store) => store.get(key) as IDBRequest<Entry>))?.solution ?? null

export const writeSparrowCache = async (key: string, solution: SparrowSolution): Promise<void> => {
  await run('readwrite', (store) => store.put({ solution, savedAt: Date.now() } satisfies Entry, key))
  await cap()
}

/**
 * Oldest-first eviction, one cursor pass. The store is disposable, so a rough bound is enough.
 * ponytail: O(n) scan per write past the cap; at CAP = 50 that is 50 reads, and the alternative (a
 * monotonic key prefix) would break "same inputs, same key", which is what makes a re-run hit.
 */
const cap = async (): Promise<void> => {
  const db = await database()
  if (!db) return
  const count = await new Promise<number>((resolve) => {
    const request = db.transaction(STORE, 'readonly').objectStore(STORE).count()
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => resolve(0)
  })
  if (count <= CAP) return
  const oldest = await new Promise<string | null>((resolve) => {
    let key: string | null = null
    let savedAt = Infinity
    const cursor = db.transaction(STORE, 'readonly').objectStore(STORE).openCursor()
    cursor.onsuccess = () => {
      const entry = cursor.result
      if (!entry) return resolve(key)
      if ((entry.value as Entry).savedAt < savedAt) { savedAt = (entry.value as Entry).savedAt; key = entry.key as string }
      entry.continue()
    }
    cursor.onerror = () => resolve(null)
  })
  if (!oldest) return
  await new Promise<void>((resolve) => {
    const request = db.transaction(STORE, 'readwrite').objectStore(STORE).delete(oldest)
    request.onsuccess = () => resolve()
    request.onerror = () => resolve()
  })
}

/**
 * Drops every stored layout, so the next run pays for them again. The button's "start cold" path:
 * clearing the store (rather than enumerating keys) is one transaction, and the connection stays
 * open for the run that follows. Without IndexedDB there is nothing to clear.
 */
export const clearSparrowCache = async (): Promise<void> => {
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

