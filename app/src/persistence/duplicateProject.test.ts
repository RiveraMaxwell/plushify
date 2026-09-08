import { describe, expect, it } from 'vitest'
import { duplicateName } from './duplicateProject'

describe('duplicateName', () => {
  it('appends " (copy)" to a plain name', () => {
    expect(duplicateName('Bear')).toBe('Bear (copy)')
  })
  it('increments repeated copies instead of stacking suffixes', () => {
    expect(duplicateName('Bear (copy)')).toBe('Bear (copy 2)')
    expect(duplicateName('Bear (copy 2)')).toBe('Bear (copy 3)')
  })
  it('handles names that already end in numbers unrelated to copies', () => {
    expect(duplicateName('Model v2')).toBe('Model v2 (copy)')
  })
})
