/**
 * Telegram Bot API driver.
 *
 * Two things make this cheap: `sendDocument` with a `file_id` string re-publishes an existing object
 * without uploading its bytes again (restore, and the file→backup move), and forum topics let one
 * channel act as a filing cabinet instead of four channels.
 *
 * Every call is best-effort upstream: one retry on 429, no retry on 4xx.
 */
import { fail } from './errors.ts'
import type { ObjectStore, Stored, VaultTopic } from './store.ts'

const DEFAULT_API = 'https://api.telegram.org'
const REQUEST_TIMEOUT_MS = 120_000
const CAPTION_LIMIT = 900
const TEXT_LIMIT = 3_800

/** Topic ids are the topic's opening message id; unset means the channel's General topic. */
const TOPIC_ENV: Record<VaultTopic, string> = {
  file: 'TELEGRAM_TOPIC_FILE',
  thumb: 'TELEGRAM_TOPIC_THUMB',
  backup: 'TELEGRAM_TOPIC_BACKUP',
  log: 'TELEGRAM_TOPIC_LOG',
  debug: 'TELEGRAM_TOPIC_DEBUG',
}

interface Sent {
  fileId: string
  messageId: number
  topic: VaultTopic
  /** Kept so `move` can re-post the same table into `backup` without the server sending it again. */
  caption: string
}

export function telegramConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID)
}

export function topicId(topic: VaultTopic): number | undefined {
  const value = process.env[TOPIC_ENV[topic]]?.trim()
  return value && /^\d+$/.test(value) ? Number(value) : undefined
}

export class TelegramStore implements ObjectStore {
  readonly mode = 'telegram' as const
  /** key → the message that currently holds its bytes, and which topic it sits in. */
  private readonly refs = new Map<string, Sent>()

  async put(key: string, bytes: Uint8Array, topic: VaultTopic = 'file', caption?: string): Promise<Stored> {
    const form = this.form(key, topic, caption)
    // The `thumb` topic carries preview PNGs: post them as photos so the vault stays browsable.
    if (topic === 'thumb') form.set('photo', new Blob([bytes], { type: 'image/png' }), 'preview.png')
    else form.set('document', new Blob([bytes], { type: 'application/vnd.riverify.project' }), filename(key))
    return this.send(key, form, topic, caption ?? key)
  }

  async putRef(key: string, ref: string, topic: VaultTopic = 'file', caption?: string): Promise<Stored> {
    const form = this.form(key, topic, caption)
    form.set('document', ref)
    return this.send(key, form, topic, caption ?? key)
  }

  /** Re-files an object: post the same file_id into the new topic, then delete the old message. */
  async move(key: string, topic: VaultTopic): Promise<void> {
    const current = this.refs.get(key)
    if (!current || current.topic === topic) return
    const form = this.form(key, topic, current.caption)
    form.set('document', current.fileId)
    const moved = await this.deliver(key, form, topic, current.caption)
    this.refs.set(key, moved)
    await call('deleteMessage', { chat_id: chatId(), message_id: current.messageId }, 10_000).catch(() => undefined)
  }

