import type { ComponentType } from 'react'
import { ColorsEditor } from '../../colors/ColorsEditor'
import { addFabric, removeFabric } from '../../colors/fabricActions'
import { moveItem } from '../../layout/moveList'
import type { DocumentCommand } from '../../../hooks/useDocumentSession'
import type { FabricColor, PatternPiece, ProjectModel, Vec2, Vec3 } from '../../../types/project'

export function MaterialsToolInspector({ colors, pieces, activeColorId, onActivate, dispatch, dispatchSoon, furEditing = true }: { colors: FabricColor[]; pieces: PatternPiece[]; activeColorId?: string; onActivate: (colorId?: string) => void; dispatch: (command: DocumentCommand) => void; dispatchSoon: (command: DocumentCommand) => void; furEditing?: boolean }) {
  const change = (colorId: string, changes: Partial<Pick<FabricColor, 'name' | 'value' | 'fur'>>) => dispatchSoon({ type: 'replace-materials', fabrics: colors.map((fabric) => fabric.id === colorId ? { ...fabric, ...changes } : fabric) })
  const remove = (colorId: string) => {
    const next = removeFabric(colors, pieces, colorId)
    if (activeColorId === colorId) onActivate(undefined)
    dispatch({ type: 'replace-materials', fabrics: next.colors, pieces: next.pattern })
  }
  // Symmetry is toggled from the viewport tool button (see MaterialsToolViewport -> Preview), not here.
  const reorder = (fromIndex: number, toIndex: number) => dispatch({ type: 'replace-materials', fabrics: moveItem(colors, fromIndex, toIndex) })
  return <ColorsEditor colors={colors} activeColorId={activeColorId} furEditing={furEditing} onActivate={onActivate} onAdd={() => dispatch({ type: 'replace-materials', fabrics: addFabric(colors) })} onChange={change} onRemove={remove} onReorder={reorder} />
}

interface MaterialsPreviewProps { model?: ProjectModel; pattern?: PatternPiece[]; fabrics?: FabricColor[]; enablePan: boolean; hint?: string; modelToPhysicalScale?: number; symmetricAssignment?: boolean; onToggleSymmetry?: (enabled: boolean) => void; onSurfaceClick?: (pieceId: number, uv: Vec2, position: Vec3) => void; onReady: () => void }

export function MaterialsToolViewport({ Preview, model, pattern, fabrics, activeColorId, paint, modelToPhysicalScale, symmetricAssignment, onToggleSymmetry, onReady }: { Preview: ComponentType<MaterialsPreviewProps>; model: ProjectModel; pattern: PatternPiece[]; fabrics: FabricColor[]; activeColorId?: string; paint: (pieceId: number) => void; modelToPhysicalScale?: number; symmetricAssignment?: boolean; onToggleSymmetry?: (enabled: boolean) => void; onReady: () => void }) {
  return <Preview model={model} pattern={pattern} fabrics={fabrics} enablePan hint={activeColorId ? 'Paint mode: click a piece to color it' : 'Pick a brush in the material plan to paint pieces'} modelToPhysicalScale={modelToPhysicalScale} symmetricAssignment={symmetricAssignment} onToggleSymmetry={onToggleSymmetry} onSurfaceClick={paint} onReady={onReady} />
}