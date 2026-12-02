import { describe, expect, it } from 'vitest'
import { buildSimMesh } from './build'
import { PlushSolver } from './solver'
import type { MeshFace, ProjectModel, Vec2, Vec3 } from '../import/types'

/**
 * Watertight UV sphere, wound outward (asserted in the first test). Rings run from the north pole down.
 * Not a plush shape, but it is closed, so volume and stitches can be checked exactly.
 */
function sphere(rings = 16, segments = 20): ProjectModel {
  const vertices: Vec3[] = [[0, -1, 0]]
  const uvs: Vec2[] = [[0, 0]]
  const ringStart: number[] = []
  for (let ring = 1; ring < rings; ring++) {
    ringStart[ring] = vertices.length
    const phi = (Math.PI * ring) / rings
    for (let segment = 0; segment < segments; segment++) {
      const theta = (2 * Math.PI * segment) / segments
      vertices.push([Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)])
      uvs.push([segment / segments, ring / rings])
    }
  }
  const top = vertices.length
  vertices.push([0, 1, 0])
  uvs.push([0, 1])
  const at = (ring: number, segment: number) => ringStart[ring] + (segment % segments)

  const faces: MeshFace[] = []
  const push = (a: number, b: number, c: number) => faces.push({ vertices: [a, b, c], uvs: [a, b, c], pieceId: 0, seamMask: 0 })
  for (let segment = 0; segment < segments; segment++) push(top, at(1, segment + 1), at(1, segment))
  for (let ring = 1; ring < rings - 1; ring++) {
    for (let segment = 0; segment < segments; segment++) {
      const upper = at(ring, segment), upperNext = at(ring, segment + 1)
      const lower = at(ring + 1, segment), lowerNext = at(ring + 1, segment + 1)
      push(upper, lowerNext, lower)
      push(upper, upperNext, lowerNext)
    }
  }
  for (let segment = 0; segment < segments; segment++) push(0, at(rings - 1, segment), at(rings - 1, segment + 1))
  return { vertices, uvs, faces, originalSize: [2, 2, 2] }
}

/** The same sphere cut into two hemispheres whose equator vertices are duplicated — a sewn seam. */
function splitSphere(): ProjectModel {
  const source = sphere()
  const count = source.vertices.length
  return {
    vertices: [...source.vertices, ...source.vertices.map((vertex): Vec3 => [vertex[0], vertex[1], vertex[2]])],
    uvs: [...source.uvs, ...source.uvs.map((uv): Vec2 => [uv[0], uv[1]])],
    faces: source.faces.map((face) => {
      const centroidY = face.vertices.reduce((sum, id) => sum + source.vertices[id][1], 0) / 3
      const offset = centroidY >= 0 ? 0 : count
      return {
        ...face,
        vertices: face.vertices.map((id) => id + offset) as [number, number, number],
        uvs: face.uvs.map((id) => id + offset) as [number, number, number],
      }
    }),
    originalSize: source.originalSize,
  }
}

function quad(): ProjectModel {
  return {
    vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]],
    uvs: [[0, 0], [1, 0], [0, 1], [1, 1]],
    faces: [
      { vertices: [0, 1, 2], uvs: [0, 1, 2], pieceId: 0, seamMask: 0 },
      { vertices: [1, 3, 2], uvs: [1, 3, 2], pieceId: 0, seamMask: 0 },
    ],
    originalSize: [1, 1, 0],
  }
}

function positionsOf(model: ProjectModel): Float32Array {
  return new Float32Array(model.vertices.flat())
}

describe('buildSimMesh', () => {
  it('finds outward winding, no false stitches and the exact sphere volume', () => {
    const model = sphere()
    const mesh = buildSimMesh(model)
    const positions = positionsOf(model)
    const indices = mesh.indices

    let outward = 0
    for (let face = 0; face < indices.length / 3; face++) {
      const a = indices[face * 3], b = indices[face * 3 + 1], c = indices[face * 3 + 2]
      const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2]
      const ux = positions[b * 3] - ax, uy = positions[b * 3 + 1] - ay, uz = positions[b * 3 + 2] - az
      const vx = positions[c * 3] - ax, vy = positions[c * 3 + 1] - ay, vz = positions[c * 3 + 2] - az
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
      outward += nx * ax + ny * ay + nz * az > 0 ? 1 : 0
    }
    expect(outward).toBe(indices.length / 3)

    expect(mesh.stitches.length).toBe(0)
    expect(mesh.boundary.reduce((sum, flag) => sum + flag, 0)).toBe(0)
    expect(Math.abs(mesh.volume0 - (4 / 3) * Math.PI)).toBeLessThan(0.2)
  })

  it('pairs duplicated equator vertices into stitches', () => {
    const mesh = buildSimMesh(splitSphere())
    expect(mesh.stitches.length / 2).toBeGreaterThanOrEqual(14)
    expect(mesh.boundary.reduce((sum, flag) => sum + flag, 0)).toBeGreaterThan(0)
  })
})

