import { DataTexture, LinearMipmapLinearFilter, NearestFilter, RGBAFormat, RepeatWrapping } from 'three'

// Pure strand-noise generation, ported unchanged from the validated clone (sdd-workspace/fur-clone/
// fur-core.mjs). No three.js in the math below, so buildStrandNoise/valueNoiseField stay unit-testable
// in node; only createFurNoiseTexture touches a three type, and DataTexture needs no GL context.

/** Deterministic 32-bit PRNG. Same seed => same texture, so the coat never shimmers between rebuilds. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return function rand() {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

/** Seed shared by the strand texture and the density→cut percentiles so they stay in sync. */
export const FUR_NOISE_SEED = 7

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

/**
 * Tileable value noise: a `cells` x `cells` grid of random values, smoothstep-interpolated up to
 * `size` x `size`. Wraps at the edges, so RepeatWrapping tiles it without a visible seam. 0..1.
 */
export function valueNoiseField(size: number, cells: number, rand: () => number): Float32Array {
  const grid = new Float32Array(cells * cells)
  for (let i = 0; i < grid.length; i++) grid[i] = rand()

  const out = new Float32Array(size * size)
  const cell = size / cells
  for (let y = 0; y < size; y++) {
    const gy = Math.floor(y / cell)
    const ty = smoothstep(0, 1, (y - gy * cell) / cell)
    const r0 = (gy % cells) * cells
    const r1 = ((gy + 1) % cells) * cells
    for (let x = 0; x < size; x++) {
      const gx = Math.floor(x / cell)
      const tx = smoothstep(0, 1, (x - gx * cell) / cell)
      const c0 = gx % cells
      const c1 = (gx + 1) % cells
      const a = grid[r0 + c0], b = grid[r0 + c1], c = grid[r1 + c0], d = grid[r1 + c1]
      out[y * size + x] = (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty
    }
  }
  return out
}

/**
 * The strand map, RGBA8: R = how far up the pile this strand reaches (bimodal undercoat vs guard
 * hairs), G = per-strand shade multiplier, B = per-texel dither for the length cut. Blob scale is
 * load bearing (measured against the reference in the clone: R neighbour-delta ~0.17, G mean ~0.97)
 * - much finer reads as static, much coarser reads as clumps instead of individual hairs.
 */
export function buildStrandNoise({ size = 256, rand = mulberry32(1) }: { size?: number; rand?: () => number } = {}): { size: number; data: Uint8Array } {
  const coarse = valueNoiseField(size, 64, rand)
  const fine = valueNoiseField(size, 128, rand)
  const shade = valueNoiseField(size, 128, rand)
  // cells == size puts one random value in each texel: white noise, which is what dither wants.
  const dither = valueNoiseField(size, size, rand)
  const data = new Uint8Array(size * size * 4)

  // Take the shade cut from the field's own distribution so the dark-strand fraction stays ~8%.
  const sorted = Float32Array.from(shade).sort()
  const shadeCut = sorted[Math.floor(size * size * 0.08)]

  for (let i = 0; i < size * size; i++) {
    // Blending octaves shrinks the distribution, so stretch it back before thresholding.
    const blob = clamp01(0.5 + 1.5 * (0.5 * coarse[i] + 0.5 * fine[i] - 0.5))
    // Three length classes with crisp edges -> undercoat, mid, guard hairs. A strand has one length.
    const length = clamp01(0.06 + 0.66 * smoothstep(0.42, 0.54, blob) + 0.34 * smoothstep(0.56, 0.7, blob))
    const shadeMul = 0.63 + 0.37 * smoothstep(shadeCut * 0.85, shadeCut * 1.15, shade[i])
    data[i * 4] = Math.round(length * 255)
    data[i * 4 + 1] = Math.round(shadeMul * 255)
    data[i * 4 + 2] = Math.round(clamp01(dither[i]) * 255)
    data[i * 4 + 3] = 255
  }
  return { size, data }
}

/** The strand map as a tileable, mip-mapped GPU texture. Nearest magnification keeps strands crisp up close. */
export function createFurNoiseTexture(seed = FUR_NOISE_SEED): DataTexture {
  const { size, data } = buildStrandNoise({ size: 256, rand: mulberry32(seed) })
  const tex = new DataTexture(data, size, size, RGBAFormat)
  tex.wrapS = RepeatWrapping
  tex.wrapT = RepeatWrapping
  tex.magFilter = NearestFilter
  tex.minFilter = LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}
