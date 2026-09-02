import { describe, expect, it } from 'vitest'
import { previewWorldPoint, rotatePreviewVector } from './previewTransform'

function expectVectorCloseTo(received: number[], expected: number[]) {
  received.forEach((value, axis) => expect(value).toBeCloseTo(expected[axis]))
}

describe('preview transform', () => {
  const modelTransform = {
    offset: [10, 20, 30] as [number, number, number],
    center: [2, 0, 4] as [number, number, number],
    groundedPivotY: 3,
    plushX: 5,
  }

  it('preserves model-space focus coordinates without a rotation', () => {
    expect(previewWorldPoint([7, 8, 9], modelTransform)).toEqual([22, 31, 39])
    expect(rotatePreviewVector([1, 2, 3])).toEqual([1, 2, 3])
  })

  it('maps focus points and normals through a quarter turn around X', () => {
    const rotation = [Math.SQRT1_2, 0, 0, Math.SQRT1_2] as [number, number, number, number]
    expect(previewWorldPoint([2, 2, 5], { ...modelTransform, rotation })).toEqual([17, 22, 36])
    expectVectorCloseTo(rotatePreviewVector([0, 0, 1], rotation), [0, -1, 0])
  })

  it('maps focus points and normals through a quarter turn around Y', () => {
    const rotation = [0, Math.SQRT1_2, 0, Math.SQRT1_2] as [number, number, number, number]
    expect(previewWorldPoint([3, 2, 4], { ...modelTransform, rotation })).toEqual([17, 25, 33])
    expectVectorCloseTo(rotatePreviewVector([1, 0, 0], rotation), [0, 0, -1])
  })

  it('maps focus points and normals through a quarter turn around Z', () => {
    const rotation = [0, 0, Math.SQRT1_2, Math.SQRT1_2] as [number, number, number, number]
    expect(previewWorldPoint([2, 1, 4], { ...modelTransform, rotation })).toEqual([16, 23, 34])
    expectVectorCloseTo(rotatePreviewVector([1, 0, 0], rotation), [0, 1, 0])
  })
})