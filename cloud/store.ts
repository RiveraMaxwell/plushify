/**
 * Storage boundary (design §6.6): no interface hierarchy, one implementation per platform.
 * `ref` is opaque to the server: a Telegram file_id, or the key itself in memory mode.
 * `topic` organises the vault channel into forums: current saves in `file`, superseded versions in
 * `backup`. Only the Telegram driver acts on it.
 */
import { fail } from './errors.ts'

export type VaultTopic = 'file' | 'thumb' | 'backup' | 'log' | 'debug'

export interface Stored {
  ref: string
}

export interface ObjectStore {
  readonly mode: 'memory' | 'telegram'
  /**
   * `caption` is what the vault message shows next to the bytes. The Telegram driver posts it as the
   * media caption and keeps it for `move`, so a version re-filed into `backup` keeps its table.
   */
  put(key: string, bytes: Uint8Array, topic?: VaultTopic, caption?: string): Promise<Stored>
  /** Re-publish an existing object without moving its bytes (design §6.4 restore/dedupe). */
  putRef(key: string, ref: string, topic?: VaultTopic, caption?: string): Promise<Stored>
  /** Re-file an object under another topic without re-uploading it. */
  move(key: string, topic: VaultTopic): Promise<void>
  get(key: string): Promise<Uint8Array>
  remove(keys: string[]): Promise<void>
  list(): Promise<string[]>
}

export class MemoryStore implements ObjectStore {
  readonly mode = 'memory' as const
  private readonly objects = new Map<string, Uint8Array>()

  async put(key: string, bytes: Uint8Array): Promise<Stored> {
    this.objects.set(key, bytes)
    return { ref: key }
  }

  async putRef(key: string, ref: string): Promise<Stored> {
    const bytes = this.objects.get(ref)
    if (!bytes) fail('upstream', `The stored object ${ref} is gone.`)
    this.objects.set(key, bytes)
    return { ref: key }
  }

  async move(): Promise<void> {
    // Nothing to file: memory storage has no topics.
  }

  async get(key: string): Promise<Uint8Array> {
    const bytes = this.objects.get(key)
    if (!bytes) fail('not_found', `The stored object ${key} does not exist.`)
    return bytes
  }

  async remove(keys: string[]): Promise<void> {
    for (const key of keys) this.objects.delete(key)
  }

  async list(): Promise<string[]> {
    return [...this.objects.keys()]
  }
}
