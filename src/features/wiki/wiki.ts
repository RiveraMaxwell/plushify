/**
 * The wiki page's data: `public/wiki/wiki.json`, the same static file the site ships.
 * `/wiki` only reads it — the editor that writes it is the standalone `wiki-editor/` tool
 * outside this app. Everything here is a guard for a file that is meant to be hand-edited, so one
 * bad field can never blank the page.
 */

export type WikiLink = { label: string; href: string }
export type WikiStep = { title: string; text: string }

export type WikiBlock =
  | { type: 'text'; text: string }
  | { type: 'heading'; text: string }
  | { type: 'steps'; items: WikiStep[] }
  | { type: 'note'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'image'; src: string; caption: string; width: string; align: 'left' | 'center' | 'right' }
  | { type: 'links'; links: WikiLink[] }
  | { type: 'divider' }

export type WikiPage = { id: string; title: string; group: string; summary: string; blocks: WikiBlock[] }
export type WikiData = { title: string; pages: WikiPage[] }

export const WIKI_JSON_URL = '/wiki/wiki.json'

const text = (value: unknown): string => (typeof value === 'string' ? value : '')

/** Only http(s) URLs reach an `href`: wiki.json is hand-edited, and `javascript:` is a page takeover. */
const safeHref = (value: unknown): string => {
  const href = text(value).trim()
  return /^https?:\/\/\S+$/i.test(href) ? href : ''
}

/** Images ship beside wiki.json in `public/wiki/`, so only same-folder paths are kept. */
const safeSrc = (value: unknown): string => {
  const src = text(value).trim()
  return /^\/wiki\/[\w.-]+$/i.test(src) ? src : ''
}

/** Width is a hand-typed string: a bare number means px, anything unusable means full width. */
const safeWidth = (value: unknown): string => {
  const raw = text(value).trim()
  if (/^[1-9]\d{0,3}$/.test(raw)) return `${raw}px`
  return /^[1-9]\d{0,3}(px|%)$/.test(raw) ? raw : ''
}

const parseLinks = (value: unknown): WikiLink[] =>
  (Array.isArray(value) ? value : []).flatMap((entry) => {
    const { label, href } = (entry ?? {}) as Record<string, unknown>
    const safe = safeHref(href)
    return safe ? [{ label: text(label), href: safe }] : []
  })

const parseSteps = (value: unknown): WikiStep[] =>
  (Array.isArray(value) ? value : []).flatMap((entry) => {
    const step = (entry ?? {}) as Record<string, unknown>
    const title = text(step.title), body = text(step.text)
    return title || body ? [{ title, text: body }] : []
  })

/** Unknown shapes become nothing at all: a block with no usable content is dropped, not rendered empty. */
const parseBlock = (entry: unknown): WikiBlock[] => {
  if (!entry || typeof entry !== 'object') return []
  const block = entry as Record<string, unknown>
  switch (block.type) {
    case 'text': { const body = text(block.text); return body ? [{ type: 'text', text: body }] : [] }
    case 'heading': { const body = text(block.text); return body ? [{ type: 'heading', text: body }] : [] }
    case 'note': { const body = text(block.text); return body ? [{ type: 'note', text: body }] : [] }
    case 'steps': { const items = parseSteps(block.items); return items.length ? [{ type: 'steps', items }] : [] }
    case 'list': {
      const items = (Array.isArray(block.items) ? block.items : []).flatMap((item) => { const value = text(item); return value ? [value] : [] })
      return items.length ? [{ type: 'list', items }] : []
    }
    case 'image': { const src = safeSrc(block.src); return src ? [{ type: 'image', src, caption: text(block.caption), width: safeWidth(block.width), align: block.align === 'left' || block.align === 'right' ? block.align : 'center' }] : [] }
    case 'links': { const links = parseLinks(block.links); return links.length ? [{ type: 'links', links }] : [] }
    case 'divider': return [{ type: 'divider' }]
    default: return []
  }
}

export function parseWiki(json: unknown): WikiData {
  const root = (json ?? {}) as Record<string, unknown>
  const pages = Array.isArray(root.pages) ? root.pages : []
  const seen = new Set<string>()
  return {
    title: text(root.title),
    pages: pages.flatMap((entry) => {
      if (!entry || typeof entry !== 'object') return []
      const page = entry as Record<string, unknown>
      const id = text(page.id).trim()
      const title = text(page.title)
      const blocks = (Array.isArray(page.blocks) ? page.blocks : []).flatMap(parseBlock)
      // A page without an id, a title, or any block is not a page; a repeated id would break deep links.
      if (!id || !title || !blocks.length || seen.has(id)) return []
      seen.add(id)
      return [{ id, title, group: text(page.group), summary: text(page.summary), blocks }]
    }),
  }
}
