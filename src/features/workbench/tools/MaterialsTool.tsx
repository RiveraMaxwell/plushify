import type { ComponentType } from 'react'
import { ColorsEditor } from '../../colors/ColorsEditor'
import { furPreviewEnabled } from '../../colors/furPreview'
import { addFabric, removeFabric } from '../../colors/fabricActions'
import type { DocumentCommand } from '../../../hooks/useDocumentSession'
import type { FabricColor, PatternPiece, ProjectModel, Vec2, Vec3 } from '../../../types/project'

export function MaterialsToolInspector({ colors, pieces, activeColorId, onActivate, dispatch, dispatchSoon, symmetricAssignment, onToggleSymmetry, furEditing = furPreviewEnabled }: { colors: FabricColor[]; pieces: PatternPiece[]; activeColorId?: string; onActivate: (colorId?: string) => void; dispatch: (command: DocumentCommand) => void; dispatchSoon: (command: DocumentCommand) => void; symmetricAssignment?: boolean; onToggleSymmetry: (enabled: boolean) => void; furEditing?: boolean }) {
  const change = (colorId: string, changes: Partial<Pick<FabricColor, 'name' | 'value' | 'fur'>>) => dispatchSoon({ type: 'replace-materials', fabrics: colors.map((fabric) => fabric.id === colorId ? { ...fabric, ...changes } : fabric) })
  const remove = (colorId: string) => {
    const next = removeFabric(colors, pieces, colorId)
    if (activeColorId === colorId) onActivate(undefined)
    dispatch({ type: 'replace-materials', fabrics: next.colors, pieces: next.pattern })
  }
  return <>
    <ColorsEditor colors={colors} activeColorId={activeColorId} furEditing={furEditing} onActivate={onActivate} onAdd={() => dispatch({ type: 'replace-materials', fabrics: addFabric(colors) })} onChange={change} onRemove={remove} />
    <label className="fabric-symmetry">
      <input type="checkbox" aria-label="Symmetrical fabric assignment" checked={symmetricAssignment !== false} onChange={(event) => onToggleSymmetry(event.currentTarget.checked)} />
      Symmetrical fabric assignment
    </label>
  </>
}

interface MaterialsPreviewProps { model?: ProjectModel; pattern?: PatternPiece[]; fabrics?: FabricColor[]; enablePan: boolean; hint?: string; modelToPhysicalScale?: number; onSurfaceClick?: (pieceId: number, uv: Vec2, position: Vec3) => void; onReady: () => void }

export function MaterialsToolViewport({ Preview, model, pattern, fabrics, activeColorId, paint, modelToPhysicalScale, onReady }: { Preview: ComponentType<MaterialsPreviewProps>; model: ProjectModel; pattern: PatternPiece[]; fabrics: FabricColor[]; activeColorId?: string; paint: (pieceId: number) => void; modelToPhysicalScale?: number; onReady: () => void }) {
  return <Preview model={model} pattern={pattern} fabrics={fabrics} enablePan hint={activeColorId ? 'Paint mode: click a piece to color it' : 'Pick a brush in the material plan to paint pieces'} modelToPhysicalScale={modelToPhysicalScale} onSurfaceClick={paint} onReady={onReady} />
}