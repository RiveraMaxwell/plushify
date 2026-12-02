# Can Print nest better without cutting pieces?

**Short answer: not at block-level page counts — and the reason is structural, not a matter of
trying harder.** A block nester forbidden from crossing a seam *is* the per-page mode the lab
already measures (§3 proves it). The block's page savings and its seam cuts are the same event
counted twice: every page the block saves is paid for by a piece straddling a seam. What no-cut
mode can still gain is real but smaller, and it is measured in §6: bigger paper, a better
per-page placer, better piece-to-page assignment.

Measured 2026-11-03 with `_scratch/cuts-probe.ts` (print scope, `/lab2` defaults, all seven
fixtures on their own production paper). Reproduce: `_scratch/cuts.bat`.

> **2026-11-03 (later) — the estimate arm in the two block columns below was removed the same
> day.** The `auto` search tied it exactly on every fixture (pages, cut count, block size) and was
> ~14× faster, so `runSvgNestStackPrint` now runs the search only, under the plain name
> `svgnest-stack-N`. The table below stays as the A/B record; a live run now prints one block arm.

## 1. What "cut" means here

Two mechanisms, one physical outcome — a piece printed on two pages that have to be glued:

- **Tiling (per-page arms, `original` / `contour`).** A piece larger than one page
  (`usableWidth × usableHeight`) is sliced into page-sized tiles, each tile printed alone on its
  own page. `splitForPages` decides; `createPrintLayout` draws it.
- **Seam cut (block arm, `svgnest-stack-10`).** The piece is seated *whole* in the
  10-page-wide block, and the block is sliced into pages afterwards. A piece whose box crosses a
  seam (by more than the tile overlap — `straddles()` in `arms.ts`) prints on both pages.
  `sliceBlock`'s `cut` counts exactly those pieces.

A piece bigger than the page is cut in **both** modes — tiling and seam-cutting are the same act
on the same piece. Only pieces that fit a page can be kept whole, and only per-page mode keeps
them whole. That single sentence is the whole shape of the problem.

## 2. The measurement

| fixture | pieces | over one page | widest piece | per-page `original` | per-page `contour` | block `svgnest-stack-10` | block `-auto` | cut est | cut auto | area floor |
|---|---|---|---|---|---|---|---|---|---|---|
| agumon | 16 | 14 | 45.5 cm | 60 (58 tiled) | 60 (58 tiled) | **50** | **50** | 15 | 15 | 25 |
| dragonite | 31 | 21 | 72.4 cm | 240 (234 tiled) | 240 (234 tiled) | **162** | **162** | 27 | 27 | 104 |
| grovyle | 24 | 16 | 40.5 cm | 65 (58 tiled) | 64 (58 tiled) | **34** | **34** | 22 | 22 | 21 |
| latias | 27 | 23 | 112.0 cm | 210 (209 tiled) | 211 (209 tiled) | **135** | **135** | 25 | 25 | 81 |
| miltank | 35 | 24 | 77.0 cm | 141 (131 tiled) | 140 (131 tiled) | **80** | **80** | 32 | 32 | 56 |
| primarina | 14 | 13 | 74.3 cm | 109 (108 tiled) | 109 (108 tiled) | **78** | **78** | 13 | 13 | 48 |
| umbreon | 14 | 11 | 59.9 cm | 52 (50 tiled) | 51 (50 tiled) | **32** | **32** | 14 | 14 | 17 |
| **total** | **171** | **122** | | **877** | **875** | **571** | **571** | **148** | **148** | **352** |

Reads:

- **The block wins everywhere** — 877 → 571 pages across the seven fixtures (−35 %) — and
  **cuts 148 of the 171 pieces** doing it (87 % of every piece in the suite needs gluing).
- **`auto` is a pure speed win, not a quality change.** Same pages, same cut count, same block
  size on **all seven** fixtures (agumon 50/50 cut 15/15, dragonite 162/162 cut 27/27, grovyle
  34/34 cut 22/22, latias 135/135 cut 25/25, miltank 80/80 cut 32/32, primarina 78/78 cut
  13/13, umbreon 32/32 cut 14/14). Wall clock for the two block arms, this run: 37.3 → 2.2 s,
  70.4 → 9.8 s, 36.0 → 4.8 s, 106.6 → 5.4 s, 150.7 → 5.5 s, 42.3 → 1.6 s, 47.8 → 0.7 s —
  **491 s → 30 s, ~16×** (the earlier full lab run measured 730 s → 51 s, ~14×). The estimate
  arm starts at the area floor plus two rows and *doubles* on spill, so it overshoots into bins
  far past the seating height, and a taller bin is a more expensive SVGnest pass. `auto` starts
  at the floor and adds one row at a time, so it never pays for a bin it does not need.
