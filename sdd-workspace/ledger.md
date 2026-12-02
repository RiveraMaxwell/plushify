# Subagent-Driven Development Ledger — seam-cut-marks plan

PLAN: docs/superpowers/plans/2026-09-03-seam-cut-marks.md
CREATED: 2026-09-03
STATUS: complete

## Decisions / Rulings

- Ruling (Task 3, pre-flight): seam marks must be computed in **final print space** (same as seamPaths) — plan's "pre-scale" reading was ambiguous. The old bundle renders marks in the same transformed coords as seam outlines (`p[1]+a+d[1]` after the piece is translated/scaled). To keep every rendered dot exactly on the offset allowance line, `computeSeamMarks` is fed the *final* seam loops (already rotated, min-translated, scaled, cut-translated, and turned) with `offsetX=offsetY=0`, and `a` in cm. The tick/allowance geometry and label paths must also match; the plan's final commit code and the RENDER both use this space.
- Ruling (Task 3, post-flight): plan missed the `productionCompiler.ts` call site — `strategies.allowance.offset(loop, allowance)` now receives `{idx, point}` objects instead of `Vec2[]`. Fixed by mapping `.point` at the call site. This was the root cause of the "object is not iterable" failure in `productionCompiler.test.ts` (was misattributed as pre-existing; it was caused by the boundaryLoops return-type change). Cost if wrong: offset feeding non-coordinate objects — now passing coordinates.
- Ruling (Task 5): the print SVG CSS lives inline in the `svgStyles()` function in `PrintStudio.tsx` (not a separate .css file) — added the seam mark rules there, consistent with the existing `print-cut-line`/`tile-guides` rules. App.css only styles the HTML page chrome.

## Task Status

- Task 1: complete — commit 1a7f437 (seamMarks.ts + test, getConnectedPatterns)
- Task 2: complete — commit ced38d9 (computeSeamMarks, seamMarkSvg, SeamMark interface, tests)
- Task 3: complete — commit 6b089a3 (boundaryLoops {idx,point}, PrintPiece.seamMarks, buildPiece)
- Task 4: complete — commit ae21192 (print-seam-marks group in createSvgPiece)
- Task 5: complete — commit 175650a (svgStyles seam-mark rules + productionCompiler adapter fix)

## Final verification

- All 5 print test files pass (33 tests)
- tsc --noEmit clean
- Pre-existing productionCompiler failure resolved by the adapter fix