  async get(key: string): Promise<Uint8Array> {
    const stored = this.refs.get(key)
    if (!stored) fail('not_found', `The stored object ${key} does not exist.`)
    const file = await call<{ file_path?: string }>('getFile', { file_id: stored.fileId }, 20_000)
    if (!file.file_path) fail('upstream', 'Telegram did not return a download path.')
    const response = await request(`${apiBase()}/file/bot${token()}/${file.file_path}`, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
    if (!response.ok) fail('upstream', `Telegram download failed with ${response.status}.`)
    return new Uint8Array(await response.arrayBuffer())
  }

  async remove(keys: string[]): Promise<void> {
    for (const key of keys) {
      const stored = this.refs.get(key)
      if (!stored) continue
      this.refs.delete(key)
      // Deleting an already-gone message is success, not an error.
      await call('deleteMessage', { chat_id: chatId(), message_id: stored.messageId }, 10_000).catch(() => undefined)
    }
  }

  async list(): Promise<string[]> {
    return [...this.refs.keys()]
  }

  private form(key: string, topic: VaultTopic, caption?: string): FormData {
    const form = new FormData()
    form.set('chat_id', chatId())
    // HTML so the server can post the save's table as a monospace block.
    form.set('parse_mode', 'HTML')
    // The fallback caption is the storage key, which the server mints from base32 only: no escaping.
    form.set('caption', (caption ?? key).slice(0, CAPTION_LIMIT))
    const thread = topicId(topic)
    if (thread !== undefined) form.set('message_thread_id', String(thread))
    return form
  }

  private async send(key: string, form: FormData, topic: VaultTopic, caption: string): Promise<Stored> {
    const sent = await this.deliver(key, form, topic, caption)
    this.refs.set(key, sent)
    return { ref: sent.fileId }
  }

  private async deliver(key: string, form: FormData, topic: VaultTopic, caption: string): Promise<Sent> {
    const photo = form.has('photo')
    const result = await upload(photo ? 'sendPhoto' : 'sendDocument', form) as {
      message_id?: number
      document?: { file_id?: string }
      photo?: Array<{ file_id?: string }>
    }
    // sendPhoto returns every rendered size; the last one is the largest.
    const fileId = photo ? result.photo?.at(-1)?.file_id : result.document?.file_id
    if (!fileId || typeof result.message_id !== 'number') fail('upstream', 'Telegram accepted the upload without returning a file_id.')
    return { fileId, messageId: result.message_id, topic, caption }
  }
}
/**
 * Posts a text note to the log or debug topic. Never throws: bookkeeping must not fail a save.
 * Callers use `void notify(...)`.
 */
export async function notify(topic: 'log' | 'debug', text: string): Promise<void> {
  if (!telegramConfigured()) return
  const body: Record<string, unknown> = { chat_id: chatId(), text: text.slice(0, TEXT_LIMIT), disable_web_page_preview: true }
  const thread = topicId(topic)
  if (thread !== undefined) body.message_thread_id = thread
  if (topic === 'debug') body.disable_notification = true
  try { await call('sendMessage', body, 20_000) } catch { /* swallow: the journal already has it */ }
}

function token(): string {
  const value = process.env.TELEGRAM_BOT_TOKEN
  if (!value) fail('internal', 'TELEGRAM_BOT_TOKEN is not configured.')
  return value
}

function chatId(): string {
  const value = process.env.TELEGRAM_CHAT_ID
  if (!value) fail('internal', 'TELEGRAM_CHAT_ID is not configured.')
  return value
}

function apiBase(): string {
  return (process.env.TELEGRAM_API_BASE ?? DEFAULT_API).replace(/\/+$/, '')
}

function filename(key: string): string {
  return `${key.replace(/[^a-z0-9._-]+/gi, '-')}.riverify`
}

async function upload(method: string, form: FormData): Promise<unknown> {
  return attempt(async () => {
    const response = await request(`${apiBase()}/bot${token()}/${method}`, { method: 'POST', body: form, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
    return unwrap(method, response)
  })
}

async function call<T>(method: string, body: Record<string, unknown>, timeoutMs: number): Promise<T> {
  return attempt(async () => {
    const response = await request(`${apiBase()}/bot${token()}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    })
    return unwrap(method, response) as T
  })
}

async function request(url: string, init: RequestInit): Promise<Response> {
  try { return await fetch(url, init) } catch (reason) {
    fail('upstream', `Telegram is unreachable: ${reason instanceof Error ? reason.message : String(reason)}`)
  }
}

async function unwrap(method: string, response: Response): Promise<unknown> {
  const payload = (await response.json().catch(() => undefined)) as { ok?: boolean; result?: unknown; description?: string; parameters?: { retry_after?: number } } | undefined
  if (response.ok && payload?.ok) return payload.result
  if (response.status === 429) fail('upstream', `Telegram is throttling ${method}; retry in ${payload?.parameters?.retry_after ?? 5}s.`)
  if (response.status >= 500) fail('upstream', `Telegram ${method} failed with ${response.status}.`)
  fail('upstream', payload?.description ?? `Telegram ${method} rejected the request with ${response.status}.`)
}

/** One retry when Telegram asks to slow down; everything else surfaces as `upstream`. */
async function attempt<T>(work: () => Promise<T>): Promise<T> {
  try { return await work() } catch (reason) {
    const retryable = reason instanceof Error && /throttling|retry in/iu.test(reason.message)
    if (!retryable) throw reason
    await new Promise((resolve) => setTimeout(resolve, 5_000))
    return work()
  }
}

