# SVGNest-pool × stack-10 for Print — measurement report

Date: 2026-10-29, corrected 2026-10-30 · measured with `_scratch/overlap-probe.ts`, which runs the real arm (`runSvgNestStackPrint`, dedupe ON, exact loops `simplify=0`, all 7 `test_file/` fixtures, A4, **serial in-process `nestWithSvgNest`** — no pool, no IndexedDB) and then audits what it draws.

> **2026-11-01 — the two arms this report compares against are no longer in the lab.** The block won, so `runLab` now runs three page arms: `original`, `contour` and `svgnest-stack-N`. Contour's greedy `stack-N` and SVGnest's per-page `svgnest-pool` print arm were both dropped. The tables below are the measurement that decided it, so the `contour stack-10` column is a recorded baseline rather than a live row — re-run `_scratch/overlap-probe.ts` (which calls the arm directly) if it is ever needed again.

> **2026-11-01 — §6/§7's `height: 'auto'` runs as a second block arm, `svgnest-stack-N-auto`, and it is a no-op.** `print-page-stack-plan.md` §6 proposes `nestContours({ bin: { width: columns × usableWidth, height: 'auto' } })` on the grounds that "the block size is an output; `columns` is the only knob". SVGnest needs a fixed bin, so the same semantics became a search — start at the area floor with no slack, add one row at a time until the block is one bin — and `runLab` runs it beside the estimate arm so the two can be compared in the table. **All seven fixtures tie exactly** (agumon 50/50, dragonite 162/162, grovyle 34/34, latias 135/135, miltank 80/80, primarina 78/78, umbreon 32/32), every piece seated — and they build the *same block*, not merely the same page count (agumon 194 × 124 cm, dragonite 194 × 460, grovyle 194 × 135, latias 194 × 361, miltank 194 × 213, primarina 194 × 219, umbreon 194 × 98). The reason is in `_scratch/ladder.ts`, which walks grovyle's bin height one row at a time: the tightest height that seats all 24 pieces is 5 rows (140.5 cm) → 34 pages, which is exactly the area floor plus two rows; one row *more* is worse (36 pages), because SVGnest spreads into the room it is given. A contour nester grows without bound and so genuinely benefits; SVGnest only packs tighter when the bin is tighter, and the estimate already sits on the tightest workable bin. The search costs 3–7 SVGnest passes against the estimate's 1–2, but the estimate's passes are the dearer ones: it starts at the floor plus two rows and *doubles* on spill, so it overshoots to bins well past the seating height, and a taller bin is a more expensive bin. Measured wall clock in `_scratch/lab-run.txt` (`packing the page block…` → `packing the auto-height page block…` for the estimate arm, then to the fixture's result line for the auto arm): agumon 47 s → 2 s, dragonite 95 s → 18 s, grovyle 68 s → 5 s, latias 196 s → 14 s, miltank 267 s → 11 s, primarina 37 s → 1 s, umbreon 20 s → 0 s — **730 s against 51 s, ~14×** — and the NFP counts agree (grovyle 164 against 16, miltank 794 against 35). The overshoot costs no pages because `sliceBlock` counts only the rows the pieces actually reach, so both arms build the same block; it is not free in time. The `auto` arm is therefore a wall-clock win as well as a no-op on pages. Reproduce with `node _scratch/ladder.ts grovyle` and `_scratch/lab-run.bat`.

> **2026-11-01 (later) — the growth loop's exit condition was also wrong, and that bug is what made the `auto` arm look like a win.** It retried on spill alone, but a bin one row too short makes SVGnest *drop* pieces rather than open a second bin: grovyle at 3 and 4 rows reports `spill 0, unplaced 2` and 27 pages, umbreon similarly 18 pages with 3 dropped. Read as a page count that is a 7- and 14-page saving; read honestly it is two and three pieces never printed. `runSvgNestStackPrint` now requires **one bin and nothing unplaced** before it stops growing — the same guard the `blockColumns` clamp already applies across the block's width. With that in place the `auto` arm ties the estimate arm everywhere, which is what settled the question above. The existing test "never draws a second bin on top of the block" pins the spill half; `_scratch/ladder.ts` pins the unplaced half by printing `<< INCOMPLETE` on every height that drops a piece.

> **Corrected 2026-10-30 — the earlier numbers were bought with overlapping pieces.** SVGnest answers a bin that is too short by opening a *second* bin, and every bin restarts at the origin, so the pieces that spilled were drawn on the block's first row on top of what was already seated there — while `unplaced` stayed empty, so nothing retried and nothing reported it. Four of the seven fixtures spilled (dragonite 4, latias 3, primarina 2, miltank 1); their page counts were correspondingly low. `runSvgNestStackPrint` now treats a spill as "did not fit", grows the bin until the block is one bin, and reports whatever still spills as `missing`. Every fixture below now audits at **0 overlaps with every piece drawn**; see "The spill bug" at the end.

## TL;DR

**Yes, it works.** Nest the *whole* print workload into one 10-page-wide block with SVGnest, then slice into pages. On all seven documents it needs **fewer pages than the contour packer's stack-10**, but the win is smaller than contour-vs-original's, and the cold-run cost is real minutes.

| fixture | contour stack-10 | **svgnest-pool stack-10** | delta |
|---|---|---|---|
| agumon | 48 | **44** | −4 |
| dragonite | 185 | **165** | −20 |
| grovyle | 41 | **34** | −7 |
| latias | 155 | **139** | −16 |
| miltank | 97 | **85** | −12 |
| primarina | 85 | **78** | −7 |
| umbreon | 34 | **31** | −3 |
| **total** | **645** | **576** | **−69 (−11 %)** |

Contour stack-10 is the current best non-SVGnest page arm, so this is the tightest comparison (not original per-page: agumon 60, dragonite 240, grovyle 65 → svgnest block beats those by 27–47 %).

## Context — the three scales

| fixture | pieces (print) | per-page original | contour stack-10 | **svgnest stack-10** |
|---|---|---|---|---|
| agumon | 16 | 60 | 48 | **44** |
| dragonite | 31 | 240 | 185 | **165** |
| grovyle | 24 | 65 | 41 | **34** |
| latias | 27 | 210 | 155 | **139** |
| miltank | 35 | 141 | 140 | **85** |
| primarina | 14 | 109 | 85 | **78** |
| umbreon | 14 | 52 | 34 | **31** |

## What the probe measured

Block = `10 × 19.4 cm = 194 cm` wide (A4), `height:'auto'`, gap 0.35, margin built in. Sliced into pages after nesting. Per fixture, cold pass then a repeat pass (in-process memo hit):

| fixture | NFP pairs | cold time | cells | cut | overlaps | drawn |
|---|---|---|---|---|---|---|
| agumon | 136 | 35 s | 44 | 15 | 0 | 16/16 |
| dragonite | 496 | 67 s | 165 | 25 | 0 | 31/31 |
| grovyle | 300 | 27 s | 34 | 22 | 0 | 24/24 |
| latias | 378 | 78 s | 139 | 25 | 0 | 27/27 |
| miltank | 630 | 139 s | 85 | 33 | 0 | 35/35 |
| primarina | 105 | 40 s | 78 | 13 | 0 | 14/14 |
| umbreon | 105 | 18 s | 31 | 12 | 0 | 14/14 |

- **Cold total ≈ 6 min** for all seven. The probe calls the arm, which calls `nestWithSvgNest` directly — **serial, single-threaded, in-process**: no worker pool, no IndexedDB. So these are *worst-case* numbers; the real `/lab2` path (`nestSvgNestPooled`) fans the same pair keys over 6 workers, so cold on idle hardware should land near `cold ÷ 6` (unmeasured here).
- `cut` = pieces that straddle a page seam and need gluing (13, 25, 33 … same nature as contour stack-10's cuts — the block *always* cuts; that is the price of slicing).
- `missing 0` everywhere and `drawn` is every template: the block seated *every* piece, including the pieces that per-page arms had to tile (dragonite's 25×8 = 200+ tiled pages become 165 real placements). `overlaps 0` is `auditLayout` over the sliced pages, which is the number the earlier run could not produce.

## The spill bug (fixed 2026-10-30)

`PlacementWorker.placePaths` returns **one array of placements per bin**, and a bin it cannot fill is answered by opening the next one — with each bin's coordinates restarting at the origin. `nestWithSvgNest` flattens that into one placement list carrying `bin`, and `runSvgNestStackPrint` used the list whole:

- the spilled pieces were drawn at the block's first row, **on top of the pieces already seated there** (dragonite: 8 crossing pairs, worst 2634 cm² — one piece entirely inside another);
- `unplaced` stayed empty, so the "estimate was too small, retry with more rows" branch never fired;
- `missing` was `unplaced + skipped` = 0, so the arm reported a complete block;
- and the page count dropped, because pieces that appeared to fit added no height.

The fix (`runLab.ts`): a placement with `bin > 0` is *not seated*, the bin doubles until the block is one bin (four doublings, past any real packing), and whatever still spills is counted in `missing` instead of drawn. `runSvgNestSize` already read `bin > 0` as "did not fit" — the block arm was the one caller that ignored it. The per-page arm (`runSvgNestPrint`) is unaffected: it counts `binCount` as its page total, so a spilled piece becomes a page of its own rather than a collision.

`lab.test.tsx` — "never draws a second bin on top of the block" pins it with a piece set that spills on purpose (100 cm pieces on a 194 cm block: the area floor plus two rows of slack seats six of eight). Against the old code it fails with 12 overlapping pairs; against the fix it passes.

> **2026-11-03 — the `auto` A/B is settled and the estimate growth is gone.** The search tied the estimate arm exactly on all seven fixtures — same pages, same cut count, same block — and was ~14× faster (730 s → 51 s over the seven; a later print-scope run measured 491 s → 30 s, ~16×). `runSvgNestStackPrint` therefore runs the search only: start at the area floor, add one row at a time until the block is one bin. The arm is `svgnest-stack-N` again — three page arms in `runLab`, as before the A/B — and the `-auto` suffix, the `BlockGrowth` type and the doubling loop were removed. The two notes above are the record of why; `app/docs/print-no-cut-analysis.md` is the follow-up question (what the cuts cost, and whether any mode avoids them).

## Why it beats contour stack-10

The contour block nester is greedy bottom-left with one ordering; SVGnest holds the same true-outline collision but scores candidate positions against the *global bounding box* and (with L5's polish) tries both gravity directions and four orderings on the block. On a 194 cm-wide sheet the shape-pair NFPs cost real seconds, but the pieces nest tighter — that is exactly the −11 % page total.

## Cost / trade-off

| | contour stack-10 | svgnest-pool stack-10 |
|---|---|---|
| cold (first run) | ~1 s / doc | **18–139 s / doc** serial (NFP phase); ≈ ÷6 pooled on idle hardware — unmeasured |
| warm (same session, memo) | ~1 s | unmeasured here — the probe runs one cold pass per fixture |
| warm (after reload, L4) | ~1 s | **unmeasured** — L4 persists the same pairs, so it should match the memo row |
| leaves pieces whole? | no — cuts at seams | no — cuts at seams |
| result quality | good (645 pages) | **best (576 pages), 0 overlaps, every piece drawn** |

So: within one session a repeat run is competitive with contour stack-10's speed; the cold first run is the cost you pay for the −11 %. The `computed + cached of N pair slots` readout in `/lab2`'s Levers cell tells you which bucket you're in. **What is still unmeasured:** the pooled cold pass (÷6 expected), and L4's reload-surviving warm pass — both need `/lab2` itself, not this probe.

## Recommendation

- **For the lab** — land as a toggle beside the existing stack-10 arm (or as the stack arm when `implementation` = improved), since the pooled engine is already the only SVGnest in `/lab2`. Clean code path: `runLab` already holds the block pieces; just route them through `nestSvgNestPooled` instead of `nestContours` and keep `sliceBlock`.
- **For shipping** — not yet: 8 min cold for a 7-document folder is fine as a lab, but one 35-piece plush on the user's machine cold-run is ~2.5 min *serial* (≈25 s if the pool's ÷6 holds on idle hardware — unmeasured). Ship-worthy only after L4 is on and warm (~1 s), or once the pooled cold pass is measured.
- The seam-cut caveat stands regardless of packer: stack-10 pages need gluing (33–35 of miltank's pieces), which is the reason the per-page arms still exist. Biggest real-world lever remains paper size (A2/A1), which dwarfs this.

## Files

- probe: `_scratch/overlap-probe.ts` (+ `overlap-probe.bat`), output `_scratch/overlap-probe.txt` — runs the real arm serial, then audits the sliced pages
- reference (contour + original per-page): `_scratch/batch.txt` (the lab's own batch runner)
- engine: `app/src/features/lab/svgnest/engine.ts` (`svgNestComputeKeys`, `nestPlace`), `pool.ts`, `persist.ts`
- block slicing: `app/src/features/lab/arms.ts` (`stackPrint` / `sliceBlock`)
- the arm and the spill fix: `app/src/features/lab/runLab.ts` (`runSvgNestStackPrint`)
