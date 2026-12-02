/**
 * The lab's own check: run `app/node_modules/.bin/vite-node nesting/lab/check.ts`.
 *
 * Small, dependency-free, and it fails loudly if the harness stops measuring what it
 * claims: keys collide, the audit stops seeing a real clash, or an arm leaves its sheet.
 */
import assert from 'node:assert/strict'
import { nestContours } from '../../app/src/features/print/contourNest'
import { auditLayout } from './audit'
import { toNestPieces } from './pieces'
import { nestWithSvgNest, type Piece2D, type Placement } from './svgnest'
import { sliceBlock } from './workspace-print'

const square = (size: number, offset = 0): [number, number][] => [
  [offset, offset], [offset + size, offset], [offset + size, offset + size], [offset, offset + size],
]

/** Two identical squares on the same spot: the audit must call that an overlap. */
const a: Piece2D = { key: 'a', points: square(10) }
const b: Piece2D = { key: 'b', points: square(10) }
const stacked: Placement[] = [{ key: 'a', x: 0, y: 0, bin: 0 }, { key: 'b', x: 0, y: 0, bin: 0 }]
assert.equal(auditLayout({ pieces: [a, b], placements: stacked, gap: 0.5, width: 100 }).overlaps, 1, 'audit missed a full overlap')

/** 0.3 cm apart with a 0.5 cm requirement is a gap violation, not an overlap. */
const near: Placement[] = [{ key: 'a', x: 0, y: 0, bin: 0 }, { key: 'b', x: 10.3, y: 0, bin: 0 }]
const nearAudit = auditLayout({ pieces: [a, b], placements: near, gap: 0.5, width: 100 })
assert.equal(nearAudit.overlaps, 0, 'a 0.3 cm gap is not an overlap')
assert.equal(nearAudit.gapViolations, 1, 'audit missed a 0.3 cm gap against a 0.5 cm requirement')

/** 0.6 cm apart passes. */
assert.equal(auditLayout({ pieces: [a, b], placements: [{ key: 'a', x: 0, y: 0, bin: 0 }, { key: 'b', x: 10.6, y: 0, bin: 0 }], gap: 0.5, width: 100 }).gapViolations, 0)

/** Pieces on different bins never clash, even at identical coordinates. */
assert.equal(auditLayout({ pieces: [a, b], placements: [{ key: 'a', x: 0, y: 0, bin: 0 }, { key: 'b', x: 0, y: 0, bin: 1 }], gap: 0.5, width: 100 }).overlaps, 0)

/** Leaving the sheet is reported. */
assert.deepEqual(auditLayout({ pieces: [a], placements: [{ key: 'a', x: 95, y: 0, bin: 0 }], gap: 0.5, width: 100 }).outside, ['a'])

/** Both real arms place a 4-square set inside a 30 × 20 bin without crossing. */
const set: Piece2D[] = [0, 1, 2, 3].map((index) => ({ key: `s${index}`, points: square(8) }))
const clean = (pieces: Piece2D[], placements: Placement[]) => {
  const audit = auditLayout({ pieces, placements, gap: 0.5, width: 30, height: 20 })
  return { placed: audit.placed, missing: audit.missing, outside: audit.outside, overlaps: audit.overlaps, gapViolations: audit.gapViolations }
}
const contour = nestContours({ pieces: toNestPieces(set), bin: { width: 30, height: 20 }, gap: 0.5, margin: 1 })
assert.equal(contour.unplaced.length, 0, 'contour arm left pieces unplaced in a bin that fits them')
assert.deepEqual(clean(set, contour.placements), { placed: 4, missing: [], outside: [], overlaps: 0, gapViolations: 0 })

const svg = nestWithSvgNest(set, { binWidth: 30, binHeight: 20, gap: 0.5 })
assert.equal(svg.unplaced.length, 0, 'svgnest arm left pieces unplaced in a bin that fits them')
assert.deepEqual(clean(set, svg.placements), { placed: 4, missing: [], outside: [], overlaps: 0, gapViolations: 0 })

/** A block sliced into pages: a piece on a seam lands on both pages, shifted by one step. */
const slicedSet: Piece2D[] = [0, 1, 2, 3].map((index) => ({ key: `q${index}`, points: square(8) }))
const sliced = sliceBlock(
  [{ key: 'q0', x: 0, y: 0 }, { key: 'q1', x: 9, y: 0 }, { key: 'q2', x: 0, y: 9 }, { key: 'q3', x: 9, y: 9 }],
  slicedSet,
  { columns: 1, usableWidth: 20, usableHeight: 10, margin: 0, overlap: 0.5, usedHeight: 17 },
)
assert.equal(sliced.cells, 2, 'a 17 cm sheet of 10 cm pages is two pages, not ' + sliced.cells)
assert.equal(sliced.cut, 2, 'the two pieces crossing the 9.5 cm seam must be counted as cut')
assert.equal(sliced.placements.length, 6, 'a cut piece must appear on both pages (2 extra placements)')
assert.equal(sliced.placements.find((placement) => placement.bin === 1)!.y, -0.5, 'page 2 must offset its slice by one step')

console.log('ok - audit sees overlaps, gap violations, out-of-bounds, and per-bin isolation')
console.log('ok - contour and svgnest both pack 4 squares into 30x20 with the 0.5 cm gap held')
console.log('ok - a page block slices into pages and counts the pieces a seam cuts')
