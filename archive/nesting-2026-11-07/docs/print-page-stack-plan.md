# Print page stack — proposal

Status: proposed — decision needed in §7
Date: 2026-10-20
Scope: `app/src/features/print/printLayout.ts` (Print path only) + `nesting/lab/{stack-probe,workspace-print}.ts`
Relation: `nesting/lab/README.md` (four-arm measurements), `app/docs/nesting-v3-plan.md`

## 1. The proposal, restated

A page is a **fixed** bin (28.1 × 40.4 cm usable on A3), so every page pays for its own ragged
top edge — and, worse, every piece too big for a page is *tiled alone*: one piece per grid of
pages, all of them mostly empty. A bolt is a **growing** bin. The proposal: make Print behave
like the bolt — nest the whole workbook into a *block of pages*, growing the block until
everything fits, then slice the block into pages.

The block is counted **in pages of the paper the user selected**, not in centimetres:

```
bin   = { width: columns × usableWidth(paper, orientation), height: 'auto' }
pages = pruned cells of an (columns × rows) grid of pages, rows = ceil(usedHeight / (usableHeight − overlap))
```

So on A4 it is a stack of A4 pages, on A3 a stack of A3 pages, on landscape A3 a 40.4 cm-wide
stack. Paper size **and orientation** come from `resolvedPrintSettings` / `paperDimensions`, the
same call `createPrintLayout` already makes, so switching paper re-derives everything with no
extra branch.

**Every piece goes in the block.** This is the part that matters, and it is the difference
between a 4-page saving and a 30 % one: a piece bigger than a page is not special — slicing it
is what the block does to everything. Tiling exists only because a page cannot grow; once the
bin grows, so does the number of pieces that fit it.

What `columns` means: `1` = a single column of pages (a banner, cut along horizontal seams only),
`2` = two columns side by side (a poster, plus a vertical seam). `rows` is never chosen — it falls
out of how tall the nest turns out to be. The default is **10 pages across** (`STACK_COLUMNS`),
which is the width the lab reports; it is raised automatically when the widest piece needs more
than that, because a block narrower than the widest piece cannot seat it at all.

**Key simplification:** with `height: 'auto'` there is no "doesn't fit" state, so there is no
10 → 20 → 30 search. The block size is an *output*; `columns` is the only knob.

## 2. Why Print wastes pages today

Same nester, different place for the waste to go:

| | Size (bolt) | Print (page) |
|---|---|---|
| bin | 150 cm wide, height grows | usable page, fixed |
| waste lands | one band at the end of the strip | a band at the top of **every** page |
| fill achieved | 49 / 58 / 57 % | 31 / 41 / 37 % (A3) |
| units billed | rounds up to a whole yard | counts every page |

Size's "no gap" is partly perception: miltank's area floor is 2.30 yd, the app charges 4 yd — that
is 57 % fill, and the leftover hides inside the last yard. Print cannot hide it, so the waste is
visible on every sheet. The packers are equally good; the page just shows the truth.

The tiling pile is worse than a ragged edge: 62 of miltank's 77 A3 pages, and 131 of its 140 A4
pages, are slices of oversized pieces, each on its own grid. Those pages are ~90 % empty, and no
per-page packer can touch them, because the piece never meets another piece. Only a bin that
grows lets them be packed against each other — which is exactly what the block is.

## 3. Measurements

`app/node_modules/.bin/vite-node nesting/lab/stack-probe.ts` — same `nestContours`, same
`resolvedPrintSettings`, same pieces the app would print, for **every paper in `PAPER_SIZES`**
plus a hypothetical A2. "cells" counts grid cells that actually contain a piece (empty cells are
pruned, never printed); "cut" counts pieces whose bounding box straddles a page seam by more than
the tile overlap, i.e. pieces that must be glued.

### Pages: today vs one block of everything, 10 pages across

`cut` is how many of the document's pieces arrive in two or more parts. The block drops nothing
(`unplaced 0` on every paper): it is 10 pages wide by default and widened further if the widest
piece needs it.

