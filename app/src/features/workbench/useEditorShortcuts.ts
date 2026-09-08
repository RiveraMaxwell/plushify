import { useEffect } from 'react'

export type EditorShortcut = { kind: 'tool'; index: number } | { kind: 'focus-viewport' } | { kind: 'toggle-help' }

export interface ShortcutEventLike {
  key: string
  shiftKey: boolean
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  isTyping: boolean
}

export function actionForShortcut(event: ShortcutEventLike): EditorShortcut | undefined {
  if (event.isTyping || event.ctrlKey || event.metaKey || event.altKey) return undefined
  if (/^[1-9]$/.test(event.key)) return { kind: 'tool', index: Number(event.key) - 1 }
  const lower = event.key.toLowerCase()
  if (lower === 'f') return { kind: 'focus-viewport' }
  if (event.key === '?' || event.key === '/') return { kind: 'toggle-help' }
  return undefined
}

interface EditorShortcutOptions {
  toolCount: number
  isTyping: () => boolean
  onTool: (index: number) => void
  onFocusViewport: () => void
  onToggleHelp: () => void
}

export function useEditorShortcuts({ toolCount, isTyping, onTool, onFocusViewport, onToggleHelp }: EditorShortcutOptions) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing = Boolean(target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable))
      const action = actionForShortcut({ key: event.key, shiftKey: event.shiftKey, ctrlKey: event.ctrlKey, metaKey: event.metaKey, altKey: event.altKey, isTyping: typing || isTyping() })
      if (!action) return
      event.preventDefault()
      if (action.kind === 'tool') { if (action.index < toolCount) onTool(action.index) }
      else if (action.kind === 'focus-viewport') onFocusViewport()
      else onToggleHelp()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [toolCount, isTyping, onTool, onFocusViewport, onToggleHelp])
}
