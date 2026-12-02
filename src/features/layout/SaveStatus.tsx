import type { SaveState } from '../../hooks/useDocumentSession'

const LABELS: Record<SaveState, string> = {
  saving: 'Saving…',
  saved: 'Saved',
  dirty: 'Unsaved changes',
}

export function SaveStatus({ state }: { state: SaveState }) {
  return <span className={`save-status save-status-${state}`} role="status" aria-live="polite">{LABELS[state]}</span>
}
