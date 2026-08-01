import { ColorsEditor } from '../../colors/ColorsEditor'
import { addFabric, removeFabric } from '../../colors/fabricActions'
import { useState } from 'react'
import type { DocumentCommand } from '../../../hooks/useDocumentSession'
import type { FabricColor, PatternPiece } from '../../../types/project'

export function MaterialsToolInspector({ colors, pieces, dispatch, dispatchSoon }: { colors: FabricColor[]; pieces: PatternPiece[]; dispatch: (command: DocumentCommand) => void; dispatchSoon: (command: DocumentCommand) => void }) {
  const [activeColorId, setActiveColorId] = useState<string>()
  const change = (colorId: string, changes: Partial<Pick<FabricColor, 'name' | 'value'>>) => dispatchSoon({ type: 'replace-materials', fabrics: colors.map((fabric) => fabric.id === colorId ? { ...fabric, ...changes } : fabric) })
  const remove = (colorId: string) => {
    const next = removeFabric(colors, pieces, colorId)
    if (activeColorId === colorId) setActiveColorId(undefined)
    dispatch({ type: 'replace-materials', fabrics: next.colors, pieces: next.pattern })
  }
  return <ColorsEditor colors={colors} activeColorId={activeColorId} onActivate={setActiveColorId} onAdd={() => dispatch({ type: 'replace-materials', fabrics: addFabric(colors) })} onChange={change} onRemove={remove} />
}