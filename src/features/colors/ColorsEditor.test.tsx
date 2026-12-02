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

  it('activates a brush and edits a fabric name from the opened option', async () => {
    const onActivate = vi.fn(), onChange = vi.fn()
    render(<ColorsEditor colors={colors} onActivate={onActivate} onChange={onChange} onAdd={vi.fn()} onRemove={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Paint with Belly' }))
    expect(onActivate).toHaveBeenCalledWith('fabric-2')
    expect(screen.getByRole('button', { name: 'Paint with Belly' }).querySelector('svg')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Show Belly options' }))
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
    fireEvent.click(screen.getByRole('button', { name: 'Show Main fabric options' }))
    expect(screen.queryByRole('slider', { name: 'Pile length' })).toBeNull()
    expect(screen.getByRole('textbox', { name: 'Fabric 1 name' })).toBeInTheDocument()
  })

  it('opens one fabric option at a time from the row', () => {
    render(<ColorsEditor colors={colors} onActivate={vi.fn()} onChange={vi.fn()} onAdd={vi.fn()} onRemove={vi.fn()} furEditing />)
    expect(screen.queryByRole('slider', { name: 'Pile length' })).toBeNull()
    const first = screen.getByRole('button', { name: 'Show Main fabric options' })
    expect(first).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(first)
    expect(screen.getAllByRole('slider', { name: 'Pile length' })).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Hide Main fabric options' })).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Show Belly options' }))
    expect(screen.getAllByRole('slider', { name: 'Pile length' })).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Show Main fabric options' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('does not open the option when the swatch, brush or remove is clicked', () => {
    const onActivate = vi.fn(), onRemove = vi.fn()
    const view = render(<ColorsEditor colors={colors} onActivate={onActivate} onChange={vi.fn()} onAdd={vi.fn()} onRemove={onRemove} furEditing />)
    const row = view.container.querySelector('.fabric-row') as HTMLElement
    fireEvent.click(row.querySelector('.fabric-swatch') as HTMLElement)
    fireEvent.click(screen.getByRole('button', { name: 'Paint with Main fabric' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove Main fabric' }))
    expect(onActivate).toHaveBeenCalledWith('fabric-1')
    expect(onRemove).toHaveBeenCalledWith('fabric-1')
    expect(screen.queryByRole('slider', { name: 'Pile length' })).toBeNull()
  })

  it('shows reference-default fur values and edits pile length', () => {
    const onChange = vi.fn()
    render(<ColorsEditor colors={colors} onActivate={vi.fn()} onChange={onChange} onAdd={vi.fn()} onRemove={vi.fn()} furEditing />)
    fireEvent.click(screen.getByRole('button', { name: 'Show Main fabric options' }))
    const slider = screen.getByRole('slider', { name: 'Pile length' })
    expect(slider).toHaveValue('0')
    fireEvent.input(slider, { target: { value: '0.5' } })
    expect(onChange).toHaveBeenCalledWith('fabric-1', { fur: { pileLengthCm: 0.5, density: 100, structure: 0, bendDeg: 45, lighting: true } })
  })

  it('shows fake directional lighting on by default and toggles it off', () => {
    const onChange = vi.fn()
    render(<ColorsEditor colors={colors} onActivate={vi.fn()} onChange={onChange} onAdd={vi.fn()} onRemove={vi.fn()} furEditing />)
    fireEvent.click(screen.getByRole('button', { name: 'Show Main fabric options' }))
    const box = screen.getByRole('checkbox', { name: 'Fake directional lighting' })
    expect(box).toBeChecked()
    fireEvent.click(box)
    expect(onChange).toHaveBeenCalledWith('fabric-1', { fur: { pileLengthCm: 0, density: 100, structure: 0, bendDeg: 45, lighting: false } })
  })

  it('resets the fur back to the reference defaults', () => {
    const onChange = vi.fn()
    render(<ColorsEditor colors={[{ id: 'fabric-1', name: 'Main fabric', value: '#112233', fur: { pileLengthCm: 1.2, density: 40, structure: 1, bendDeg: 80, lighting: false } }]} onActivate={vi.fn()} onChange={onChange} onAdd={vi.fn()} onRemove={vi.fn()} furEditing />)
    fireEvent.click(screen.getByRole('button', { name: 'Show Main fabric options' }))
    fireEvent.click(screen.getByRole('button', { name: 'Reset fur to defaults' }))
    expect(onChange).toHaveBeenCalledWith('fabric-1', { fur: { pileLengthCm: 0, density: 100, structure: 0, bendDeg: 45, lighting: true } })
  })
})
