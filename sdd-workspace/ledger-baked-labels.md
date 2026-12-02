# Subagent-Driven Development Ledger — baked piece-info labels

PLAN: docs/superpowers/plans/2026-09-03-baked-piece-info-labels-impl.md
BRANCH: baked-piece-info-labels
BASE: master @ 4dc0fd8 (working tree carries unrelated pre-existing changes; only this plan's files are staged per commit)

## Task 1: Pure label-placement helper
Status: complete (commit 3377c06, 3/3 tests pass)

## Task 2: Canvas bake hook with module cache
Status: complete (commit 7224ae6, tsc clean, 11/11 tests pass). Working tree recovered from stash mixup; unrelated WIP checkpointed as 9ac2f99.

## Task 3: Mount texture mesh and remove <Html> labels
Status: complete (commit 0edb188, tsc clean, 16/16 tests pass).

## Task 4: Geometry regression + full check
Status: complete (commit 76f964a). Geometry 67/67, preview 23/23, pattern 4/4, viewportTools 8/8, pieceInfoLabels 4/4 all pass.
CAVEAT: `npm run build`/`npx tsc -b` still fails on 8 errors that are ALL pre-existing WIP (App.tsx:131 unused faceId in colors, App.tsx:400 missing active prop on a ViewportTool, print/productionCompiler.ts, seamMarks.ts x3, seams.test.ts x2) — none in the piece-info label code. My two errors (App.tsx hook mode narrowing, test Vec3 cast) were fixed in 76f964a.

## Task 5 (user design change after Task 4): 20% size + automatic best placement
Status: complete (commit dc353bf). Helper now searches placements (rotations 0°/90° over a grid + bbox center, picking the fit closest to center; falls back to center+clip). Bake measures real text widths and draws rotated pills. Tests updated 0.4→0.2, +2 new (tall-narrow→90°, L-shape moves fully inside). 6/6 geometry, 8/8 viewport, 5/5 PiecesTool, 2/2 MapViewport, 2/2 PatternWorkspace, tsc clean.

## Task 6 (user follow-up): print-parity anchor + 180°/arbitrary rotations
Status: complete. `findPlacement` anchors at the print layout's `largestInscribedCircle` (reused from features/print/printLayout via a new `trianglesOutline` boundary-loop extraction) and rotates labels to {0,90,180,270} ∪ the piece's dominant PCA axis; bbox grid kept as fallback ranked by anchor distance. ROOT-CAUSE FIX in clipperOffset.ts: clipper's Chrome-UA `Cast_Int64 = ~~a` overflows 2^31 at SCALE=1e6 and hangs ClipperOffset forever — forced the safe floor/ceil cast, which ALSO unblocked the never-running print test suite. Fixed two helper bugs found on the way: outline walk could infinite-loop on non-conforming graphs (visited-vertex guard) and PCA angle was missing the 0.5 factor. Tests now 8/8 (pieceInfoLabels), print 33/33 (previously hanging), geometry 71/71, UI regressions 17/17. `tsc -b`: back to exactly the 8 pre-existing WIP errors. Verification note: full `npm test` exceeds the 30s tool cap; run per-directory (geometry, print, preview/pattern/workbench) — all green.

## Summary
Branch HEAD 87205a7. History: 3377c06 (Task 1 helper) → 9ac2f99 (checkpoint unrelated stretch/seam WIP) → 7224ae6 (Task 2 hook+cache) → 0edb188 (Task 3 mesh mount, Html labels removed) → 76f964a (Task 4 regression + narrowing fix) → dc353bf (Task 5 20% + placement search) → 87205a7 (Task 6 print-anchor + arbitrary rotations + clipper Cast_Int64 fix).