| fixture | paper | today (per-page) | block, 10 cols | cut | fill today → block |
|---|---|---|---|---|---|
| agumon | A4 | 60 | **48** | 16/16 | 39.5 % → 51.9 % |
| agumon | A3 | 41 | **27** | 13/16 | 31.4 % → 44.3 % |
| agumon | Letter | 65 | **48** | 15/16 | 46.6 % → 53.7 % |
| agumon | Legal | 55 | **40** | 15/16 | 36.2 % → 50.0 % |
| agumon | A2* | 16 | **13** | 11/16 | 42.7 % → 44.7 % |
| umbreon | A4 | 51 | **34** | 12/14 | 53.5 % → 49.6 % |
| umbreon | A3 | 20 | **18** | 12/14 | 41.1 % → 45.0 % |
| umbreon | Letter | 55 | **35** | 12/14 | 24.0 % → 49.9 % |
| umbreon | Legal | 42 | **30** | 11/14 | 35.2 % → 45.2 % |
| umbreon | A2* | 14 | **11** | 8/14 | 29.9 % → 35.8 % |
| miltank | A4 | 140 | **97** | 34/35 | 45.7 % → 57.2 % |
| miltank | A3 | 77 | **48** | 29/35 | 36.6 % → 55.5 % |
| miltank | Letter | 140 | **100** | 33/35 | 48.3 % → 57.5 % |
| miltank | Legal | 113 | **79** | 33/35 | 45.6 % → 56.4 % |
| miltank | A2* | 41 | **29** | 25/35 | 34.2 % → 44.7 % |

Two things fall out of that table, and they matter more than the stack idea itself:

- **The tiling pile was the problem, and the block deletes it.** A4 miltank is 140 pages, 131 of
  them slices of 24 oversized pieces parked alone. In a block those pieces nest against each
  other: 97 pages, fill 57.2 % instead of 45.7 %. The same document on A3 drops 77 → 48. Nothing
  else in this document moves a number that far.
- **Fill, not page count, is what the block fixes.** Where today's fill was already decent
  (umbreon on A4, 53.5 %) the block does not improve on it (49.6 %) — a 10-column poster of a small
  document has more seam area than content. So a block must be chosen per document, not forced.

### Seven documents, A3, four nests (`nesting/lab/compare.ts`)

The tables above were measured on three documents. The lab now runs every `.riverify` in
`test_file/` — 105 instances, 165 templates — and the block result holds:

| fixture | templates | tiled | per-page, shipped | per-page, contour | per-page, SVGnest | stack, 10 cols | cut |
|---|---|---|---|---|---|---|---|
| agumon | 16 | 36 | 41 | 41 | 40 | **27** | 13 |
| dragonite | 31 | 125 | 128 | 128 | 128 | **90** | 25 |
| grovyle | 24 | 22 | 33 | 34 | 31 | **24** | 20 |
| latias | 27 | 105 | 109 | 109 | 108 | **78** | 23 |
| miltank | 35 | 62 | 78 | 77 | 72 | **48** | 29 |
| primarina | 14 | 58 | 61 | 60 | 60 | **46** | 13 |
| umbreon | 14 | 11 | 20 | 20 | 17 | **18** | 12 |
| **total** | 141 | 419 | **470** | 469 | 456 | **331** | 135 |

- The block is the only arm that wins on **every** document: **470 → 331 pages**, −30 %, in 0.8 s of
  nesting for the whole set.
- NFP nesting (SVGnest) buys 14 pages for 135 s, and hands back one piece unplaced on three
  documents. It is one area-descending seed here, not a converged GA, so treat 456 as a floor for a
  much larger bill rather than a ceiling on the idea.
- Tiling still dominates: 419 of the 470 per-page sheets are slices of oversized pieces. That is why
  paper size outranks every nester (A4 → A2 moves miltank by 99 pages, the block by 43).
- `grovyle` is the counter-example that keeps the shelf packer honest: contour is *worse* there
  (34 vs 33), because 22 tiled pages leave nothing for the descent to improve on.


| fixture | pieces | pages | fill | cut |
|---|---|---|---|---|
| agumon | 16 | 27 | 44.3 % | 13/16 |
| umbreon | 14 | 18 | 45.0 % | 12/14 |
| miltank | 35 | 48 | 55.5 % | 29/35 |

The price is visible in the `cut` column and it is not small: almost every piece is split, because
a block ten pages wide has nine vertical seams plus a horizontal one every page height, and only
the smallest pieces dodge them all. This is **poster mode**, not a free upgrade: it is worth 29–38 %
of the paper bill against glue joints on almost every part.

