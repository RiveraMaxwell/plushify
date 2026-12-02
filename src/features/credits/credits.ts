/**
 * The credits page's data: `public/credits/credits.json`, the same static file the site ships.
 * `/credits` only reads it — the editor that writes it is the standalone `credits-editor/` tool
 * outside this app. Everything here is a guard for a file that is meant to be hand-edited, so one
 * bad field can never blank the page.
 */

export type CreditsLink = { label: string; href: string }
export type CreditsSection = { image?: string; license?: string; licenseUrl?: string; heading: string; text: string; links?: CreditsLink[] }
export type CreditsData = { title: string; sections: CreditsSection[] }

export const CREDITS_JSON_URL = '/credits/credits.json'

const text = (value: unknown): string => (typeof value === 'string' ? value : '')

/** Only http(s) URLs reach an `href`: credits.json is hand-edited, and `javascript:` is a page takeover. */
const safeHref = (value: unknown): string => {
  const href = text(value).trim()
  return /^https?:\/\/\S+$/i.test(href) ? href : ''
}

/** Unknown shapes become empty fields; sections with nothing in them are dropped. */
export function parseCredits(json: unknown): CreditsData {
  const root = (json ?? {}) as Record<string, unknown>
  const sections = Array.isArray(root.sections) ? root.sections : []
  return {
    title: text(root.title),
    sections: sections.flatMap((entry) => {
      if (!entry || typeof entry !== 'object') return []
      const section = entry as Record<string, unknown>
      const image = text(section.image)
      const license = text(section.license).trim()
      const licenseUrl = safeHref(section.licenseUrl)
      const heading = text(section.heading)
      const body = text(section.text)
      // A link without a usable href is not a link — the row is dropped rather than rendered dead.
      const links = (Array.isArray(section.links) ? section.links : []).flatMap((link) => {
        const { label, href } = (link ?? {}) as Record<string, unknown>
        const safe = safeHref(href)
        return safe ? [{ label: text(label), href: safe }] : []
      })
      if (!image && !heading && !body) return []
      return [{ ...(image ? { image } : {}), ...(license ? { license, ...(licenseUrl ? { licenseUrl } : {}) } : {}), heading, text: body, ...(links.length ? { links } : {}) }]
    }),
  }
}
