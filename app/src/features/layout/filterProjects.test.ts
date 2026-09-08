import { describe, expect, it } from 'vitest'
import { filterByName } from './filterProjects'

describe('filterByName', () => {
  const items = [{ name: 'Bear' }, { name: 'bunny' }, { name: 'Bunny large' }]
  it('returns everything for an empty query', () => {
    expect(filterByName(items, '')).toHaveLength(3)
  })
  it('matches case-insensitively on substring', () => {
    expect(filterByName(items, 'NY L').map((item) => item.name)).toEqual(['Bunny large'])
  })
  it('keeps original order', () => {
    expect(filterByName(items, 'b').map((item) => item.name)).toEqual(['Bear', 'bunny', 'Bunny large'])
  })
  it('trims surrounding whitespace', () => {
    expect(filterByName(items, '  bear  ').map((item) => item.name)).toEqual(['Bear'])
  })
})
