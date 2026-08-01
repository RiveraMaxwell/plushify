import type { FabricColor } from '../../types/project'

interface ColorsEditorProps {
  colors: FabricColor[]
  activeColorId?: string
  onActivate: (colorId?: string) => void
  onAdd: () => void
  onChange: (colorId: string, changes: Partial<Pick<FabricColor, 'name' | 'value'>>) => void
  onRemove: (colorId: string) => void
}

export function ColorsEditor({ colors, activeColorId, onActivate, onAdd, onChange, onRemove }: ColorsEditorProps) {
  return <div className="fabric-editor">
    <div className="fabric-list">
      {colors.map((fabric, index) => <article className={fabric.id === activeColorId ? 'fabric-row active' : 'fabric-row'} key={fabric.id}>
        <span className="fabric-number">{String(index + 1).padStart(2, '0')}</span>
        <label className="fabric-swatch" style={{ backgroundColor: fabric.value }} aria-label={`Change ${fabric.name} color`}>
          <input type="color" value={fabric.value} onInput={(event) => onChange(fabric.id, { value: event.currentTarget.value })} />
        </label>
        <input className="fabric-name" aria-label={`Fabric ${index + 1} name`} value={fabric.name} onChange={(event) => onChange(fabric.id, { name: event.target.value })} />
        <button className="fabric-brush" aria-pressed={fabric.id === activeColorId} aria-label={`Paint with ${fabric.name}`} title={`Paint with ${fabric.name}`} onClick={() => onActivate(fabric.id === activeColorId ? undefined : fabric.id)}><PaintbrushIcon /></button>
        <button className="fabric-remove" aria-label={`Remove ${fabric.name}`} title={colors.length === 1 ? 'The final fabric cannot be removed' : `Remove ${fabric.name}`} disabled={colors.length === 1} onClick={() => onRemove(fabric.id)}>×</button>
      </article>)}
    </div>
    <button className="add-fabric" onClick={onAdd}><span>+</span> Add fabric</button>
  </div>
}

function PaintbrushIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.7 5.3 4 4M13.3 6.7l4 4M5 19c1.9.2 3.3-.2 4.2-1.1.8-.8.9-1.8.3-2.5-.7-.7-1.7-.5-2.5.3C6.1 16.6 5.7 17.7 5 19Zm4.4-3.5 8.9-8.9a1.4 1.4 0 0 0-2-2l-8.9 8.9" /></svg>
}
