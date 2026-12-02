/** The viewer's sidebar, steps, and note, through the real stylesheet. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MemoryRouter } from 'react-router-dom'
import App from '../../App'

// Vitest stubs `App.css?raw` to an empty string, so the sheet is read off disk (vitest runs from the
// app root) the same way creditsPage.test.tsx does.
const appCss = readFileSync(join(process.cwd(), 'src', 'App.css'), 'utf8')

describe('wiki page', () => {
  let sheet: HTMLStyleElement
  beforeEach(() => {
    sheet = document.createElement('style')
    sheet.textContent = appCss.replace(/@import[^;]+;/g, '')
    document.head.append(sheet)
  })
  afterEach(() => { sheet.remove(); cleanup(); vi.unstubAllGlobals() })

  it('renders the active page blocks and marks its sidebar link', async () => {
    const wiki = {
      title: 'Riverify Wiki',
      pages: [
        { id: 'cutter', title: 'Cutter', group: 'Cut', summary: 'Cut the mesh.', blocks: [
          { type: 'text', text: 'Draw edges.' },
          { type: 'steps', items: [{ title: 'Pick', text: 'Click an edge.' }] },
          { type: 'note', text: 'Esc cancels.' },
          { type: 'image', src: '/wiki/shot.png', caption: 'The rail', width: '320px', align: 'left' },
        ] },
        { id: 'print', title: 'Print', group: 'Print', summary: 'Print it.', blocks: [{ type: 'text', text: 'Export pages.' }] },
      ],
    }
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify(wiki), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    render(<MemoryRouter initialEntries={['/wiki?page=cutter']}><App /></MemoryRouter>)

    expect(await screen.findByRole('heading', { level: 1, name: 'Cutter' })).toBeInTheDocument()
    expect(screen.getByText('Draw edges.')).toBeInTheDocument()
    expect(screen.getByText('Pick')).toBeInTheDocument()
    expect(screen.getByText('Esc cancels.')).toBeInTheDocument()

    // An image block links to its full-size file; the caption names the link.
    expect(screen.getByRole('link', { name: 'The rail' })).toHaveAttribute('href', '/wiki/shot.png')

    // Width and alignment land on the frame as an inline width and a modifier class.
    const image = screen.getByRole('link', { name: 'The rail' }).closest('.wiki-image') as HTMLElement
    expect(image.className).toContain('wiki-image-left')
    expect(image.style.width).toBe('320px')

    // The active page's sidebar link wears the coral fill; the others stay plain and deep-link.
    const active = screen.getByRole('link', { name: 'Cutter' })
    expect(getComputedStyle(active).color).toBe('rgb(17, 22, 20)')
    expect(screen.getByRole('link', { name: 'Print' })).toHaveAttribute('href', '/wiki?page=print')
  })
})
