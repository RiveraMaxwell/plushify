import { describe, expect, it } from 'vitest'
import { SAMPLE_OBJ_URL, SAMPLE_OBJ_FILE_NAME, sampleProjectName } from './sampleProject'

describe('sampleProject', () => {
  it('has a friendly name and file name', () => {
    expect(sampleProjectName()).toBe('Sample plush')
    expect(SAMPLE_OBJ_FILE_NAME.endsWith('.obj')).toBe(true)
  })
  it('points at a same-origin static asset', () => {
    expect(SAMPLE_OBJ_URL.startsWith('/samples/')).toBe(true)
    expect(SAMPLE_OBJ_URL.endsWith('.obj')).toBe(true)
  })
})
