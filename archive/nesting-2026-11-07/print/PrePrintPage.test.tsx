import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { ProductionDocument } from './printLayout'

const { load, projects, fixtureNames, createPrePrintLayout } = vi.hoisted(() => ({
  load: vi.fn(),
  projects: [{ id: 'saved-1', name: 'Saved plush' }],
  fixtureNames: vi.fn(async () => ['sample.riverify']),
  createPrePrintLayout: vi.fn(),
}))
vi.mock('../../hooks/useProjects', () => ({ useProjects: () => ({ projects, loading: false }) }))
vi.mock('../lab/sources', () => ({
  fixtureNames,
  fixtureSource: (name: string) => ({ id: `fixture:${name}`, name, load }),
  savedSource: (project: { id: string; name: string }) => ({ id: project.id, name: project.name, load }),
}))
vi.mock('./printLayout', async () => {
  const actual = await vi.importActual<typeof import('./printLayout')>('./printLayout')
  return { ...actual, createPrePrintLayout }
})
vi.mock('./PrintStudio', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./PrintStudio')>()
  return { ...actual, PatternPage: ({ page }: { page: { index: number } }) => <div>Sheet {page.index}</div>, printVariables: () => ({}) }
})
vi.mock('../layout/Header', () => ({ BrandLink: () => <a href="/">Dashboard</a> }))

import { PrePrintPage, pagesPerRowZoom } from './PrePrintPage'

const document = {
  name: 'Saved plush', sourceMesh: {}, pieceSet: { pieces: [{}] }, materialPlan: { fabrics: [{}] },
  productionProfile: { allowanceMm: 8, paper: 'A4' },
} as ProductionDocument

function renderPage() {
  return render(<MemoryRouter initialEntries={['/pre-print']}><Routes><Route path="/pre-print" element={<PrePrintPage />} /></Routes></MemoryRouter>)
}

describe('pre-print page', () => {
  afterEach(cleanup)
  beforeEach(() => {
    load.mockReset().mockResolvedValue(document)
    createPrePrintLayout.mockReset().mockImplementation(async (_project, settings) => ({
      paper: settings.paper === 'A3' ? { width: 29.7, height: 42 } : { width: 21, height: 29.7 }, pages: [{ index: 1, placements: [] }], pieces: [], blockColumns: 10,
    }))
  })

  it('lists fixtures and saved projects and loads one selected source', async () => {
    renderPage()
    await waitFor(() => expect(screen.getByText('Sheet 1')).toBeTruthy())
    expect(screen.getByRole('option', { name: 'sample.riverify' })).toBeTruthy()
    expect(screen.getByRole('option', { name: 'Saved plush' })).toBeTruthy()
    fireEvent.change(screen.getByRole('combobox', { name: 'Document' }), { target: { value: 'saved-1' } })
    await waitFor(() => expect(screen.getByRole('link', { name: 'Open project' })).toBeTruthy())
    expect(screen.getByRole('link', { name: 'Open project' }).getAttribute('href')).toBe('/workspace/saved-1')
    fireEvent.change(screen.getByRole('combobox', { name: 'Document' }), { target: { value: 'fixture:sample.riverify' } })
    await waitFor(() => expect(load.mock.calls.length).toBeGreaterThanOrEqual(2))
  })

  it('logs Sparrow errors without rendering an alert or fallback layout', async () => {
    load.mockResolvedValue(document)
    const failure = new Error('Sparrow unavailable')
    createPrePrintLayout.mockRejectedValue(failure)
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderPage()
    await waitFor(() => expect(log).toHaveBeenCalledWith('[pre-print] Sparrow layout failed.', failure))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByText('Sheet 1')).toBeNull()
    log.mockRestore()
  })

  it('keeps all four controls local and sends their values to Sparrow layout', async () => {
    renderPage()
    await waitFor(() => expect(createPrePrintLayout).toHaveBeenCalled())
    fireEvent.change(screen.getAllByRole('combobox', { name: 'Paper size' }).at(-1)!, { target: { value: 'A3' } })
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Seam allowance in millimeters' }), { target: { value: '12' } })
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Page margin in millimeters' }), { target: { value: '10' } })
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Tile overlap in millimeters' }), { target: { value: '4' } })
    await waitFor(() => expect(createPrePrintLayout).toHaveBeenLastCalledWith(document, { paper: 'A3', allowanceMm: 12, marginMm: 10, tileOverlapMm: 4 }))
    expect(document.productionProfile).toEqual({ allowanceMm: 8, paper: 'A4' })
  })

  it('fits the requested number of pages per row from the container width', () => {
    // containerWidth is the `.print-pages` content box already measured at zoom 100% — gap/padding are
    // inside it, so 10 sheets at 20 cm (≈755.9 px each) fit at 100% in a 7559 px box.
    expect(pagesPerRowZoom({ containerWidth: 7559, pageWidthCm: 20 })).toBe(100)
    // Half the width lands just under 50%: zoom divides linearly with no fixed offsets.
    expect(pagesPerRowZoom({ containerWidth: 3780, pageWidthCm: 20 })).toBe(50)
    // The button's fitted target comes from the layout; a narrower block requests fewer sheets.
    expect(pagesPerRowZoom({ containerWidth: 3779, pageWidthCm: 20, pagesPerRow: 5 })).toBe(100)
    expect(pagesPerRowZoom({ containerWidth: 1, pageWidthCm: 20, pagesPerRow: 5 })).toBe(1)
    expect(pagesPerRowZoom({ containerWidth: 0, pageWidthCm: 20 })).toBe(100)
    expect(pagesPerRowZoom({ containerWidth: 7559, pageWidthCm: 0 })).toBe(100)
  })

  it('labels the fit button with the layout block width', async () => {
    createPrePrintLayout.mockResolvedValue({
      paper: { width: 21, height: 29.7 }, pages: [{ index: 1, placements: [] }], pieces: [], blockColumns: 3,
    })
    renderPage()
    const button = await waitFor(() => screen.getByRole('button', { name: 'Fit 3 pages per row' }))
    expect(button.textContent).toBe('3 per row')
    const pagesContainer = screen.getByLabelText('Pre-print preview').querySelector('.print-pages')!
    Object.defineProperty(pagesContainer, 'clientWidth', { configurable: true, value: 2381.1 })
    const computedStyle = vi.spyOn(window, 'getComputedStyle').mockReturnValue({ paddingLeft: '0px', paddingRight: '0px' } as CSSStyleDeclaration)
    fireEvent.click(button)
    expect(screen.getByText('100%')).toBeTruthy()
    computedStyle.mockRestore()
  })

  it('wires the fit button to the preview zoom', async () => {
    renderPage()
    await waitFor(() => expect(screen.getByText('Sheet 1')).toBeTruthy())
    expect(screen.getByText('70%')).toBeTruthy()
    // jsdom reports clientWidth 0, so the button falls back to 100% — enough to prove the handler runs.
    fireEvent.click(screen.getByRole('button', { name: 'Fit 10 pages per row' }))
    expect(screen.getByText('100%')).toBeTruthy()
  })

})