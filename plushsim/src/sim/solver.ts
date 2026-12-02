import { meshVolume, type SimMesh } from './build'

export interface SimParams {
  /** 0 = slack and floppy, 1 = as imported. The sewn pattern is the ceiling; stuffing cannot pass it. */
  stuffing: number
  /** Extra fabric gathered along each seam, 0–1. Raises the ruffles. */
  seamPull: number
  /** 0 = stiff fabric, 1 = very soft. */
  softness: number
  /** Downward acceleration in model units per second squared, 0–2. */
  gravity: number
}

/**
 * Gravity is a real slider again: the stuffing holds the pose (`holdShape`), so a pull deforms the
 * plush instead of pancaking it. Measured on the sample over 300 ticks at gravity 0.4: 1 % of height
 * lost at stuffing 1, 6 % at stuffing 0, 17 % for an empty shell at softness 1 — and every case
 * returns to its settled height once gravity is back to 0.
 */
export const DEFAULT_PARAMS: SimParams = { stuffing: 0.5, seamPull: 0.3, softness: 0.45, gravity: 0.5 }

/**
 * Target volume as a multiple of the imported model's own volume.
 *
 * The sewn pattern is the ceiling, not the model: edges are pinned to the length they were cut to
 * (measured flat/model ratio on the sample: 1.01 at the median), so the shell cannot hold much more
 * than the volume the model already has. Asking for 1.5 V0 made the volume term grind against
 * inextensible edges forever. 0.85 is a visibly slack, under-filled plush; 1.0 is the imported shape.
 */
export function stuffingVolume(stuffing: number): number {
  return 0.85 + 0.15 * stuffing
}

const DAMPING = 0.98
const STITCH_COMPLIANCE = 1e-7
// Woven fabric stretches by a percent or so and then stops. 1e-6 is effectively rigid at 30 Hz
// (alpha 9e-4), so no edge ever grows past the pattern it was cut from. Softness does not touch this.
const STRETCH_COMPLIANCE = 1e-6
// How hard the stuffing pulls the surface back to the shape it settled into, per step. This is the
// only term that resists squash: a flattened plush has the same volume, so the volume constraint is
// blind to it, and stretch constraints are happy to fold.
const HOLD_MIN = 0.01
const HOLD_MAX = 0.06
const SEAM_EXCESS = 0.12
const FLOOR_FRICTION = 0.4
const VOLUME_STIFFNESS = 0.35
const GOLDEN_ANGLE = 2.399963229728653

/**
 * XPBD on the sewn mesh: distance constraints over the flat pattern, zero-length stitches across
 * panel seams, a global volume constraint for the air in the stuffing, and an elastic memory of the
 * settled shape for the fibre.
 */
export class PlushSolver {
  readonly mesh: SimMesh
  readonly positions: Float32Array
  params: SimParams

  private readonly previous: Float32Array
  private readonly rest: Float32Array
  private readonly lambdaEdge: Float32Array
  private readonly lambdaStitch: Float32Array
  private readonly stuffRest: Float32Array
  private readonly gradient: Float32Array
  /** Largest volume the sewn pattern can hold: V0, scaled down when the pattern is smaller than the model. */
  private readonly volumeCap: number
  private volumeTarget: number

  constructor(mesh: SimMesh, params: SimParams = DEFAULT_PARAMS) {
    this.mesh = mesh
    this.params = { ...params }
    this.positions = mesh.positions.slice()
    this.previous = this.positions.slice()
    this.rest = mesh.rest.slice()
    this.lambdaEdge = new Float32Array(mesh.rest.length)
    this.lambdaStitch = new Float32Array(mesh.stitches.length / 2)
    this.stuffRest = mesh.positions.slice()
    this.gradient = new Float32Array(this.positions.length)
    this.volumeCap = mesh.volume0 * Math.min(1, mesh.patternScale ** 3)
    this.volumeTarget = this.volumeCap * stuffingVolume(this.params.stuffing)
    this.applyRestLengths()
    this.seedRuffles()
  }

  setParams(patch: Partial<SimParams>): void {
    const seamChanged = patch.seamPull !== undefined && patch.seamPull !== this.params.seamPull
    Object.assign(this.params, patch)
    if (seamChanged) this.applyRestLengths()
    this.volumeTarget = this.volumeCap * stuffingVolume(this.params.stuffing)
  }

  /** Back to the imported shape. */
  reset(): void {
    this.positions.set(this.mesh.positions)
    this.previous.set(this.mesh.positions)
    this.stuffRest.set(this.mesh.positions)
    this.lambdaEdge.fill(0)
    this.lambdaStitch.fill(0)
  }

