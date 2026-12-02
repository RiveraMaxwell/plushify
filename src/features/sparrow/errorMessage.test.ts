import { describe, expect, it } from 'vitest'
import { sparrowErrorMessage } from './errorMessage'

describe('sparrowErrorMessage', () => {
  it('preserves thrown Error, string, and wasm-bindgen message values', () => {
    expect(sparrowErrorMessage(new Error('solver failed'))).toBe('solver failed')
    expect(sparrowErrorMessage('solver failed')).toBe('solver failed')
    expect(sparrowErrorMessage({ message: 'wasm failed' })).toBe('wasm failed')
  })

  it('formats non-message rejection values', () => {
    expect(sparrowErrorMessage({ code: 7 })).toBe('{"code":7}')
    expect(sparrowErrorMessage(null)).toBe('null')
  })
})