- **The area floor is unreachable in both modes.** It counts zero waste (no gap, no margin, no
  edge loss, perfect packing), so it is a lower bound, not a target — but the gap says which
  mode has headroom left. Per-page mode sits at 2.3–3.1× the floor; the block at 1.4–2.0×.
- **Per-page mode barely packs at all on these fixtures.** Of its 877 pages, 848 are tiled
  pages; only 29 are pages with more than one piece on them (2, 6, 7, 1, 10, 1, 2 per
  fixture). Its page count is set by tiling arithmetic — `ceil(piece / page)` per oversized
  piece — not by nesting. That is the number the block beats, and it is why the block's win is
  mostly "stop printing each big piece alone" (§3, term 3).

## 3. Why a no-cut block is just per-page nesting

The block is `columns × usableWidth` wide and is sliced on the page grid: page cell `(c, r)`
covers `[c·uw, (c+1)·uw] × [r·stepY, (r+1)·stepY]`, where `stepY = usableHeight − overlap`. A
placement is **no-cut** if and only if the piece's box lies inside one cell (up to the overlap
tolerance `straddles()` allows).

Now constrain the block nester to no-cut placements. The set of placements it may choose from is
*exactly* the set a per-page nester chooses from, whose bin is one page: same box, same gap, same
margin. It opens cells on demand as pieces arrive — which is what `original` / `contour` do with
pages. **The no-cut block is the per-page arm**, up to packing quality, so its page count is
already in the table above: it is the `original` / `contour` column. There is no third number to
discover.

Everything the block wins lives in the placements that constraint deletes:

1. **No per-page edge waste.** Every page in per-page mode pays its margins and its unusable
   remainder; the block pays margins only at its own outer edge.
2. **No fragmentation.** A piece that does not fit the remainder of page *k* must open page
   *k+1*; in the block it can use the space above page *k*'s packed area.
3. **No tiling isolation.** An over-page piece is tiled *alone* on its own pages in per-page
   mode; in the block it is packed against its neighbours. This is the biggest term on the
   fixtures measured — dragonite's 21 over-page pieces occupy 234 tiled pages alone
   (≈11 pages per piece), and become 21 whole placements inside the block's 162.

Delete the seam crossings and all three come back. That is why the savings and the cuts are the
same event.

## 4. Why agumon barely moves and dragonite moves a lot

The block's win scales with **how much area per-page mode wastes**, and that is set by the
piece/page size ratio, not by nesting skill:

- **agumon — 14 of 16 pieces are over one A4 page** (widest 45.5 cm against 19.4 cm usable).
  Per-page mode already cuts all 14 by tiling them: 58 tiled pages for 14 pieces, ≈4.1 pages
  each. The block cuts 15 (those 14, plus one page-sized piece that straddles) and saves 10
  pages, 60 → 50. When nearly every piece is multi-page either way, the page count is set by
  geometry — `ceil(piece / page)` — and a better packer has almost nothing to pack. **This is
  the "agumon problem": the block's 10-page saving is real, but it is bought with the same cuts
  tiling already made, so the product sees cuts without a dramatic page win.**
- **dragonite — 21 of 31 over page, and the remaining 10 are small.** Per-page mode spends 240
  pages (234 of them tiled); the block spends 162. Here continuous packing pays: 48 % more
  paper efficiency (43 % → 64 % of sheet area under pieces), 78 fewer pages (−33 %).

On dragonite the block cuts **27** pieces where per-page mode cuts **21** — six page-sized
pieces that would have stayed whole are seam-cut instead. That is the true marginal cost of the
block on the fixture where it wins most: 6 extra glued pieces for 78 fewer pages.

