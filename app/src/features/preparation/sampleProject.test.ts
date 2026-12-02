import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { processObj } from '../../geometry/obj'
import { SAMPLE_OBJ_URL, SAMPLE_OBJ_FILE_NAME, sampleProjectName } from './sampleProject'

// read the shipped file straight from disk (vitest always runs from the app root) rather than
// trusting the constants, which would pass even if the asset itself were broken
const asset = readFileSync(join(process.cwd(), 'public', 'samples', SAMPLE_OBJ_FILE_NAME), 'utf8')

describe('sampleProject', () => {
  it('has a friendly name and file name', () => {
    expect(sampleProjectName()).toBe('Sample plush')
    expect(SAMPLE_OBJ_FILE_NAME.endsWith('.obj')).toBe(true)
  })
  it('points at a same-origin static asset', () => {
    expect(SAMPLE_OBJ_URL.startsWith('/samples/')).toBe(true)
    expect(SAMPLE_OBJ_URL.endsWith('.obj')).toBe(true)
  })
  // The importer needs `v/vt` face corners and turns every UV island into a pattern piece, so an
  // asset without a UV map breaks the sample button only at runtime. This is the check that catches it.
  it('ships a sample the real importer accepts', () => {
    const result = processObj(asset)
    expect(result.pieces.length).toBeGreaterThanOrEqual(5)
    expect(result.diagnostics.stretch.degenerateFaces).toEqual([])
    expect(result.diagnostics.stretch.score).toBeLessThan(0.3)
  }, 120_000) // full OBJ import of the 2.4 MB / 70k-line shipped sample: ~13 s alone, and past 30 s
             // when the suite's parallel workers are all importing at once — the old 30 s cap flaked
})

