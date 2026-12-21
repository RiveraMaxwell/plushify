import type { ProjectModel, Vec2, Vec3 } from '../types/project'

/**
 * Least-squares conformal map (LSCM) — a real flattener for one mesh component.
 *
 * Minimizes total conformal (angle) distortion when laying a 3D triangle patch flat. Unlike the
 * planar axis-drop in `seams.ts` (`projectComponent`), this actually unrolls curvature: a curved
 * belly becomes a slightly lens-shaped panel instead of being squashed onto one plane, so silhouette
 * faces keep their UV area instead of collapsing to a line.
 *
 * Discrete conformal condition (Levy et al.): per triangle, with local 2D coords of b,c relative to
 * a, the UV triangle must be *similar* to the 3D one — `(z2 - z1)·U0 - z2·U1 + z1·U2 = 0`, a complex
 * equation linear in the complex UV unknowns. Two real rows per triangle, area-weighted. Assemble
 * into a sparse least-squares system, pin two vertices to fix the similarity (translation + rotation
 * + scale), solve the normal equations with Conjugate Gradient. Global least-squares means every
 * vertex is pulled by all its triangles — this avoids the shared-vertex over-constraining that made
 * the earlier BFS unfold (tried and reverted) fail. See `Stretch heatmap/…-root-cause.md` §13 and
 * `docs/stretch-heatmap-all-red-fix-plan.md` (LSCM = the recommended option B).
 *
 * Shipped path: `seams.ts` uses this for pieces that lose their authored UV island.
 */

/** Flatten one component's faces to UV with a least-squares conformal map, origin at min corner. */
export function flattenLscm(model: ProjectModel, faceIds: number[]): Map<number, Vec2> | undefined {
  const index = new Map<number, number>()
  const authoredUvBySlot = new Map<number, Vec2>()
  const triangles: Triangle[] = []
  let area = 0
  for (const faceId of faceIds) {
    const face = model.faces[faceId]
    if (!face) continue
    const [va, vb, vc] = face.vertices.map((id) => model.vertices[id]) as [Vec3, Vec3, Vec3]
    const ab = sub3(vb, va), ac = sub3(vc, va)
    const n = cross3(ab, ac)
    const triArea = norm3(n) / 2
    if (!(triArea > AREA_MIN)) continue // degenerate: no conformal information
    area += triArea
    // Orthonormal frame: e1 along ab, e2 in-plane perpendicular to it. Both must be UNIT —
    // `n` has magnitude 2·area, so it must be normalized before building e2, or every local
    // 2D coordinate is scaled wrong along the in-plane perpendicular (the flat-axis-aligned
    // test passed only because |n| happened to be 1 there).
    const nHat = scale3(n, 1 / norm3(n))
    const e1 = scale3(ab, 1 / norm3(ab))
    const e2 = cross3(nHat, e1) // unit, orthonormal to e1, in the triangle's plane
    const local = [va, vb, vc].map((p) => [dot3(sub3(p, va), e1), dot3(sub3(p, va), e2)] as Vec2)
    const slots = face.vertices.map((vertexId) => {
      let slot = index.get(vertexId)
      if (slot === undefined) { slot = index.size; index.set(vertexId, slot) }
      return slot
    }) as [number, number, number]
    slots.forEach((slot, corner) => {
      if (!authoredUvBySlot.has(slot)) {
        const uv = model.uvs[face.uvs[corner]]
        if (uv) authoredUvBySlot.set(slot, uv)
      }
    })
    triangles.push({ slots, local, area: triArea })
  }
  if (triangles.length === 0 || area <= AREA_MIN) return undefined

  const anchorA = triangles[0].slots[0]
  const anchorB = triangles[0].slots[1]
  const vertexBySlot = invert(index)
  const vaA = model.vertices[vertexBySlot.get(anchorA)!]
  const vaB = model.vertices[vertexBySlot.get(anchorB)!]
  const anchorDistance = vaA && vaB ? norm3(sub3(vaB, vaA)) : 0
  const pinned = new Map<number, Vec2>([
    [anchorA, [0, 0]],
    [anchorB, [anchorDistance, 0]],
  ])

  // Warm-start CG from the authored UVs, aligned to the pinned anchors. From
  // a zero start the normal equations are too ill-conditioned to converge on
  // real pieces (hundreds of faces): the solver hit its iteration cap and
  // returned a folded map, so nearly every real piece fell back to planar.
  const initial = initialGuess(authoredUvBySlot, anchorA, anchorB, anchorDistance)
  const solution = solveLscm(triangles, index.size, pinned, initial)
  if (!solution) return undefined

  let uvArea = 0
  let positiveArea = 0
  let negativeArea = 0
  for (const triangle of triangles) {
    const p = triangle.slots.map((slot) => solution.get(slot)!)
    const signed = ((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1])) / 2
    uvArea += Math.abs(signed)
    if (signed > 0) positiveArea += signed
    else negativeArea -= signed
  }
  if (!(uvArea > AREA_MIN)) return undefined
  // A folded result (mixed triangle orientations) is not a usable pattern
  // piece: it overlaps itself. This is what a closed component with no seams
  // produces, since no conformal map can lay a closed surface flat. Reject it
  // so the caller falls back instead of silently shipping an overlapping UV.
  // A consistently mirrored patch (all one sign) is fine.
  const minorityArea = Math.min(positiveArea, negativeArea)
  if (minorityArea > 0.01 * uvArea) return undefined
  const scale = Math.sqrt(area / uvArea)
  let minX = Infinity, minY = Infinity
  solution.forEach((uv) => { minX = Math.min(minX, uv[0]); minY = Math.min(minY, uv[1]) })
  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return undefined

  const out = new Map<number, Vec2>()
  index.forEach((slot, vertexId) => {
    const uv = solution.get(slot)!
    out.set(vertexId, [(uv[0] - minX) * scale, (uv[1] - minY) * scale])
  })
  return out
}

