import { describe, expect, it } from 'vitest'
import { MAX_HISTORY, pushHistory } from './historyStack'

describe('pushHistory', () => {
  it('appends entries in order', () => {
    expect(pushHistory([], 'a')).toEqual(['a'])
    expect(pushHistory(['a'], 'b')).toEqual(['a', 'b'])
  })
  it('never mutates the input stack', () => {
    const stack = ['a', 'b']
    pushHistory(stack, 'c')
    expect(stack).toEqual(['a', 'b'])
  })
  it('drops the oldest entry when at capacity', () => {
    const full = Array.from({ length: MAX_HISTORY }, (_, index) => `s${index}`)
    const next = pushHistory(full, 'new')
    expect(next).toHaveLength(MAX_HISTORY)
    expect(next[0]).toBe('s1')
    expect(next[MAX_HISTORY - 1]).toBe('new')
  })
})
