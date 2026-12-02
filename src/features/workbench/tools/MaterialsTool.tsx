import { useEffect, useState, type ComponentType } from 'react'
import { ColorsEditor } from '../../colors/ColorsEditor'
import { addFabric, importFabric, removeFabric } from '../../colors/fabricActions'
import { filterByName } from '../../layout/filterProjects'
import { listProjects } from '../../../persistence/database'
import { moveItem } from '../../layout/moveList'
import type { DocumentCommand } from '../../../hooks/useDocumentSession'
import type { FabricColor, PatternPiece, ProjectModel, StudioDocument, Vec2, Vec3 } from '../../../types/project'

export function MaterialsToolInspector({ colors, pieces, activeColorId, projectId, onActivate, dispatch, dispatchSoon, furEditing = true }: { colors: FabricColor[]; pieces: PatternPiece[]; activeColorId?: string; projectId?: string; onActivate: (colorId?: string) => void; dispatch: (command: DocumentCommand) => void; dispatchSoon: (command: DocumentCommand) => void; furEditing?: boolean }) {
  const change = (colorId: string, changes: Partial<Pick<FabricColor, 'name' | 'value' | 'fur'>>) => dispatchSoon({ type: 'replace-materials', fabrics: colors.map((fabric) => fabric.id === colorId ? { ...fabric, ...changes } : fabric) })
  const remove = (colorId: string) => {
    const next = removeFabric(colors, pieces, colorId)
    if (activeColorId === colorId) onActivate(undefined)
    dispatch({ type: 'replace-materials', fabrics: next.colors, pieces: next.pattern })
  }
  // Symmetry is toggled from the viewport tool button (see MaterialsToolViewport -> Preview), not here.
  const reorder = (fromIndex: number, toIndex: number) => dispatch({ type: 'replace-materials', fabrics: moveItem(colors, fromIndex, toIndex) })
  return <>
    <ColorsEditor colors={colors} activeColorId={activeColorId} furEditing={furEditing} onActivate={onActivate} onAdd={() => dispatch({ type: 'replace-materials', fabrics: addFabric(colors) })} onChange={change} onRemove={remove} onReorder={reorder} />
    <FabricImportPanel projectId={projectId} onImport={(fabric) => dispatch({ type: 'replace-materials', fabrics: importFabric(colors, fabric) })} />
  </>
}

/** Copies a colour (with its fur settings) out of another saved project. Reads the library only while open. */
function FabricImportPanel({ projectId, onImport }: { projectId?: string; onImport: (fabric: FabricColor) => void }) {
  const [open, setOpen] = useState(false)
  const [projects, setProjects] = useState<StudioDocument[]>()
  const [query, setQuery] = useState('')
  useEffect(() => {
    if (!open) return
    let cancelled = false
    // A corrupt row makes listProjects throw; the panel then simply reports nothing to import.
    listProjects()
      .then((saved) => { if (!cancelled) setProjects(saved.filter((project) => project.id !== projectId)) })
      .catch(() => { if (!cancelled) setProjects([]) })
    return () => { cancelled = true }
  }, [open, projectId])
  const sources = projects && filterByName(projects, query)
  return <section className="fabric-import">
    <button className="add-fabric" type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>{open ? 'Close' : 'Import from project'}</button>
    {open && (sources === undefined
      ? <p className="support">Loading projects…</p>
      : sources.length === 0
        ? <p className="support">No other saved project has materials to import.</p>
        : <>
          <label className="fabric-import-search"><input type="search" placeholder="Filter by name" aria-label="Filter import projects by name" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
          {sources.map((project) => <article className="fabric-source" key={project.id}>
            <h4>{project.name}</h4>
            {project.materialPlan.fabrics.map((fabric) => <div className="fabric-source-row" key={fabric.id}>
              <span className="fabric-source-swatch" style={{ backgroundColor: fabric.value }} />
              <span className="fabric-source-name">{fabric.name}</span>
              <button type="button" aria-label={`Import ${fabric.name} from ${project.name}`} onClick={() => onImport(fabric)}>Add</button>
            </div>)}
          </article>)}
        </>)}
  </section>
}

interface MaterialsPreviewProps { model?: ProjectModel; pattern?: PatternPiece[]; fabrics?: FabricColor[]; enablePan: boolean; hint?: string; modelToPhysicalScale?: number; symmetricAssignment?: boolean; onToggleSymmetry?: (enabled: boolean) => void; onSurfaceClick?: (pieceId: number, uv: Vec2, position: Vec3) => void; onReady: () => void }

export function MaterialsToolViewport({ Preview, model, pattern, fabrics, activeColorId, paint, modelToPhysicalScale, symmetricAssignment, onToggleSymmetry, onReady }: { Preview: ComponentType<MaterialsPreviewProps>; model: ProjectModel; pattern: PatternPiece[]; fabrics: FabricColor[]; activeColorId?: string; paint: (pieceId: number) => void; modelToPhysicalScale?: number; symmetricAssignment?: boolean; onToggleSymmetry?: (enabled: boolean) => void; onReady: () => void }) {
  return <Preview model={model} pattern={pattern} fabrics={fabrics} enablePan hint={activeColorId ? 'Paint mode: click a piece to color it' : 'Pick a brush in the material plan to paint pieces'} modelToPhysicalScale={modelToPhysicalScale} symmetricAssignment={symmetricAssignment} onToggleSymmetry={onToggleSymmetry} onSurfaceClick={paint} onReady={onReady} />
}