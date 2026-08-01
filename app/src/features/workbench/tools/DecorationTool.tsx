import { MarkingsEditor } from '../../markings/MarkingsEditor'
import { MarkingsWorkspace } from '../../markings/MarkingsWorkspace'
import type { DecorationAsset, DecorationElement, PatternPiece, ProjectModel, Vec2 } from '../../../types/project'

export function DecorationToolWorkspace({ model, pieces, assets, elements, selectedId, onSelect, onChange, onRemove }: { model: ProjectModel; pieces: PatternPiece[]; assets: DecorationAsset[]; elements: DecorationElement[]; selectedId?: string; onSelect: (id?: string) => void; onChange: (id: string, changes: Partial<DecorationElement>) => void; onRemove: (id: string) => void }) {
  return <MarkingsWorkspace model={model} pieces={pieces} assets={assets} elements={elements} selectedId={selectedId} placing={false} onPlace={() => undefined} onSelect={onSelect} onChange={onChange} onRemove={onRemove} />
}

export function DecorationToolInspector({ pieces, assets, elements, selectedId, onUpload, onInsert, onRemoveAsset, onSelect, onChange, onRemove }: { pieces: PatternPiece[]; assets: DecorationAsset[]; elements: DecorationElement[]; selectedId?: string; onUpload: (file: File) => Promise<void>; onInsert: (assetId: string, pieceId: number, position?: Vec2) => void; onRemoveAsset: (id: string) => Promise<void>; onSelect: (id?: string) => void; onChange: (id: string, changes: Partial<DecorationElement>) => void; onRemove: (id: string) => void }) {
  return <MarkingsEditor assets={assets} markings={elements} pattern={pieces} selectedId={selectedId} onUpload={onUpload} onInsert={onInsert} onRemoveAsset={onRemoveAsset} onSelect={onSelect} onChange={onChange} onRemove={onRemove} />
}