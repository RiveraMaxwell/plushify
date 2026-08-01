import { useState, type ChangeEvent } from 'react'
import type { MarkingAsset, PatternMarking, PatternPiece } from '../../types/project'

interface Props { assets: MarkingAsset[]; markings: PatternMarking[]; pattern: PatternPiece[]; selectedId?: string; onUpload: (file: File) => Promise<void>; onInsert: (assetId: string, pieceId: number) => void; onRemoveAsset: (assetId: string) => void; onSelect: (id?: string) => void; onChange: (id: string, changes: Partial<PatternMarking>) => void; onRemove: (id: string) => void }

export function MarkingsEditor({ assets, markings, pattern, selectedId, onUpload, onInsert, onRemoveAsset, onSelect, onChange, onRemove }: Props) {
  const [error, setError] = useState('')
  const [targetPieceId, setTargetPieceId] = useState(pattern[0]?.id ?? 0)
  const selected = markings.find((marking) => marking.id === selectedId)
  const selectedAsset = selected && assets.find((asset) => asset.id === selected.assetId)
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    try { setError(''); await onUpload(file) } catch (reason) { setError(reason instanceof Error ? reason.message : 'The image could not be added.') }
    event.target.value = ''
  }
  return <div className="markings-editor">
    <label className="marking-upload"><input type="file" accept="image/png,.png" onChange={(event) => void upload(event)} /><span>+</span> Upload PNG artwork</label>
    {error && <p className="marking-error" role="alert">{error}</p>}
    {assets.length > 0 && <label>Target piece<select aria-label="Decoration target piece" value={targetPieceId} onChange={(event) => setTargetPieceId(Number(event.target.value))}>{pattern.filter((piece) => (piece.templateId ?? piece.id) === piece.id).map((piece) => <option key={piece.id} value={piece.id}>{piece.name}</option>)}</select></label>}
    <div className="asset-library" aria-label="Decoration artwork">{assets.map((asset) => { const count = markings.filter((marking) => marking.assetId === asset.id).length; return <article key={asset.id}><img src={asset.image} alt="" /><div><strong>{asset.name}</strong><small>{count} placed</small></div><button className="asset-place" onClick={() => onInsert(asset.id, targetPieceId)}>Insert on piece</button><button className="asset-remove" aria-label={`Remove ${asset.name} and its instances`} onClick={() => onRemoveAsset(asset.id)}>×</button></article> })}{!assets.length && <p>No artwork yet. Upload artwork, then insert it directly on a 2D piece.</p>}</div>
    {selected && selectedAsset && <section className="marking-inspector"><div className="inspector-head"><span>Edit {selectedAsset.name}</span><button onClick={() => onRemove(selected.id)}>Remove</button></div><label>Scale <span>{selected.scale.toFixed(2)}×</span><input aria-label="Marking scale" type="range" min="0.1" max="5" step="0.05" value={selected.scale} onChange={(event) => onChange(selected.id, { scale: Number(event.target.value) })} /></label><label>Rotation <span>{Math.round(selected.rotation)}°</span><input aria-label="Marking rotation" type="range" min="-180" max="180" value={selected.rotation} onChange={(event) => onChange(selected.id, { rotation: Number(event.target.value) })} /></label><button className={selected.mirrored ? 'mirror active' : 'mirror'} aria-pressed={selected.mirrored} onClick={() => onChange(selected.id, { mirrored: !selected.mirrored })}>Mirror horizontally</button></section>}
    <div className="marking-list"><div className="marking-list-head"><span>Placed artwork</span><small>{markings.length}</small></div>{markings.length ? markings.map((marking) => { const asset = assets.find((candidate) => candidate.id === marking.assetId); return <button className={marking.id === selectedId ? 'selected' : ''} key={marking.id} onClick={() => onSelect(marking.id)}><img src={asset?.image} alt="" /><span><strong>{asset?.name ?? 'Missing artwork'}</strong><small>{pattern.find((piece) => piece.id === marking.pieceId)?.name ?? 'Pattern piece'}</small></span></button> }) : <p>No markings placed yet.</p>}</div>
  </div>
}