### What the fitting-only block showed, and why it was not enough

An earlier measurement of the same idea kept the tiling pages and blocked only the pieces that
fit a page:

| fixture | A3 per-page | block (fitting only) | block (whole doc) |
|---|---|---|---|
| agumon | 41 | 40 | **27** |
| umbreon | 20 | 19 | **18** |
| miltank | 77 | 73 | **48** |

That is a 3–5 % saving, which is why this document first concluded the stack was "not worth the
glue". The conclusion was about the restricted design, not about the idea: 62 of miltank's 77 A3
pages are tiled, so a block that leaves the oversized pieces out can only re-pack the other 15.
**Leave nothing out** and the same measurement is 29–38 %.

One consequence of taking everything: `unplaced` disappears. A block is wider than the widest
piece by construction (10 pages, or more if needed), so a piece that overflowed a page with its gap
now has room. The lab still reports the counter (it would catch a nester bug), and it reads 0 on all
five papers for all three fixtures.

## 4. What the numbers say

1. **The tiling pile is the waste, and the block deletes it.** miltank A4 140 → 97, Letter 140 → 100,
   A3 77 → 48, Legal 113 → 79, A2 41 → 29. That is 29–38 % of the paper bill, from the same nester
   the app already ships, on every paper — not a paper-size effect.
2. **It beats a better placer on the totals, but not everywhere.** On A3, per-page SVGnest gets
   agumon 40 / umbreon 17 / miltank 72 with zero seams and 2–47 s per document; the block gets
   27 / 18 / 48 in 0.07–0.2 s and pays glue. So the bin shape dominates the packer for agumon and
   miltank, and *loses* to a good placer by one page for umbreon. If assembly is the goal, no
   nesting work helps at all.
3. **Paper still leads, but no longer runs away with it.** miltank: A4 → A3 is −63 pages per-page and
   −49 in a block; A3 → A2 is −36 per-page and −19 in a block. A block on A4 (97) is still worse
   than today's small-paper A3 (77); a block on A3 (48) does not beat a no-glue A2 (41). So paper
   sizes and the block are independent levers, and paper still wins on its own terms.
4. **The block must be an explicit mode, never a default.** A4 umbreon is the counter-example: the
   per-page pack already reaches 53.5 % fill and the poster only reaches 49.6 %, so the seams cost
   more than the freed space, while page count would say "34 instead of 51, take it".
5. **The physical object is the real constraint.** The block is a wall several metres across and
   tall (see §5). Anyone shipping this mode has to show the assembled size next to the page count,
   because 48 A3 pages taped into one sheet is a different product from 77 pages printed and glued
   individually.
6. **`columns` is a real knob, and 10 is not the minimum-pages choice.** A3, pages by block width
   (the nester clamps anything narrower than the widest piece):

   | fixture | 2 | 3 | 4 | 6 | 10 |
   |---|---|---|---|---|---|
   | agumon | 28 | **23** | 24 | 23 | 27 |
   | umbreon | — | **15** | 16 | 16 | 18 |
   | miltank | — | 45 | 44 | **42** | 48 |

   Ten across is what the product asked for and what the lab reports, but 4–6 is where the page
   count bottoms out: 10 wide costs agumon 4 pages, umbreon 2, miltank 6. Expose the knob, default
   it to whatever the workflow wants, and never claim one width is optimal for every document.
7. **The same page count is reachable with no cuts at all, on A2.** A2 alone takes miltank 77 → 41
   with zero seams, because 8 oversized pieces remain instead of 62 tiled pages. That is cheaper to
   ship than any of this and should not be blocked behind the block decision.

Read together: **the block is the biggest single lever in this document, and it is a "poster or
nothing" lever** — 29–38 % fewer pages, at the cost of cutting most pieces and taping them into a
multi-metre sheet. It is not a default. Paper sizes stay the free win.

## 5. Costs and consequences

- **Paper and orientation are inputs, not constants.** The block width must be derived from
  `paperDimensions(paper, settings)` — including landscape, which swaps width and height. The UI
  label has to say which: `A4 landscape · 2 × 5 pages`, never just "10 pages".
- **The assembled size is the headline number, not the page count.** Show
  `281 × 202 cm · 48 pages · 29 pieces cut`, because the page count reads like an improvement and
  the sheet reads like a warning. Both are the same decision. The lab already returns this:
  `PrintRun.sheet` is the block's width × height in cm, and the fact lines print it.