const AREA_MIN = 1e-14

type Triangle = { slots: [number, number, number]; local: Vec2[]; area: number }
type Row = { entries: [number, number][]; weight: number }

/**
 * Authored UVs similarity-aligned to the pinned anchors (anchor A at the
 * origin, anchor B on +x at the 3D anchor distance), as a CG warm start.
 * Returns undefined when the authored UVs cannot provide one.
 */
function initialGuess(
  authoredUvBySlot: Map<number, Vec2>,
  anchorA: number,
  anchorB: number,
  anchorDistance: number,
): Map<number, Vec2> | undefined {
  const a = authoredUvBySlot.get(anchorA)
  const b = authoredUvBySlot.get(anchorB)
  if (!a || !b || !(anchorDistance > AREA_MIN)) return undefined
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const length = Math.hypot(dx, dy)
  if (!(length > AREA_MIN)) return undefined
  const cos = dx / length
  const sin = dy / length
  const scale = anchorDistance / length
  const out = new Map<number, Vec2>()
  authoredUvBySlot.forEach((uv, slot) => {
    const x = uv[0] - a[0]
    const y = uv[1] - a[1]
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    out.set(slot, [(x * cos + y * sin) * scale, (-x * sin + y * cos) * scale])
  })
  return out.size ? out : undefined
}

/**
 * Conjugate Gradient on the area-weighted least-squares normal equations for the conformal system.
 * Returns UV per vertex-slot, or undefined if the system is degenerate / does not converge.
 */
