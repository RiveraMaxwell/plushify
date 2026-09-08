export function moveItem<T>(list: readonly T[], fromIndex: number, toIndex: number): T[] {
  if (fromIndex === toIndex || fromIndex < 0 || fromIndex >= list.length || toIndex < 0 || toIndex >= list.length) return [...list]
  const next = [...list]
  const [item] = next.splice(fromIndex, 1)
  next.splice(toIndex, 0, item)
  return next
}

export function movePieceBlocks<T extends { id: number; templateId?: number }>(pieces: readonly T[], fromTemplateId: number, toTemplateId: number): T[] {
  if (fromTemplateId === toTemplateId) return [...pieces]
  const membersOf = (templateId: number) => pieces.filter((piece) => (piece.templateId ?? piece.id) === templateId)
  const block = membersOf(fromTemplateId)
  const ids = new Set(block.map((piece) => piece.id))
  if (!ids.has(fromTemplateId) || !pieces.some((piece) => piece.id === toTemplateId)) return [...pieces]
  const rest = pieces.filter((piece) => !ids.has(piece.id))
  // The block lands where `toTemplateId` currently is; a downward move takes the slot just after it.
  const anchorIndex = Math.min(pieces.findIndex((piece) => piece.id === toTemplateId), rest.length)
  return [...rest.slice(0, anchorIndex), ...block, ...rest.slice(anchorIndex)]
}
