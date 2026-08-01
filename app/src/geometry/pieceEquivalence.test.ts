import { describe, expect, it } from 'vitest'
import { findEquivalentPieces } from './pieceEquivalence'
import type { ProjectModel, Vec3 } from '../types/project'

function model(vertices: Vec3[], triangles: Array<[number, number, number]>, groups: number[][]): ProjectModel {
  return {
    vertices,
    uvs: vertices.map(([x, y]) => [x, y]),
    faces: triangles.map((face, id) => ({ vertices: face, uvs: [...face] as [number, number, number], pieceId: groups.findIndex((ids) => ids.includes(id)), seamMask: 7 })),
    originalSize: [1, 1, 1],
  }
}

describe('piece equivalence', () => {
  it('matches translated, rotated, and reflected congruent regions', () => {
    const mesh = model(
      [[0, 0, 0], [2, 0, 0], [0, 1, 0], [5, 0, 0], [5, 2, 0], [4, 0, 0], [-5, 0, 0], [-7, 0, 0], [-5, 1, 0]],
      [[0, 1, 2], [3, 4, 5], [6, 7, 8]],
      [[0], [1], [2]],
    )
    expect(findEquivalentPieces(mesh, [[0], [1], [2]]).map((match) => match?.representativeId)).toEqual([undefined, 0, 0])
  })

  it('rejects triangles with equal perimeter but different edge lengths', () => {
    const mesh = model(
      [[0, 0, 0], [3, 0, 0], [0, 4, 0], [10, 0, 0], [12, 0, 0], [10, 5, 0]],
      [[0, 1, 2], [3, 4, 5]],
      [[0], [1]],
    )
    expect(findEquivalentPieces(mesh, [[0], [1]])[1]).toBeUndefined()
  })

  it('rejects regions with different connectivity', () => {
    const mesh = model(
      [[0, 0, 0], [1, 0, 0], [.5, 1, 0], [.5, .4, 0], [3, 0, 0], [4, 0, 0], [3.5, 1, 0], [4.5, 1, 0]],
      [[0, 1, 3], [1, 2, 3], [2, 0, 3], [4, 5, 6], [5, 7, 6], [7, 4, 6]],
      [[0, 1, 2], [3, 4, 5]],
    )
    expect(findEquivalentPieces(mesh, [[0, 1, 2], [3, 4, 5]])[1]).toBeUndefined()
  })
})