Suite-wide the same accounting: the block cuts **148** pieces, per-page mode cuts **122** (every
over-page piece, by tiling). The **26 extra** are page-sized pieces the block seam-cuts and
per-page mode would have kept whole — 1, 6, 6, 2, 8, 0 and 3 per fixture. So the marginal price
of the block's 306 saved pages is 26 additionally-glued pieces, and on primarina it is zero.

## 5. What `auto` changes, and what it does not

`auto` (§6/§7 of `print-page-stack-plan.md`: "the block size is an output") starts at the area
floor with no slack and grows one row at a time; the estimate arm buys two rows and doubles on
spill. On every fixture measured they produce the **same block, the same page count and the same
cut count** — the tightest bin that seats every piece is the floor plus two rows, which is where
the estimate already starts. What differs is cost: the estimate's doublings overshoot into bins
well past the seating height, and a taller bin is a more expensive SVGnest pass (more candidate
positions per placement step). Hence 14–16× faster wall clock at identical output.

**The cut count is not something either growth strategy controls.** SVGnest scores candidate
positions against the global bounding box; it has no concept of a seam. The bin height changes
which result the genetic search converges to, so the seam count is a lottery ticket the search
picks — identical when both arms land on the same block (as measured), different only by
placement noise when they do not. If a future fixture shows `auto` cutting more than the
estimate arm, the fix is a seam-aware term in the objective (§6, lever 4), not a different
growth strategy.

## 6. What would actually reduce pages without cuts

Ordered by measured effect. None of these is the block; all of them respect the no-cut
constraint.

1. **Bigger paper (A2/A1).** The only lever with a measured page win at no new cuts: miltank on
   A2 goes 141 → 41 pages with zero seams added, because 8 pieces remain oversized instead of 62
   tiled pages (`print-page-stack-plan.md` §4/§7). It works because it changes the piece/page
   ratio — pieces that were multi-page become single-page. No packer can do that; it is
   geometry, and it is cheaper to ship than any of this.
2. **A better per-page placer.** SVGnest per-page (the lab's dropped `svgnest-pool` print arm):
   A3 miltank 72 pages against contour's 78 (`print-page-stack-plan.md` §7 row D). It improves
   packing *inside* the no-cut constraint and costs NFP seconds per document — the same cost
   the block arm pays, for a smaller win, which is why the block arm replaced it in the lab.
3. **Better piece-to-page assignment.** Today pieces are assigned to pages in list order.
   Optimal bin packing across pages would close part of the gap between the per-page column and
   the area floor. The headroom is the table's last column against the per-page column; the
   realistic gain is a fraction of it, because fixed rectangles, the 0.35 cm gap and margins all
   tax the packing before the assignment does.
4. **Seam-aware block placement.** Add a seam-crossing penalty to the placement score, or forbid
   crossings outright. Forbidding is per-page mode (§3) — a strict dial with two ends. Penalising
   is the genuine middle: the packer trades pages for cuts along a curve instead of at a cliff.
   It is new objective-function work in the SVGnest engine, not a wiring change, and it moves
   the *cut* number, not the page number, unless the penalty is set high enough to recreate
   per-page behaviour.

## 7. What is impossible, and why

- **Block-level page counts without cuts.** §3: the no-cut block *is* per-page nesting. There is
  no algorithm that gets the block's number while respecting the constraint, because the
  constraint deletes exactly the placements that produce the number.
- **Keeping over-page pieces whole on the current paper.** A piece larger than the page cannot
  be printed on one page in any mode; tiling and seam-cutting are the same cut. Only bigger
  paper (lever 1) or a product decision ("this plush is assembled from taped sheets") changes
  that.
- **Beating the area floor without cuts.** The floor assumes zero waste; every real mode pays
  gap, margin and edge loss first. Cutting is the only way past it, and the block is that way.

## 8. Reproduce

```bash
_scratch/cuts.bat                                          # all seven fixtures, print scope
app/node_modules/.bin/vite-node _scratch/cuts-probe.ts agumon,dragonite   # a subset
```

The probe runs `runLab` with `scope: 'print'` and the `/lab2` defaults, and prints per fixture:
piece count, over-page count, widest piece, total area, the zero-waste floor, each arm's pages
and tiled pages, and each block arm's pages, cut count and wall clock. Output lands in
`_scratch/cuts.txt`.