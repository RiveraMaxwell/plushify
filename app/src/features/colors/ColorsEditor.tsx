import { useEffect, useRef, useState } from 'react'
import { DEFAULT_FUR_SETTINGS, type FabricColor, type FabricFurSettings } from '../../types/project'

interface ColorsEditorProps {
  colors: FabricColor[]
  activeColorId?: string
  furEditing?: boolean
  onActivate: (colorId?: string) => void
  onAdd: () => void
  onChange: (colorId: string, changes: Partial<Omit<FabricColor, 'id'>>) => void
  onRemove: (colorId: string) => void
  onReorder?: (fromIndex: number, toIndex: number) => void
}

const FUR_SLIDERS: Array<[label: string, key: Exclude<keyof FabricFurSettings, 'lighting'>, min: number, max: number, step: number, format: (value: number) => string]> = [
  ['Pile length', 'pileLengthCm', 0, 1.6, 0.1, (value) => `${value}cm`],
  ['Density', 'density', 0, 100, 1, (value) => `${value}%`],
  ['Structure', 'structure', -2, 2, 0.1, (value) => `${value}`],
  ['Bend', 'bendDeg', 0, 90, 1, (value) => `${value}°`],
]

export function ColorsEditor({ colors, activeColorId, furEditing, onActivate, onAdd, onChange, onRemove, onReorder }: ColorsEditorProps) {
  const pendingColor = useRef<{ colorId: string; value: string } | undefined>(undefined)
  const frame = useRef<ReturnType<typeof requestAnimationFrame> | undefined>(undefined)
  // One fabric's option panel open at a time, mirroring the pattern tool's piece list.
  const [openFabricId, setOpenFabricId] = useState<string>()
  const dragIndex = useRef<number | undefined>(undefined)

  useEffect(() => () => { if (frame.current !== undefined) cancelAnimationFrame(frame.current) }, [])

  function scheduleColorChange(colorId: string, value: string) {
    pendingColor.current = { colorId, value }
    if (frame.current !== undefined) return
    frame.current = requestAnimationFrame(() => {
      frame.current = undefined
      const pending = pendingColor.current
      pendingColor.current = undefined
      if (pending) onChange(pending.colorId, { value: pending.value })
    })
  }

  const toggleOpen = (id: string) => setOpenFabricId((current) => current === id ? undefined : id)

  return <div className="fabric-editor">
    <div className="fabric-list">
      {colors.map((fabric, index) => {
        const open = openFabricId === fabric.id
        const panelId = `fabric-option-${fabric.id}`
        const rowClass = `fabric-row${fabric.id === activeColorId ? ' active' : ''}${open ? ' open' : ''}`
        // The whole row is the open/close trigger; the swatch, brush and remove stop the click so they keep their own behaviour.
        return <article className={rowClass} key={fabric.id} onClick={() => toggleOpen(fabric.id)}
          onDragOver={(event) => { if (dragIndex.current !== undefined) { event.preventDefault(); event.currentTarget.classList.add('drag-over') } }}
          onDragLeave={(event) => event.currentTarget.classList.remove('drag-over')}
          onDrop={(event) => {
            event.preventDefault()
            event.currentTarget.classList.remove('drag-over')
            const from = dragIndex.current
            dragIndex.current = undefined
            if (from !== undefined && from !== index) onReorder?.(from, index)
          }}>
          <span
            className="fabric-drag"
            draggable={Boolean(onReorder)}
            aria-hidden="true"
            title="Drag to reorder fabrics"
            onClick={(event) => event.stopPropagation()}
            onDragStart={(event) => { dragIndex.current = index; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(index)) }}
            onDragEnd={() => { dragIndex.current = undefined }}
          >⠿</span>
          <span className="fabric-number">{String(index + 1).padStart(2, '0')}</span>
          <label className="fabric-swatch" style={{ backgroundColor: fabric.value }} aria-label={`Change ${fabric.name} color`} onClick={(event) => event.stopPropagation()}>
            <input type="color" value={fabric.value} onInput={(event) => scheduleColorChange(fabric.id, event.currentTarget.value)} />
          </label>
          <button type="button" className="fabric-name-toggle" aria-expanded={open} aria-controls={panelId} aria-label={`${open ? 'Hide' : 'Show'} ${fabric.name} options`} onClick={(event) => { event.stopPropagation(); toggleOpen(fabric.id) }}>{fabric.name}</button>
          <button className="fabric-brush" aria-pressed={fabric.id === activeColorId} aria-label={`Paint with ${fabric.name}`} title={`Paint with ${fabric.name}`} onClick={(event) => { event.stopPropagation(); onActivate(fabric.id === activeColorId ? undefined : fabric.id) }}><PaintbrushIcon /></button>
          <button className="fabric-remove" aria-label={`Remove ${fabric.name}`} title={colors.length === 1 ? 'The final fabric cannot be removed' : `Remove ${fabric.name}`} disabled={colors.length === 1} onClick={(event) => { event.stopPropagation(); onRemove(fabric.id) }}>×</button>
          {open && <div className="fabric-option" id={panelId} onClick={(event) => event.stopPropagation()}>
            <label className="fabric-option-field">
              <span>Name</span>
              <input className="fabric-name" aria-label={`Fabric ${index + 1} name`} value={fabric.name} onChange={(event) => onChange(fabric.id, { name: event.target.value })} />
            </label>
            {furEditing && <FurControls fabric={fabric} onApply={(fur) => onChange(fabric.id, { fur })} />}
          </div>}
        </article>
      })}
    </div>
    <button className="add-fabric" onClick={onAdd}><span>+</span> Add fabric</button>
  </div>
}

/** The fur controls shown inside a fabric's option panel. The row itself opens/closes it, so there is no separate fur trigger. */
function FurControls({ fabric, onApply }: { fabric: FabricColor; onApply: (fur: FabricFurSettings) => void }) {
  const fur = fabric.fur ?? DEFAULT_FUR_SETTINGS
  return <>
    <span className="fabric-option-heading">Fur</span>
    {FUR_SLIDERS.map(([label, key, min, max, step, format]) => (
      <label key={key} className="fabric-fur-row">
        <span>{label}</span>
        <input type="range" min={min} max={max} step={step} value={fur[key]} aria-label={label}
          onInput={(event) => onApply({ ...fur, [key]: Number(event.currentTarget.value) })} />
        <output>{format(fur[key])}</output>
      </label>
    ))}
    <label className="fabric-fur-check">
      <input type="checkbox" checked={fur.lighting !== false} aria-label="Fake directional lighting"
        onChange={(event) => onApply({ ...fur, lighting: event.currentTarget.checked })} />
      <span>Fake directional lighting</span>
    </label>
    <button type="button" className="fabric-fur-reset" aria-label="Reset fur to defaults" onClick={() => onApply(DEFAULT_FUR_SETTINGS)}>Reset</button>
  </>
}

function PaintbrushIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.7 5.3 4 4M13.3 6.7l4 4M5 19c1.9.2 3.3-.2 4.2-1.1.8-.8.9-1.8.3-2.5-.7-.7-1.7-.5-2.5.3C6.1 16.6 5.7 17.7 5 19Zm4.4-3.5 8.9-8.9a1.4 1.4 0 0 0-2-2l-8.9 8.9" /></svg>
}