- **Non-printable margins between columns.** The probe ignores them: a `columns ≥ 2` block has a
  `2 × margin = 1.6 cm` dead strip at every internal seam. Real multi-column numbers are ~4 % worse
  than measured. Since the seam is a cut anyway, an implementation can treat the dead strip as part
  of the tile overlap instead of a forbidden band — but it must be decided, not assumed.
- **Assembly instructions become mandatory.** miltank on A3 is 3 columns, so row-major page order
  and a legend are required or people glue the wrong halves. Page numbers must be visible, and the
  tile marks the app already draws give the alignment.
- **Labels and copy numbers** are drawn per placement today. On a sliced piece the label can be
  clipped away or drawn twice; it needs an explicit rule (label on the page holding the piece's
  centroid).
- **Empty cells** must be pruned, not printed: agumon on A3 fills 28 of 28 cells, umbreon 15 of 15,
  but Letter/Legal blocks leave gaps (agumon Letter: 49 of 51; miltank A4: 88 of 90).
- **Nothing stays outside the block.** There are no tiled pages to append, and no `unplaced` piece
  on any paper measured — a block at least as wide as the widest piece always seats it. That is a
  behaviour change worth a test, because it is the only arm where "it didn't fit" cannot happen.
- **No data-model change.** `PrintPage` + `tile` already express "this page is a slice of
  something bigger". The block is that same mechanism with a bigger something — the difference is
  that today the slice is one piece, and in a block it is one *sheet*.
- **Reuse, not rewrite:** `sheetTileGrid()` and `tileSheetToPages()` already slice a free-size
  sheet onto pages with margin/overlap. A block is a free-size sheet; the work is wiring, not
  geometry.

## 6. Proposed design (if you say go)

- `advanced.printSettings.pageMode: 'per-page' | 'stack'` (default `per-page`, today's behaviour
  bit-for-bit), plus `stackColumns` (default 10, clamped up to what the widest piece needs). Both
  are paper-agnostic: they read whatever paper/orientation is selected, so switching paper re-nests
  exactly as it does today.
- `stack` path in `createPrintLayout`: **no fitting/oversized split** → `nestContours({ bin:
  { width: stackColumns × usableWidth, height: 'auto' }, gap })` → `sheetTileGrid` +
  `tileSheetToPages` → prune empty cells. The memo key must include paper, orientation and
  `stackColumns`: re-nesting is 0.07–0.2 s, but a stale cache would be invisible.
