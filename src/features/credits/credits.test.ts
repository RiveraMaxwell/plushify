import { describe, expect, it } from 'vitest'
import { parseCredits } from './credits'

describe('parseCredits', () => {
  it('reads the shipped file', () => {
    const data = parseCredits({ title: 'Credits', sections: [{ image: '/credits/a.png', heading: 'Model', text: '<strong>Base</strong>', links: [{ label: 'CC-BY', href: 'https://x' }] }] })
    expect(data.sections[0]).toEqual({ image: '/credits/a.png', heading: 'Model', text: '<strong>Base</strong>', links: [{ label: 'CC-BY', href: 'https://x' }] })
  })
  it('survives junk instead of blanking the page', () => {
    expect(parseCredits({ sections: 'nope' })).toEqual({ title: '', sections: [] })
    expect(parseCredits(null)).toEqual({ title: '', sections: [] })
  })
  it('drops empty sections and href-less links', () => {
    const data = parseCredits({ sections: [{}, { heading: 'Kept', links: [{ label: 'no href' }, { href: 'https://x' }] }] })
    expect(data.sections).toEqual([{ heading: 'Kept', text: '', links: [{ label: '', href: 'https://x' }] }])
  })
  it('keeps a licence chip, and an empty one drops the chip', () => {
    const data = parseCredits({ sections: [{ heading: 'CC', license: '  CC-BY 3.0 ', text: '' }, { heading: 'None', license: '   ', text: '' }, { heading: 'Wrong', license: 7, text: '' }] })
    expect(data.sections.map((section) => section.license)).toEqual(['CC-BY 3.0', undefined, undefined])
  })
  it('links a licence chip only when it has a URL, and drops a URL without a label', () => {
    const data = parseCredits({ sections: [
      { heading: 'A', text: '', license: 'CC-BY 3.0', licenseUrl: 'https://creativecommons.org/licenses/by/3.0/' },
      { heading: 'B', text: '', license: 'CC-BY 3.0' },
      { heading: 'C', text: '', licenseUrl: 'https://creativecommons.org/' },
    ] })
    expect(data.sections.map((section) => section.licenseUrl)).toEqual(['https://creativecommons.org/licenses/by/3.0/', undefined, undefined])
  })
  it('refuses an href that is not http(s)', () => {
    const data = parseCredits({ sections: [{ heading: 'Evil', text: '', license: 'CC', licenseUrl: 'javascript:alert(1)', links: [{ label: 'x', href: 'javascript:alert(1)' }] }] })
    expect(data.sections[0].licenseUrl).toBeUndefined()
    expect(data.sections[0].links).toBeUndefined()
  })
})
