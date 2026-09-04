import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ColorsEditor } from './ColorsEditor'

const colors = [
  { id: 'fabric-1', name: 'Main fabric', value: '#112233' },
  { id: 'fabric-2', name: 'Belly', value: '#abcdef' },
]

describe('ColorsEditor', () => {
  afterEach(cleanup)

  it('activates a brush and edits a fabric name', async () => {
    const onActivate = vi.fn(), onChange = vi.fn()
    render(<ColorsEditor colors={colors} onActivate={onActivate} onChange={onChange} onAdd={vi.fn()} onRemove={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Paint with Belly' }))
    expect(onActivate).toHaveBeenCalledWith('fabric-2')
    expect(screen.getByRole('button', { name: 'Paint with Belly' }).querySelector('svg')).toBeInTheDocument()
    await userEvent.clear(screen.getByRole('textbox', { name: 'Fabric 2 name' }))
    expect(onChange).toHaveBeenCalledWith('fabric-2', { name: '' })
  })

  it('reports each native color input event once after the frame flush', async () => {
    const onChange = vi.fn()
    const view = render(<ColorsEditor colors={colors} onActivate={vi.fn()} onChange={onChange} onAdd={vi.fn()} onRemove={vi.fn()} />)
    const input = view.container.querySelectorAll<HTMLInputElement>('input[type="color"]')[1]
    fireEvent.input(input, { target: { value: '#445566' } })
    expect(onChange).not.toHaveBeenCalled()
    await act(async () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith('fabric-2', { value: '#445566' })
  })

  it('protects the final fabric from removal', () => {
    const view = render(<ColorsEditor colors={[colors[0]]} onActivate={vi.fn()} onChange={vi.fn()} onAdd={vi.fn()} onRemove={vi.fn()} />)
    expect(view.container.querySelector('.fabric-remove')).toBeDisabled()
  })

  it('hides fur sliders unless fur editing is enabled', () => {
    render(<ColorsEditor colors={colors} onActivate={vi.fn()} onChange={vi.fn()} onAdd={vi.fn()} onRemove={vi.fn()} />)
    expect(screen.queryByRole('slider', { name: 'Pile length' })).toBeNull()
  })

  it('shows reference-default fur values and edits pile length', () => {
    const onChange = vi.fn()
    render(<ColorsEditor colors={colors} onActivate={vi.fn()} onChange={onChange} onAdd={vi.fn()} onRemove={vi.fn()} furEditing />)
    const slider = screen.getAllByRole('slider', { name: 'Pile length' })[0]
    expect(slider).toHaveValue('0')
    fireEvent.input(slider, { target: { value: '0.5' } })
    expect(onChange).toHaveBeenCalledWith('fabric-1', { fur: { pileLengthCm: 0.5, density: 75, structure: 0, bendDeg: 45 } })
  })
})
