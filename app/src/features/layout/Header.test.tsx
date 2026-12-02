/** The topbar brand: plain mark on the dashboard, swap-to-← mark on every page with a way back. */
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Header } from './Header'

describe('brand link', () => {
  it('keeps the bare mark on the dashboard and swaps it to ← elsewhere', () => {
    const { unmount } = render(<MemoryRouter><Header /></MemoryRouter>)
    const home = screen.getByText('Riverify').closest('a')!
    expect(home).not.toHaveClass('brand-swap')
    expect(home.querySelector('.brand-back')).toBeNull()
    unmount()

    render(<MemoryRouter><Header backLabel="Back to dashboard" /></MemoryRouter>)
    const back = screen.getByRole('link', { name: 'Back to dashboard' })
    expect(back).toHaveClass('brand-swap')
    expect(back).toHaveAttribute('href', '/')
    expect(back.querySelector('.brand-logo')).toHaveAttribute('src', '/brand-mark.svg')
    expect(back.querySelector('.brand-back')!.textContent).toBe('←')
  })

  it('shows the Price/Credits actions only on the dashboard', () => {
    const { unmount } = render(<MemoryRouter><Header /></MemoryRouter>)
    expect(screen.getByRole('button', { name: 'Price' })).toHaveClass('price-link')
    expect(screen.getByRole('link', { name: 'Credits' })).toHaveClass('credits-link')
    unmount()

    render(<MemoryRouter><Header backLabel="Back to dashboard" /></MemoryRouter>)
    expect(screen.queryByRole('button', { name: 'Price' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Credits' })).toBeNull()
  })
})