  step(dt = 1 / 30, iterations = 4): void {
    // XPBD multipliers are per-timestep accumulators. Carrying them across frames turns them into a
    // force integrator: at the soft end of the softness slider the -alpha*lambda term takes over and
    // the surface detonates. Reset them every step, before the first solve.
    this.lambdaEdge.fill(0)
    this.lambdaStitch.fill(0)
    this.predict(dt)
    this.relax(dt, iterations, true)
    this.holdShape()
    this.collideFloor()
    if (!Number.isFinite(this.positions[0]) || !Number.isFinite(this.positions[this.positions.length - 1])) this.reset()
  }

  /**
   * Constraint relaxation. The floor is part of the loop, not a final pass: the volume projection
   * pushes the belly outward (down, at the bottom) on every iteration, so a contact applied once at the
   * end lops off whatever was pushed below the floor since — and that clipped, flattened band is
   * exactly the geometry the next settle would record as the plush's own shape.
   */
  private relax(dt: number, iterations: number, contact: boolean): void {
    for (let iteration = 0; iteration < iterations; iteration++) {
      this.solveDistance(dt)
      this.solveStitches(dt)
      // The volume term is global and the expensive one: half rate is visually identical.
      if (iteration % 2 === 0) this.solveVolume()
      if (contact) this.collideFloor()
    }
  }

  /**
   * One long Gauss-Seidel pass; used after an import or a big parameter change.
   *
   * Starts from the stuffing's own memory and relaxes with no gravity and no floor, so the silhouette
   * that becomes the new memory is the one the pattern and the fill level ask for. Snapshotting a shape
   * the floor had already clipped made this ratchet: every Settle flattened the bottom a little more,
   * the body got shorter, the floor ate a higher band, until only the top was left round.
   */
  settle(iterations = 200): void {
    const half = Math.max(1, iterations >> 1)
    this.positions.set(this.stuffRest)
    this.previous.set(this.stuffRest)
    this.lambdaEdge.fill(0)
    this.lambdaStitch.fill(0)
    this.relax(1 / 30, half, false)
    this.stuffRest.set(this.positions)
    this.previous.set(this.positions)
    // Then let gravity and the floor deform that silhouette, as they will in the live sim.
    this.step(1 / 30, half)
    // The relaxation moved positions a long way in one step; without this the next frame reads that
    // whole displacement as velocity and the mesh launches.
    this.previous.set(this.positions)
  }

  volume(): number {
    return meshVolume(this.positions, this.mesh.indices)
  }

  private predict(dt: number): void {
    const invDt = 1 / dt
    const g = -this.params.gravity
    const p = this.positions, previous = this.previous
    for (let i = 0; i < p.length; i += 3) {
      for (let axis = 0; axis < 3; axis++) {
        const index = i + axis
        const velocity = (p[index] - previous[index]) * invDt * DAMPING
        previous[index] = p[index]
        p[index] += velocity * dt + (axis === 1 ? g * dt * dt : 0)
      }
    }
  }

