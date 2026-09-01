import { act, fireEvent, render, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MapViewport } from './MapViewport'

describe('MapViewport', () => {
  it('cancels page scrolling and zooms the map with the wheel', () => {
    const { container } = render(<MapViewport><svg /></MapViewport>)
    const viewport = container.querySelector('.map-viewport')!
    const wheel = new WheelEvent('wheel', { deltaY: -1, bubbles: true, cancelable: true })

    act(() => viewport.dispatchEvent(wheel))

    expect(wheel.defaultPrevented).toBe(true)
    expect(within(container).getByRole('button', { name: 'Reset map view' })).toHaveTextContent('110%')
  })

  it('keeps wheel zoom within its limits', () => {
    const { container } = render(<MapViewport><svg /></MapViewport>)
    const viewport = container.querySelector('.map-viewport')!
    for (let index = 0; index < 50; index++) fireEvent.wheel(viewport, { deltaY: 1 })
    expect(within(container).getByRole('button', { name: 'Reset map view' })).toHaveTextContent('65%')
  })
})