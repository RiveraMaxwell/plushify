import type { SimMesh } from '../sim/build'

/** Seam and stitch segments as shared-vertex pairs, in the same index space as the simulation. */
export function buildSeamPairs(mesh: SimMesh): Uint32Array {
  const pairs: number[] = []
  const edges = mesh.edges
  for (let edge = 0; edge < mesh.boundary.length; edge++) {
    if (!mesh.boundary[edge]) continue
    pairs.push(edges[edge * 2], edges[edge * 2 + 1])
  }
  for (let stitch = 0; stitch < mesh.stitches.length; stitch++) pairs.push(mesh.stitches[stitch])
  return new Uint32Array(pairs)
}

/** Expand shared-vertex positions into one segment buffer the line geometry can hold. */
export function writeSeamPositions(target: Float32Array, pairs: Uint32Array, positions: Float32Array): void {
  for (let pair = 0; pair < pairs.length / 2; pair++) {
    const a = pairs[pair * 2] * 3, b = pairs[pair * 2 + 1] * 3
    const base = pair * 6
    target[base] = positions[a]; target[base + 1] = positions[a + 1]; target[base + 2] = positions[a + 2]
    target[base + 3] = positions[b]; target[base + 4] = positions[b + 1]; target[base + 5] = positions[b + 2]
  }
}
