import { useEffect } from 'react'

const GROUPS: Array<{ title: string; rows: Array<[string, string]> }> = [
  { title: 'Workspace', rows: [['1 – 7', 'Switch tool (Document, Cutter, Pattern, Color, Marking, Size, Print)']] },
  { title: 'Viewport', rows: [['F', 'Hide or show the inspector, focusing the 3D view']] },
  { title: 'History', rows: [['Ctrl/Cmd + Z', 'Undo'], ['Ctrl/Cmd + Shift + Z or Ctrl + Y', 'Redo']] },
  { title: 'Cutting', rows: [['Esc', 'Cancel the current cut path or knife gesture']] },
]

export function KeyboardHelpOverlay({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return <div className="shortcut-backdrop" onClick={onClose}>
    <div className="shortcut-overlay" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" onClick={(event) => event.stopPropagation()}>
      <div className="shortcut-head"><h2>Keyboard shortcuts</h2><button type="button" className="hud-button" aria-label="Close shortcuts" onClick={onClose}>×</button></div>
      {GROUPS.map((group) => <section className="shortcut-group" key={group.title}>
        <h3>{group.title}</h3>
        {group.rows.map(([keys, label]) => <div className="shortcut-row" key={keys}><kbd>{keys}</kbd><span>{label}</span></div>)}
      </section>)}
    </div>
  </div>
}
