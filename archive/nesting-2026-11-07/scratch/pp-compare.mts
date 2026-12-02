/**
 * Which rotation convention reproduces sparrow's placement? Reconstructs the block twice — once
 * with the app's `fromSparrowSolution`, once with the probe's `baked()` — and audits both with the
 * lab's `auditLayout`. The engine guarantees disjoint placements in its own frame, so the
 * convention that yields 0 overlaps is the correct one, and the other is the bug.
 */
import { readFileSync } from 'node:fs'
import { fromSparrowSolution } from '../app/src/features/print/sparrow/instance'
import { auditLayout } from '../app/src/features/lab/audit'

const name = process.argv[2] ?? 'miltank'
const { input, solution } = JSON.parse(readFileSync(`_scratch/pp-${name}.io.json`, 'utf8'))
const instance = JSON.parse(input)
const stripHeight: number = instance.strip_height
const stripWidth: number = solution.strip_width
const pieces = instance.items.map((item: { shape: { data: [number, number][] } }, id: number) => ({
  key: String(id),
  points: item.shape.data.map(([y, x]) => [x, y] as [number, number]),
}))

const gap = 0.35 // createPrePrintLayout's clearance (PIECE_GAP_CM)

// A: the app's mapping.
const app = fromSparrowSolution(solution, pieces)
const appAudit = auditLayout({
  pieces: app.pieces,
  placements: app.placements,
  gap,
  width: stripHeight,
  height: stripWidth,
})

// B: the probe's mapping — rotation baked with the opposite sign, placed at the origin.
const bakedPieces = [] as { key: string; points: [number, number][] }[]
const bakedPlacements = [] as { key: string; x: number; y: number; bin: number }[]
for (const item of solution.layout.placed_items) {
  const piece = pieces[item.item_id]
  if (!piece) continue
  if (item.transformation.reflected) throw new Error('reflection')
  const radians = (item.transformation.rotation * Math.PI) / 180
  const cos = Math.cos(radians), sin = Math.sin(radians)
  const [along, across] = item.transformation.translation
  bakedPieces.push({ key: piece.key, points: piece.points.map(([x, y]) => [y * sin + x * cos + across, y * cos - x * sin + along] as [number, number]) })
  bakedPlacements.push({ key: piece.key, x: 0, y: 0, bin: 0 })
}
const bakedAudit = auditLayout({ pieces: bakedPieces, placements: bakedPlacements, gap, width: stripHeight, height: stripWidth })

const line = (label: string, audit: ReturnType<typeof auditLayout>) =>
  `${label.padEnd(10)} placed ${audit.placed}  missing ${audit.missing.length}  overlaps ${audit.overlaps}  gapViolations ${audit.gapViolations}  outside ${audit.outside.length}`

console.log(`${name}: strip ${stripHeight.toFixed(1)} (fixed) × ${stripWidth.toFixed(1)} (grown), ${pieces.length} pieces, clearance ${gap}`)
console.log(line('app', appAudit))
console.log(line('probe', bakedAudit))
const worst = (audit: ReturnType<typeof auditLayout>) => audit.samples.slice(0, 3).map((s) => `${s.a}/${s.b} ${s.area.toFixed(1)}cm2 ${s.kind}`).join(', ')
console.log(`app worst:   ${worst(appAudit) || '—'}`)
console.log(`probe worst: ${worst(bakedAudit) || '—'}`)
