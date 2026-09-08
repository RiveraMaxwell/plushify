import { describe, expect, it } from 'vitest'
import { actionForShortcut } from './useEditorShortcuts'

const base = { shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, isTyping: false }

describe('actionForShortcut', () => {
  it('maps digits 1..9 to tool indices 0-based', () => {
    expect(actionForShortcut({ ...base, key: '1' })).toEqual({ kind: 'tool', index: 0 })
    expect(actionForShortcut({ ...base, key: '7' })).toEqual({ kind: 'tool', index: 6 })
  })
  it('maps f to focus-viewport', () => {
    expect(actionForShortcut({ ...base, key: 'f' })).toEqual({ kind: 'focus-viewport' })
    expect(actionForShortcut({ ...base, key: 'F' })).toEqual({ kind: 'focus-viewport' })
  })
  it('maps ? and / to toggle-help', () => {
    expect(actionForShortcut({ ...base, key: '?' })).toEqual({ kind: 'toggle-help' })
    expect(actionForShortcut({ ...base, key: '/' })).toEqual({ kind: 'toggle-help' })
  })
  it('ignores modified keys (keeps Ctrl/Cmd+Z, Cmd+/ etc. available)', () => {
    expect(actionForShortcut({ ...base, key: 'z', ctrlKey: true })).toBeUndefined()
    expect(actionForShortcut({ ...base, key: 'f', metaKey: true })).toBeUndefined()
    expect(actionForShortcut({ ...base, key: '/', metaKey: true })).toBeUndefined()
  })
  it('ignores events while typing in a field', () => {
    expect(actionForShortcut({ ...base, key: 'f', isTyping: true })).toBeUndefined()
    expect(actionForShortcut({ ...base, key: '1', isTyping: true })).toBeUndefined()
  })
})
