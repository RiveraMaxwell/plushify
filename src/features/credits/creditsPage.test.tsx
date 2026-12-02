/** The viewer's licence chip and the image frame, both through the real stylesheet. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MemoryRouter } from 'react-router-dom'
import App from '../../App'

// Vitest stubs `App.css?raw` to an empty string, so the sheet is read off disk (vitest runs from the
// app root) the same way sampleProject.test.ts reads its asset.
const appCss = readFileSync(join(process.cwd(), 'src', 'App.css'), 'utf8')

describe('credits page', () => {
  // The real sheet goes in the document for the whole test and comes out again: jsdom then reports
  // the declarations that actually won the cascade, which is how the chip colour and the image frame
  // are checked. Parsing 859 rules once keeps the test inside its timeout.
  let sheet: HTMLStyleElement
  beforeEach(() => {
    sheet = document.createElement('style')
    sheet.textContent = appCss.replace(/@import[^;]+;/g, '')
    document.head.append(sheet)
  })
  afterEach(() => { sheet.remove(); cleanup(); vi.unstubAllGlobals() })

  it('links a licence chip, leaves it inert without a URL, and shows no chip without a label', async () => {
    const sections = [
      { image: '/credits/a.png', license: 'CC-BY 3.0', licenseUrl: 'https://creativecommons.org/licenses/by/3.0/', heading: 'Model', text: 'by someone' },
      { heading: 'Text only', text: 'no licence URL', license: 'CC-BY 4.0' },
      { heading: 'Studio', text: 'no licence here' },
      { heading: 'Evil', text: 'a script is not a licence link', license: 'CC', licenseUrl: 'javascript:alert(1)' },
    ]
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ title: 'Credits', sections }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    render(<MemoryRouter initialEntries={['/credits']}><App /></MemoryRouter>)

    // No eyebrow above the title, and no "back" link under the sections — the header carries that.
    expect(document.querySelector('.eyebrow')).toBeNull()
    expect(document.querySelector('.back')).toBeNull()

    const chip = await screen.findByRole('link', { name: 'CC-BY 3.0' })
    expect(chip).toHaveAttribute('href', 'https://creativecommons.org/licenses/by/3.0/')
    expect(chip.closest('.credits-section')).toContainElement(screen.getByText('Model'))
    expect(getComputedStyle(chip).color).toBe('rgb(17, 22, 20)')

    // The image frame is a fixed square and the whole image fits inside it — no cropping of a
    // non-square image, which is what `cover` used to do here.
    const thumb = getComputedStyle(document.querySelector('.credits-thumb')!)
    expect([thumb.objectFit, thumb.width, thumb.height]).toEqual(['contain', '160px', '160px'])

    // A licence URL that is not http(s) never reaches the href, so the chip stays plain text.
    expect(screen.getByText('CC-BY 4.0').tagName).toBe('SPAN')
    expect(screen.getByText('CC').tagName).toBe('SPAN')
    expect(document.querySelectorAll('.credits-license')).toHaveLength(3)
    expect(screen.getByText('Studio').closest('.credits-section')!.querySelector('.credits-license')).toBeNull()
  })
})
