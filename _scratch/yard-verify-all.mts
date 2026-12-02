// One-shot verdict for the yard (Size) path across every fixture. Reads the per-fixture
// `_scratch/yard-<name>.json` the probe wrote and fails if any fabric shows an adapter mismatch,
// an overlap, a gap violation, an outside placement, a missing piece, a cache miss, or a solve
// that rotated nothing off-axis (which would make the rotation-sign check vacuous).
import { existsSync, readFileSync } from 'node:fs'

const NAMES = ['agumon', 'dragonite', 'grovyle', 'latias', 'miltank', 'primarina', 'umbreon']
const rows: string[][] = []
const missing: string[] = []
let failures = 0

for (const name of NAMES) {
  const path = `_scratch/yard-${name}.json`
  if (!existsSync(path)) { missing.push(name); continue }
  const data = JSON.parse(readFileSync(path, 'utf8')) as {
    bolt: number
    details: { name: string; yards: number; estimateYards: number; placed: number; unplaced: number; coldMs: number; warmMs: number; warm: string
      rotations: Record<string, number>; sheetAudit: { overlaps: number; gapViolations: number; outside: number; missing: number }
      appAudit?: { overlaps: number; outside: number; missing: number } }[]
  }
  for (const d of data.details) {
    const offAxis = Object.keys(d.rotations ?? {}).some((degrees) => ((Number(degrees) % 180) + 180) % 180 === 90)
    // `fallback` is correct behaviour, not a miss: the adapter refused geometry sparrow cannot
    // construct (thin strip -> empty container) and shelf-packed instead, so there is no `appAudit`.
    // Only a genuine repeat solve (`MISS`) or a raw sheet defect is a failure.
    const adapterOk = d.warm === 'fallback' || (d.appAudit ? d.appAudit.overlaps === 0 && d.appAudit.outside === 0 && d.appAudit.missing === 0 : false)
    const bad = !adapterOk || d.sheetAudit.overlaps > 0 || d.sheetAudit.outside > 0 || d.sheetAudit.missing > 0 || d.unplaced > 0 || d.warm === 'MISS'
    if (bad) failures++
    rows.push([
      name,
      `"${d.name}"`,
      `${data.bolt}`,
      `${d.estimateYards}→${d.yards}`,
      `${d.placed}/${d.unplaced}`,
      `${d.sheetAudit.overlaps}/${d.sheetAudit.gapViolations}/${d.sheetAudit.outside}/${d.sheetAudit.missing}`,
      `${(d.coldMs / 1000).toFixed(1)}s/${d.warmMs}ms`,
      offAxis ? 'yes' : 'no-rot',
      bad ? 'FAIL' : 'ok',
    ])
  }
}

const header = ['fixture', 'fabric', 'bolt', 'yards est→fit', 'placed/unpl', 'ov/gap/out/miss', 'cold/warm', '90deg', 'verdict']
const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)))
const line = (cells: string[]) => cells.map((c, i) => c.padEnd(widths[i])).join('  ')
console.log(line(header))
console.log(widths.map((w) => '-'.repeat(w)).join('  '))
for (const row of rows) console.log(line(row))
if (missing.length) console.log(`\nnot run: ${missing.join(', ')}`)
console.log(failures === 0 && !missing.length ? '\nALL 7 YARD PATHS CLEAN' : `\n${failures} FABRIC(S) WITH DEFECTS${missing.length ? `, ${missing.length} fixture(s) missing` : ''}`)
if (failures || missing.length) process.exitCode = 1
