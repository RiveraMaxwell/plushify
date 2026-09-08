import { applyUvMap, type UvLinearMap } from '../../geometry/uvMirror'
import type { PatternPiece, Vec2 } from '../../types/project'

/**
 * The fur strand's authored nap for one piece, in that piece's own UV frame.
 *
 * A copy inherits the template's `piece.direction` (mirrored copies included). For a mirrored copy
 * the template-authored vector must be remapped through the copy's measured `UvLinearMap`
 * (from `mirroredUvMaps`) — the copy's UV island sits in a different orientation on the atlas than
 * the template's, so a raw direction fed through the copy's Jacobian points the wrong way in world.
 * The 3D `useDirectionTexture` overlay does exactly this remap; without the same call in
 * `createFurShell`, the arrows on the mesh would show one direction while the shell bends another.
 *
 * Shared by both so the debug arrows ARE the ground truth: whatever the shader bends along is
 * what the editor draws. Any future change to nap resolution has a single place to edit.
 *
 * Returns undefined when no direction is authored, or when the vector is degenerate.
 */
export function resolveFurNap(
  pieceId: number,
  piecesById: Map<number, PatternPiece>,
  uvMaps: Map<number, UvLinearMap> | undefined,
): Vec2 | undefined {
  const piece = piecesById.get(pieceId)
  const source = piecesById.get(piece?.templateId ?? pieceId)?.direction
  if (!source) return undefined
  const grain: Vec2 = [source[1][0] - source[0][0], source[1][1] - source[0][1]]
  const map = uvMaps?.get(pieceId)
  const [du, dv] = map ? applyUvMap(map, grain) : grain
  const len = Math.hypot(du, dv)
  return len > 1e-6 ? [du / len, dv / len] : undefined
}