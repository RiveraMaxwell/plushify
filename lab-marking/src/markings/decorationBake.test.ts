import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DecorationAsset, DecorationElement, DecorationStroke } from '../types/project'
import { bakeDecorationCanvas } from './decorationBake'

const asset: DecorationAsset = { id: 'art', name: 'Art', image: 'data:image/png;base64,', width: .2, height: .1 }
const element = (overrides: Partial<DecorationElement> = {}): DecorationElement => ({ id: 'e', assetId: 'art', pieceId: 0, position: [.5, .5], scale: 1, rotation: 0, mirrored: false, zIndex: 0, ...overrides })
const stroke = (overrides: Partial<DecorationStroke> = {}): DecorationStroke => ({ id: 's', pieceId: 0, points: [[.1, .2], [.3, .4], [.5, .6]], color: '#ff0000', size: 30, ...overrides })

function mockCanvas() {
  const context = {
    beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(),
    save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), drawImage: vi.fn(),
    lineCap: '', lineJoin: '', strokeStyle: '', lineWidth: 0,
  }
  const canvas = { width: 0, height: 0, getContext: () => context } as unknown as HTMLCanvasElement
  const original = document.createElement.bind(document)
  vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => tag === 'canvas' ? canvas : original(tag)) as typeof document.createElement)
  return { canvas, context }
}

afterEach(() => vi.restoreAllMocks())

describe('bakeDecorationCanvas', () => {
  it('respects print visibility and draws ink before z-sorted artwork', () => {
    const { canvas, context } = mockCanvas()
    const images = new Map([['art', { width: 10, height: 10 } as HTMLImageElement]])
    const result = bakeDecorationCanvas([asset], [element({ id: 'low', zIndex: 1 }), element({ id: 'hidden', showInPattern: false, zIndex: 2 }), element({ id: 'high', zIndex: 3 })], [stroke()], 100, { mode: 'pattern', images })

    expect(result).toBe(canvas)
    expect(context.strokeStyle).toBe('#ff0000')
    expect(context.lineWidth).toBe(3)
    expect(context.moveTo).toHaveBeenCalledTimes(1)
    expect(context.lineTo).toHaveBeenCalledTimes(2)
    expect(context.stroke).toHaveBeenCalledTimes(1)
    expect(context.drawImage).toHaveBeenCalledTimes(2)
    expect(context.translate.mock.calls.map(([x, y]) => [x, y])).toEqual([[50, 50], [50, 50]])
  })

  it('keeps 3D-visible elements in the 3D bake and omits 3D-excluded ink', () => {
    const { context } = mockCanvas()
    const images = new Map([['art', { width: 10, height: 10 } as HTMLImageElement]])
    bakeDecorationCanvas([asset], [element({ showIn3D: false }), element({ id: 'shown' })], [stroke({ showIn3D: false })], 100, { images })

    expect(context.stroke).not.toHaveBeenCalled()
    expect(context.drawImage).toHaveBeenCalledTimes(1)
  })
})