function meanEdgeLength(solver: PlushSolver): number {
  const edges = solver.mesh.edges
  let total = 0
  for (let edge = 0; edge < edges.length / 2; edge++) {
    const a = edges[edge * 2] * 3, b = edges[edge * 2 + 1] * 3
    total += Math.hypot(
      solver.positions[a] - solver.positions[b],
      solver.positions[a + 1] - solver.positions[b + 1],
      solver.positions[a + 2] - solver.positions[b + 2],
    )
  }
  return total / (edges.length / 2)
}

describe('PlushSolver', () => {
  it('stuffs up toward the pattern and never past it', () => {
    const mesh = buildSimMesh(sphere())
    const solver = new PlushSolver(mesh, { stuffing: 1, seamPull: 0, softness: 0.45, gravity: 0 })
    solver.settle(200)
    const ratio = solver.volume() / mesh.volume0
    expect(Number.isFinite(ratio)).toBe(true)
    // Hard product rule: the plush may never inflate past the shape it was modelled at.
    expect(ratio).toBeLessThan(1.01)
    // And it must actually fill the cloth it was cut from.
    expect(ratio).toBeGreaterThan(Math.min(1, mesh.patternScale ** 3) * 0.85)
  })

  it('deflates below the imported volume at low stuffing', () => {
    const mesh = buildSimMesh(sphere())
    const solver = new PlushSolver(mesh, { stuffing: 0, seamPull: 0, softness: 0.45, gravity: 0 })
    solver.settle(200)
    expect(solver.volume() / mesh.volume0).toBeLessThan(0.95)
  })

  it('never lets a vertex fall through the floor', () => {
    const mesh = buildSimMesh(sphere())
    const solver = new PlushSolver(mesh, { stuffing: 0.6, seamPull: 0.3, softness: 0.6, gravity: 2 })
    for (let step = 0; step < 60; step++) solver.step()
    let minY = Infinity
    for (let vertex = 0; vertex < solver.positions.length; vertex += 3) minY = Math.min(minY, solver.positions[vertex + 1])
    expect(minY).toBeGreaterThanOrEqual(mesh.floorY - 1e-6)
    expect(Number.isFinite(solver.positions[0])).toBe(true)
  })

  it('keeps the fabric near-inextensible at either end of the softness slider', () => {
    const mesh = buildSimMesh(sphere())
    for (const softness of [0, 1]) {
      const solver = new PlushSolver(mesh, { stuffing: 0.5, seamPull: 0.3, softness, gravity: 1 })
      solver.settle(200)
      for (let step = 0; step < 120; step++) solver.step(1 / 30, 4)
      let worst = 0
      for (let edge = 0; edge < mesh.rest.length; edge++) {
        if (mesh.rest[edge] <= 1e-9) continue
        const a = mesh.edges[edge * 2] * 3, b = mesh.edges[edge * 2 + 1] * 3
        worst = Math.max(worst, Math.hypot(
          solver.positions[a] - solver.positions[b],
          solver.positions[a + 1] - solver.positions[b + 1],
          solver.positions[a + 2] - solver.positions[b + 2],
        ) / mesh.rest[edge])
      }
      expect(worst).toBeLessThan(1.2)
      expect(Number.isFinite(solver.positions[0])).toBe(true)
    }
  })

  it('keeps sewn panels together while they inflate', () => {
    const mesh = buildSimMesh(splitSphere())
    const solver = new PlushSolver(mesh, { stuffing: 0.8, seamPull: 0.4, softness: 0.45, gravity: 0 })
    solver.settle(200)
    let worst = 0
    for (let pair = 0; pair < mesh.stitches.length / 2; pair++) {
      const a = mesh.stitches[pair * 2] * 3, b = mesh.stitches[pair * 2 + 1] * 3
      worst = Math.max(worst, Math.hypot(
        solver.positions[a] - solver.positions[b],
        solver.positions[a + 1] - solver.positions[b + 1],
        solver.positions[a + 2] - solver.positions[b + 2],
      ))
    }
    expect(worst).toBeLessThan(0.02)
  })

  it('adds fabric along seams as seam pull rises', () => {
    const slack = new PlushSolver(buildSimMesh(quad()), { stuffing: 0.5, seamPull: 0, softness: 0.2, gravity: 0 })
    const pulled = new PlushSolver(buildSimMesh(quad()), { stuffing: 0.5, seamPull: 1, softness: 0.2, gravity: 0 })
    slack.settle(120)
    pulled.settle(120)
    expect(meanEdgeLength(pulled)).toBeGreaterThan(meanEdgeLength(slack) * 1.05)
    expect(Number.isFinite(meanEdgeLength(pulled))).toBe(true)
    // An open sheet encloses no volume, so buildSimMesh must disable the volume term.
    expect(pulled.mesh.volume0).toBeLessThan(1e-12)
  })
})