- Report the block's cost next to its page count, per paper: `48 pages · 29 of 35 pieces cut at
  seams · 281 × 202 cm assembled`.
- The lab already measures it: `compare.ts` carries a `stack` arm whose table cell reads
  `<pages> pg / <time> (<n> cut)`, and `out/*-print-stack.svg` draws every seam in a grid as wide as
  the block, so the claim stays checkable on any paper and any `--stack-columns`.
- Ship paper sizes A2/A1 separately and first: independent of this design, no seams, and on A2
  alone miltank goes 77 → 41 pages (62 tiled pages become 28).

## 7. Decision needed

miltank, pages by paper and mode:

| option | A4 | A3 | Letter | Legal | A2 |
|---|---|---|---|---|---|
| A. do nothing | 140 | 78 | 140 | 113 | — |
| B. paper sizes A2/A1 | 140 | 78 | 140 | 113 | **41** |
| C. block of all pieces, 10 columns — contour baseline; the live arm is SVGnest's `svgnest-stack-10` | **97** | **48** | **100** | **79** | **29** |
| D. better per-page placer (SVGnest) | — | 72 | — | — | — |

| option | seams added (miltank) | cost |
|---|---|---|
| A. do nothing | 0 | 0 |
| B. paper sizes A2/A1 | 0 | `PAPER_SIZES` entry + type + UI list, hours |
| C. block nesting | +29 (A3), +34 (A4) of 35 | wiring + tile labels + per-paper UI + assembled-size copy, ~1 day |
| D. better per-page placer | 0 | replaces `contourNest` or pays NFP, 47 s/document |
| E. block, SVGnest, `height: 'auto'` search — **adopted**: it tied the estimate exactly and was ~14× faster, so it *is* the arm now (`svgnest-stack-N`) | +0 — ties the block arm exactly, same block built | none — the estimate growth was removed |

Recommendation: **B first — hours of work, no glue, no new workflow, and it moves the small-paper
cases (A2 takes miltank to 41).** Then C behind a toggle, because it is now the only option that
changes the A4/Letter cases at all (140 → 97 and 140 → 100) and it does so by more than A2 does on
those papers. D (a better per-page placer) is not worth its 47 s/document: on A3 it lands at 72
against the block's 48.

The caveat is product, not code: C delivers a 6 m sheet of taped pages. If that is the product,
ship it; if "fewer pages" was ever meant as "less taping", it is not.

> **2026-11-01 — §6's `height: 'auto'` was measured as a second SVGnest block arm
> (`svgnest-stack-N-auto`) beside the estimate arm, and it is a no-op.** All seven fixtures tie
> exactly (agumon 50/50, dragonite 162/162, grovyle 34/34, latias 135/135, miltank 80/80,
> primarina 78/78, umbreon 32/32) and build the *same block*, not merely the same page count: the
> tightest bin that seats every piece is the area floor plus two rows, which is where the estimate
> already starts. A contour nester grows without bound and genuinely benefits from `auto`; SVGnest
> only packs tighter when the bin is tighter, and one row more is worse (grovyle 34 → 36), because
> it spreads into the room it is given. The search is ~14× faster (51 s vs 730 s across the seven)
> because the estimate's doublings overshoot into dearer tall bins — so on 2026-11-03 the estimate
> growth was removed and the search became the arm (`svgnest-stack-N`). Full numbers and the
> growth-loop bug that first made it look like a win: `svgnest-stack-print-report.md`.

## 8. Reproduce

```bash
app/node_modules/.bin/vite-node nesting/lab/stack-probe.ts                            # §3 tables
app/node_modules/.bin/vite-node nesting/lab/compare.ts --print-only --skip-svgnest    # 4 arms, fast
app/node_modules/.bin/vite-node nesting/lab/compare.ts --print-only --stack-columns=2  # force a wider block
```

Both are read-only. `stack-probe.ts` mutates nothing and writes nothing. It sweeps every paper in
`PAPER_SIZES` (A4, A3, Letter, Legal) plus a hypothetical A2; add the paper to `PAPER_SIZES` and
the probe covers it with no change. It prints, per paper, the per-page baseline, the fitting-only
block at 1–3 columns, and the whole-document block (the §3 numbers).

`compare.ts` carries the block as a fourth arm (`stack`, `sliceBlock` in `workspace-print.ts`), so
every number in §3 can be read back off the generated `out/*-print-stack.svg` panels: a piece that
appears on two pages is a piece in the `cut` count. Unlike the other three arms its panel has no
tiled rows — there are none to append.


### In the app

The same four arms now run in the app as its own page: **`/lab2`**, reachable from the dashboard
(*Nesting lab*) and from a direct link. It sits outside the document workspace. In dev the top bar
lists every `.riverify` in `test_file/` — served by the `lab-fixtures` plugin in `app/vite.config.ts`,
so the page measures exactly the documents this harness does — with *All test files* as the default.
*Run all* walks the list, one document at a time, and fills a summary row per fixture (yard-sheet
arms, page arms, time); opening a name or picking a single fixture shows that document's tables and
previews. Saved projects are the fallback population, which is all a production build can offer.

The *Run* button runs original / contour / stack synchronously on a document and appends the SVGnest
arm when *Include SVGnest* is ticked — that one is a Web Worker over the vendored NFP callback, so
the tab stays responsive and *Stop* terminates it.

- `features/lab/arms.ts` is the canonical arm code; `nesting/lab/workspace-{size,print}.ts` are now
  thin Node wrappers that re-export it and add the `vm`-based SVGnest arm.
- `features/lab/sources.ts` is the only place the lab learns where documents come from.
- Previews draw every yard strip and page grid of every document, uncapped — a document like
  `primarina` is 109 A4 pages, so a batch is a lot of inline SVG.
- Each document is measured with the paper size from its own production profile. The yard arms pack
  one fabric — *Yard fabric*, defaulting to each document's own first one — because a yard sheet is
  one bolt of one colour: `primarina` spreads its 14 templates over three fabrics, so its first
  fabric's sheet holds 6 of them while Print, which has no colour, lays out all 14.


