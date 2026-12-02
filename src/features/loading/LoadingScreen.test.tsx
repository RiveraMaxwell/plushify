import { act, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { LoadingScreen } from './LoadingScreen'

describe('LoadingScreen', () => {
  it('announces the loading state', () => {
    const { getByRole, unmount } = render(<LoadingScreen />)

    expect(getByRole('status')).toHaveAccessibleName('Loading')
    unmount()
  })

  it('raises the water level on an interval', () => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const { container, unmount } = render(<LoadingScreen />)
    const water = container.querySelector('.water') as HTMLElement

    expect(water.style.bottom).toBe('-200%')
    act(() => { vi.advanceTimersByTime(1000) })
    expect(water.style.bottom).toBe('-150%')

    unmount()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })
})