  private solveDistance(dt: number): void {
    const alpha = STRETCH_COMPLIANCE / (dt * dt)
    const p = this.positions, edges = this.mesh.edges, rest = this.rest, lambda = this.lambdaEdge
    for (let e = 0; e < rest.length; e++) {
      const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3
      const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2]
      const length = Math.sqrt(dx * dx + dy * dy + dz * dz)
      if (length < 1e-9) continue
      const constraint = length - rest[e]
      const delta = (-constraint - alpha * lambda[e]) / (2 + alpha)
      lambda[e] += delta
      const scale = delta / length
      p[a] -= scale * dx; p[a + 1] -= scale * dy; p[a + 2] -= scale * dz
      p[b] += scale * dx; p[b + 1] += scale * dy; p[b + 2] += scale * dz
    }
  }

  private solveStitches(dt: number): void {
    const alpha = STITCH_COMPLIANCE / (dt * dt)
    const p = this.positions, stitches = this.mesh.stitches, lambda = this.lambdaStitch
    for (let s = 0; s < lambda.length; s++) {
      const a = stitches[s * 2] * 3, b = stitches[s * 2 + 1] * 3
      const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2]
      const length = Math.sqrt(dx * dx + dy * dy + dz * dz)
      if (length < 1e-9) continue
      const delta = (-length - alpha * lambda[s]) / (2 + alpha)
      lambda[s] += delta
      const scale = delta / length
      p[a] -= scale * dx; p[a + 1] -= scale * dy; p[a + 2] -= scale * dz
      p[b] += scale * dx; p[b + 1] += scale * dy; p[b + 2] += scale * dz
    }
  }

  /**
   * C = V − target, with the gradient of V accumulated per vertex as normal · area / 3.
   *
   * Deliberately a *soft* projection. A hard one (alpha = 0) never converges in the 4 iterations a
   * frame gets, so it leaves a permanent outward correction that the velocity pass reads back as
   * momentum: the mesh pumps itself apart within a second. This term is the air: it sets the fill level,
   * it is bilateral, and `holdShape` is what gives the stuffing its shape memory.
   */
  private solveVolume(): void {
    const target = this.volumeTarget
    if (!(target > 1e-12)) return
    const p = this.positions, indices = this.mesh.indices, gradient = this.gradient
    gradient.fill(0)
    let volume = 0
    for (let face = 0; face < indices.length / 3; face++) {
      const a = indices[face * 3] * 3, b = indices[face * 3 + 1] * 3, c = indices[face * 3 + 2] * 3
      const bx = p[b] - p[a], by = p[b + 1] - p[a + 1], bz = p[b + 2] - p[a + 2]
      const cx = p[c] - p[a], cy = p[c + 1] - p[a + 1], cz = p[c + 2] - p[a + 2]
      const nx = (by * cz - bz * cy) / 6
      const ny = (bz * cx - bx * cz) / 6
      const nz = (bx * cy - by * cx) / 6
      volume += p[a] * nx + p[a + 1] * ny + p[a + 2] * nz
      gradient[a] += nx; gradient[a + 1] += ny; gradient[a + 2] += nz
      gradient[b] += nx; gradient[b + 1] += ny; gradient[b + 2] += nz
      gradient[c] += nx; gradient[c + 1] += ny; gradient[c + 2] += nz
    }
    const constraint = volume - target
    if (Math.abs(constraint) < 1e-14) return
    let denominator = 0
    for (let i = 0; i < gradient.length; i++) denominator += gradient[i] * gradient[i]
    if (denominator < 1e-20) return
    const delta = (-constraint * VOLUME_STIFFNESS) / denominator
    for (let i = 0; i < p.length; i++) p[i] += delta * gradient[i]
  }

  /**
   * The stuffing, as elastic memory of the shape the plush settled into.
   *
   * A volume constraint cannot stand in for this. Squash is isochoric — the measured pancake,
   * 1.34 x 0.16 x 2.53, is still 1.0 V0 — so a flattened plush satisfies the volume target exactly.
   * Real stuffing is a solid: fibre that springs back. This is shape matching on the surface vertices,
   * the cheapest form of that. Stiffness rises with stuffing and falls with softness, so a slack plush
   * sags and a taut one holds its own silhouette.
   *
   * ponytail: one pull per vertex, no bending/dihedral term. An exact opposite-vertex bending
   * constraint was measured and did not resist the pancake at all (h 0.21 vs 0.15 without it); add a
   * real dihedral solve only if the stuffing pull turns out to flatten creases that should stay round.
   */
  private holdShape(): void {
    const stiffness = HOLD_MIN + (HOLD_MAX - HOLD_MIN) * this.params.stuffing
    const p = this.positions, rest = this.stuffRest
    const k = stiffness * (1 - 0.75 * this.params.softness)
    for (let i = 0; i < p.length; i++) p[i] += (rest[i] - p[i]) * k
  }

  private collideFloor(): void {
    const p = this.positions, previous = this.previous, floor = this.mesh.floorY
    for (let i = 0; i < p.length; i += 3) {
      if (p[i + 1] >= floor) continue
      p[i + 1] = floor
      previous[i] = p[i] - (p[i] - previous[i]) * (1 - FLOOR_FRICTION)
      previous[i + 1] = p[i + 1]
      previous[i + 2] = p[i + 2] - (p[i + 2] - previous[i + 2]) * (1 - FLOOR_FRICTION)
    }
  }

  private applyRestLengths(): void {
    const base = this.mesh.rest, boundary = this.mesh.boundary
    for (let e = 0; e < base.length; e++) {
      this.rest[e] = boundary[e] ? base[e] * (1 + SEAM_EXCESS * this.params.seamPull) : base[e]
    }
  }

  /** Deterministic sub-millimetre offset on seam vertices, so ruffles have a direction to buckle. */
  private seedRuffles(): void {
    const p = this.positions, boundary = this.mesh.boundary, edges = this.mesh.edges
    let sum = 0, count = 0
    for (let e = 0; e < boundary.length; e++) {
      if (!boundary[e]) continue
      const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3
      sum += Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]); count++
    }
    if (!count) return
    const radius = (sum / count) * 0.002
    const seen = new Set<number>()
    for (let e = 0; e < boundary.length; e++) {
      if (!boundary[e]) continue
      for (const vertex of [edges[e * 2], edges[e * 2 + 1]]) {
        if (seen.has(vertex)) continue
        seen.add(vertex)
        const angle = vertex * GOLDEN_ANGLE
        p[vertex * 3] += Math.cos(angle) * radius
        p[vertex * 3 + 2] += Math.sin(angle) * radius
      }
    }
    this.previous.set(p)
  }
}
