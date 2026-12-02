/** Shapes shared by every lab arm: what the nesters eat, what they return. */
export type Point = { x: number; y: number }
/** `points` is the outer loop (what the nesters pack); `loops` is every cut loop, holes included. */
export type Piece2D = { key: string; points: [number, number][]; loops?: [number, number][][] }
export type Placement = { key: string; x: number; y: number; bin: number }
/** What one SVGnest pass returns, in cm and ms. */
export type SvgNestResult = {
  placements: Placement[]
  unplaced: string[]
  binCount: number
  fitness: number
  ordering: string
  nfpCount: number
  nfpMs: number
  placeMs: number
}