function solveLscm(triangles: Triangle[], count: number, pinned: Map<number, Vec2>, initial?: Map<number, Vec2>): Map<number, Vec2> | undefined {
  const size = count * 2
  const rows: Row[] = []
  const isPinned = new Uint8Array(size)
  const pinnedUv = new Float64Array(size)
  pinned.forEach((uv, slot) => {
    isPinned[slot * 2] = 1; pinnedUv[slot * 2] = uv[0]
    isPinned[slot * 2 + 1] = 1; pinnedUv[slot * 2 + 1] = uv[1]
  })

  for (const triangle of triangles) {
    const [i0, i1, i2] = triangle.slots
    const [p0, p1, p2] = triangle.local
    const w = Math.sqrt(triangle.area)
    // z1 = p1-p0, z2 = p2-p0 (complex: dx + i·dy).
    const d1 = sub2(p1, p0)
    const d2 = sub2(p2, p0)
    // Discrete conformal condition (Levy et al. 2002). Per triangle (i,j,k) with complex local
    // coords z and unknown complex UV u, similarity means (u_j-u_i)(z_k-z_i)=(u_k-u_i)(z_j-z_i).
    // Expanding with a=z_j-z_i (edge i->j), b=z_k-z_i (edge i->k):  (b-a)U0 - b U1 + a U2 = 0.
    // A complex coefficient z=(a+i·b) on U=(u+i·v) contributes (u·a - v·b) to the real row
    // and (u·b + v·a) to the imaginary row.
    const coefficients: [number, number, number][] = [
      [i0, d2[0] - d1[0], d2[1] - d1[1]], // U0 coefficient = b - a = z2 - z1
      [i1, -d2[0], -d2[1]],               // U1 coefficient = -b = -z2
      [i2, d1[0], d1[1]],                 // U2 coefficient = a = z1
    ]
    const real: [number, number][] = []
    const imaginary: [number, number][] = []
    for (const [slot, a, b] of coefficients) {
      real.push([slot * 2, a], [slot * 2 + 1, -b])
      imaginary.push([slot * 2, b], [slot * 2 + 1, a])
    }
    rows.push({ weight: w, entries: real })
    rows.push({ weight: w, entries: imaginary })
  }

  // Move pinned unknowns to the right-hand side: A_free·x = -A_pin·x_pin.
  const rhs = Float64Array.from(rows.map((row) => {
    let sum = 0
    row.entries.forEach(([col, value]) => { if (isPinned[col]) sum += value * pinnedUv[col] })
    return -sum * row.weight
  }))
  const weighted = rows.map((row) => ({
    weight: row.weight,
    entries: row.entries.map(([col, value]) => [col, value * row.weight] as [number, number]),
  }))

  const free: number[] = []
  for (let col = 0; col < size; col++) if (!isPinned[col]) free.push(col)
  if (free.length === 0) return undefined
  const slotOf = new Map<number, number>()
  free.forEach((col, slot) => slotOf.set(col, slot))

  const applyFree = (x: Float64Array): Float64Array => {
    const y = new Float64Array(weighted.length)
    for (let r = 0; r < weighted.length; r++) {
      let sum = 0
      for (const [col, value] of weighted[r].entries) {
        const slot = slotOf.get(col)
        if (slot !== undefined) sum += value * x[slot]
      }
      y[r] = sum
    }
    return y
  }
  const applyTranspose = (r: Float64Array): Float64Array => {
    const y = new Float64Array(free.length)
    for (let i = 0; i < weighted.length; i++) {
      const bi = r[i]
      if (bi === 0) continue
      for (const [col, value] of weighted[i].entries) {
        const slot = slotOf.get(col)
        if (slot !== undefined) y[slot] += value * bi
      }
    }
    return y
  }

  const x = new Float64Array(free.length)
  if (initial) {
    free.forEach((col, slot) => {
      const uv = initial.get(Math.floor(col / 2))
      if (uv) x[slot] = uv[col % 2]
    })
  }
  const initialResidual = applyFree(x)
  for (let i = 0; i < initialResidual.length; i++) initialResidual[i] = rhs[i] - initialResidual[i]
  let residual = applyTranspose(initialResidual) // Aᵀ (b - A x0)
  if (!Number.isFinite(dot(residual, residual))) return undefined
  const tolerance = Math.max(1e-12, 1e-14 * dot(residual, residual))
  // Jacobi preconditioner: diagonal of the normal matrix AᵀA for each free column. The free
  // boundary makes the system ill-conditioned, so plain CG stalls near convergence (it hits the
  // iteration cap on a curved dome). Preconditioning makes it converge to machine precision.
  const diag = new Float64Array(free.length)
  for (const row of weighted) {
    for (const [col, value] of row.entries) {
      const slot = slotOf.get(col)
      if (slot !== undefined) diag[slot] += value * value
    }
  }
  const applyPreconditioner = (r: Float64Array): Float64Array => {
    const z = new Float64Array(free.length)
    for (let i = 0; i < free.length; i++) z[i] = diag[i] > 1e-300 ? r[i] / diag[i] : r[i]
    return z
  }
  let iterations = 0
  let z = applyPreconditioner(residual)
  let direction = Float64Array.from(z)
  let rzOld = dot(residual, z)
  for (; iterations < free.length * 4; iterations++) {
    if (rzOld <= tolerance) break
    // CG on the normal equations AᵀA x = Aᵀ b (preconditioned): ap = Aᵀ (A direction).
    const ap = applyTranspose(applyFree(direction))
    const denominator = dot(direction, ap)
    if (!(Math.abs(denominator) > 1e-300)) break
    const alpha = rzOld / denominator
    for (let i = 0; i < x.length; i++) { x[i] += alpha * direction[i]; residual[i] -= alpha * ap[i] }
    z = applyPreconditioner(residual)
    const rzNew = dot(residual, z)
    const beta = rzNew / rzOld
    for (let i = 0; i < direction.length; i++) direction[i] = z[i] + beta * direction[i]
    rzOld = rzNew
  }
  if (!Array.from(x).every(Number.isFinite)) return undefined

  const uv = new Map<number, Vec2>()
  for (let slot = 0; slot < count; slot++) {
    const u = isPinned[slot * 2] ? pinnedUv[slot * 2] : x[slotOf.get(slot * 2)!]
    const v = isPinned[slot * 2 + 1] ? pinnedUv[slot * 2 + 1] : x[slotOf.get(slot * 2 + 1)!]
    if (!Number.isFinite(u) || !Number.isFinite(v)) return undefined
    uv.set(slot, [u, v])
  }
  return uv
}

function invert(index: Map<number, number>): Map<number, number> {
  const bySlot = new Map<number, number>()
  index.forEach((slot, vertexId) => bySlot.set(slot, vertexId))
  return bySlot
}

function sub2(a: Vec2, b: Vec2): Vec2 { return [a[0] - b[0], a[1] - b[1]] }
function dot(a: Float64Array, b: Float64Array): number {
  let sum = 0
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i]
  return sum
}

function sub3(a: Vec3, b: Vec3): Vec3 { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
function cross3(a: Vec3, b: Vec3): Vec3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
function dot3(a: Vec3, b: Vec3): number { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
function norm3(a: Vec3): number { return Math.hypot(a[0], a[1], a[2]) }
function scale3(a: Vec3, s: number): Vec3 { return [a[0] * s, a[1] * s, a[2] * s] }
