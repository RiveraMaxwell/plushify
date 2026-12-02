# Nesting lab

Answers one question without touching the app: **what do the Size and Print workspaces pay,
in yards / pages / milliseconds, for the packer they use today versus a contour nester, SVGnest,
or a page-block nesting that is cut into pages afterwards?**

> **Live in the app.** The same arms now run on their own page: dashboard → **Nesting lab**
> (`/lab2`). It lists every `.riverify` in `test_file/` (a dev-only Vite plugin serves that folder), so
> *All test files* reproduces this harness's population in the browser: one summary row per document.
> Pick one name to see its tables and previews. The page runs the SVGnest speed levers of
> **`app/docs/svgnest-speed-report.md`** — one NFP per shape pair, every piece order, a yard-polish step,
> and optionally simplified cut loops — with a control per lever, so a before/after is one untick away.
> The app's copy is `app/src/features/lab/` (`arms.ts` is the canonical arm code; `svgnest/` vendors the
> NFP callback into a Web Worker instead of a `vm` sandbox). This harness stays for the things the page
> does not do — paper and ordering sweeps, the exportable `REPORT.md`, and per-arm SVGs on disk.

- The app is not modified. `printLayout.ts` is the *original* arm, not a copy of it.
- Both workspaces are cloned at the level that matters: the policy (bolt width, gap, margin,
  paper size, "fewest whole yards", "one bin = one page", tiling of oversized pieces) and the
  numbers they show. React widgets are not cloned — that would drag in the router, Dexie and
  the whole shell for no measurement.
- Input geometry comes from the app itself (`createYardLayout(..., 99)` for instances,
  `createFullPatternLayout` for templates), so allowance, scale correction and mirroring
  cannot drift away from what ships.
- The Size SVGnest arm nests with `gravity: 'length'`. Upstream's placement scores every candidate
  by the bounding box of what is already placed, weighing **width 2×**, so it packs one narrow
  column from the left and leaves the right of the bolt empty (grovyle: 56 % of the width used,
  97 % of the length spent). A bolt's width is fixed at 150 cm and the *length* is the purchase, so
  that scoring is inverted here. The swap is a text patch applied when the file is loaded
  (`svgnest.ts` → `gravityPatch`), which keeps `nesting/SVGnest/util/placementworker.js`
  upstream-identical; the app does the same in `app/src/features/lab/svgnest/core.ts`. The Print arm
  keeps upstream's default, where both page axes cost the same. The `svgnest` column of the Size
  table in `REPORT.md` predates this (and every earlier `*-size-svgnest.svg`), so re-run with
  `--svgnest-arms=size` before quoting those yard counts.

## Run

```bash
# from the repo root; vite-node is already in app/node_modules
app/node_modules/.bin/vite-node nesting/lab/check.ts                      # ~2 s, asserts the harness
app/node_modules/.bin/vite-node nesting/lab/compare.ts --skip-svgnest     # ~5 s, original vs contour
app/node_modules/.bin/vite-node nesting/lab/compare.ts                    # adds SVGnest, minutes
```

Flags: `--fixtures=agumon,umbreon,miltank`, `--papers=A3,A4`, `--orderings=area,height`,
`--skip-svgnest`, `--svgnest-arms=print|size` (the Size half searches yard heights and costs ~10 min
per document; the Print half is seconds to a minute), `--keep-report` (redraw SVGs, leave
`REPORT.md` alone), `--size-only`, `--print-only` (the Print arms are the cheap way to re-render
pages), `--stack-columns=N` (default 10, the block width in pages; raised automatically if the
widest piece needs more). Set `LAB_PROGRESS=1` to print NFP progress.

**No `--fixtures` means every `.riverify` in `test_file/`**, sorted: a document dropped in that
folder joins the next run with no code change.

| fixture | instances | templates | note |
|---|---|---|---|
| agumon | 24 | 16 | small, fast |
| dragonite | 33 | 31 | tallest piece 212 cm — two bolts' worth |
| grovyle | 28 | 24 | small parts, tight area |
| latias | 27 | 27 | wide, few parts fit a page |
| miltank | 31 | 35 | most templates per instance count |
| primarina | 11 | 14 | smallest population |
| umbreon | 25 | 14 | fewest templates |

The lab sits outside `app/tsconfig.app.json` (that includes `src` only), so type-check it by hand:

```bash
app/node_modules/.bin/tsc --noEmit --strict --skipLibCheck --target es2023 --module esnext \
  --moduleResolution bundler --lib es2023,dom \
  --typeRoots app/node_modules/@types --types node nesting/lab/compare.ts nesting/lab/view.ts
```


Outputs land in `out/`: one SVG per (fixture, workspace, arm), plus `REPORT.md` (the copy
`index.html` folds in).

The same markdown is also written to **`nesting/lab/REPORT.md`** — outside the gitignored `out/`,
so a run can be handed over as a single file. It opens with a `## Run` block (flags, fixtures,
papers, node version, commit) and states which arms were skipped, so a report is readable without
the console it came from. Attach or paste that one file when asking someone else to look at the
numbers. Add `--keep-report` to redraw the panels without touching it.

## See it

```bash
app/node_modules/.bin/vite-node nesting/lab/view.ts     # then open out/index.html
start nesting/lab/out/index.html                        # Windows
```

`view.ts` inlines every SVG into one `out/index.html` — each fixture gets a Size row and a
Print row, three or four panels each (original / contourNest / SVGnest / stack), with `REPORT.md`
folded into a `<details>` at the bottom. No server, no dependency, no app build: it opens straight
off disk because nothing is linked, so `file://` is enough. Rerun it after any `compare.ts` run.

### What the panels draw, and what they don't

Drawn exactly as `PrintStudio` / `CuttingPreview` draw them: every cut loop (holes included,
`fill-rule="evenodd"` — a piece with 5 `cutPaths` used to render as a solid blob without this),
`translate(x, y)` from the placement, and clipping to the safe area, because a tiled page is one
oversized piece parked at a negative offset and the page is only a slice of it.

Tiled pages are appended to the three per-page arms only, since nesting cannot shrink a piece:
they are the same pages in every one of them and they are what the table's `tiled` column counts.
They come after the packed pages, whereas the app interleaves them by page order — cosmetic only.
The `stack` panel appends nothing: its block holds every piece, so it has no tiling pages to draw.

`/lab2` shares this rule through the arms (`PrintRun.pageRows` is every page an arm reports,
`tiledRows` is the pile). It used to count the pile and draw only the packed pages — a document of
one packed page and 125 tiled ones previewed as a single panel (`lab.test.tsx`, "draws every page a
per-page arm reports").

The `stack` panel is drawn in a grid as wide as the block itself (10 pages by default), so the panel
shows the sheet the user would actually assemble rather than a 5-per-row contact sheet. A piece
appears on every page its slice touches, clipped to the safe area — the same way PrintStudio draws
a tiled oversized piece. Pieces appearing on more than one page are exactly the ones in the table's
`cut` count (`cut` counts pieces, not the extra page slots they occupy: one piece can touch up to
four pages).

Not drawn: seam lines, stitch/thread lines, grain arrows, copy labels, thread-colour fills.
Pieces are flat-filled by index, so overlapping or missing geometry stays visible.

The Size panels in `out/` predate the hole fix, so miltank's holed piece is drawn filled there;
the layouts are unchanged, only that render is older. Rerun `compare.ts --size-only` (~18 min
with SVGnest) to refresh them.



## The four arms

| arm | code | what it is |
|---|---|---|
| `original` | `app/src/features/print/printLayout.ts` | the shipped shelf packer, called as the workspaces call it |
| `contour` | `app/src/features/print/contourNest.ts` | Bottom-Left descent on real cut contours, gap held by construction |
| `svgnest` | `nesting/SVGnest` via `svgnest.ts` | upstream NFP + placement, headless |
| `stack` | `workspace-print.ts` → `stackPrint` | one block of pages (`height: 'auto'`) holding *every* piece, sliced into pages, so pieces on a seam are cut |

The harness's `svgnest` arm is the **serial** one. L1/L2/L5 are measured through the shipped options
(`_scratch/tuned-levers.bat`) rather than through flags, and they stay off in a `compare.ts` run by
default (`--orderings=` is the one the harness exposes). L3 (worker pool) and L4 (IndexedDB) are
app-only by construction: Node has neither `Worker` nor `IndexedDB`, so those two live in `/lab2`'s
SVGnest implementation (`svgnest-pool` — the pool is always on, the pairs are kept behind the *Keep the
pair NFPs in IndexedDB* switch) and are checked in `_scratch/pool-check.bat`, which runs the pool's
workers in process and stands a `Map` in for IndexedDB.

The `stack` arm is the "what if a page were a bolt" experiment from
`app/docs/print-page-stack-plan.md`: it nests the whole workbook into a sheet `columns` pages wide
that grows as tall as it needs, then slices with the same tile overlap the app already uses for
oversized pieces. Because nothing is left out, tiling pages disappear — a piece bigger than a page
is just cut, packed against its neighbours instead of parked alone. The block is **10 pages across**
by default (`STACK_COLUMNS`), as many rows as it needs; the count is raised automatically when the
widest piece needs more, and `--stack-columns=N` overrides it. Rows are never searched for, because
`height: 'auto'` means there is no "doesn't fit" state.

## What SVGnest actually is here

Reused verbatim: `clipper.js`, `geometryutil.js`, `placementworker.js` and the `p.map` NFP
callback lifted out of `svgnest.js` (the same brace-walk its own `test/offline-worker.test.js`
uses). Loaded into a `vm` context, so no browser and no worker pool.

Not reused: `svgparser.js` (needs a DOM; input is already contours) and the genetic algorithm.
The GA only searches piece *order* and rotation; this harness seeds it area-descending, which
is what upstream does for generation zero, and `--orderings=` tries more orders against one
NFP cache. **An SVGnest run here is one GA individual, not a converged population** — the
table reports what a single placement pass costs and yields, and the NFP cost is the same
whether one individual or sixty is evaluated, because the cache is shared.

Gap handling is upstream's: inflate every part `gap/2`, inset the bin `gap/2`.

## Results (measured, this machine, seven documents)

`out/REPORT.md` is the generated copy; this is the same data with the reading. Population is every
`.riverify` in `test_file/` (105 instances, 165 templates).

**Size workspace** — bolt 150 cm, gap 0.5, margin 1. The SVGnest arm is skipped in this table: it
re-solves the whole nest once per yard height (~4–10 min per document) and, on the three documents
where it *was* run, returned the same yard count as `contour` at 200–500× the cost. Rerun with
`--svgnest-arms=size` if that needs re-proving.

| fixture | pcs | area floor | original | contour |
|---|---|---|---|---|
| agumon | 24 | 1.46 yd | 4 yd / 0.80 s | **3 yd** / 0.22 s |
| dragonite | 33 | 6.09 yd | 14 yd / 1.1 s | **12 yd** / 0.93 s |
| grovyle | 28 | 0.70 yd | **2 yd** / 0.71 s | **2 yd** / 0.30 s |
| latias | 27 | 3.05 yd | **7 yd** / 1.0 s | **7 yd** / 0.52 s |
| miltank | 31 | 2.30 yd | 5 yd / 0.88 s | **4 yd** / 0.66 s |
| primarina | 11 | 0.78 yd | **2 yd** / 0.38 s | **2 yd** / 0.01 s |
| umbreon | 25 | 1.17 yd | 3 yd / 0.85 s | **2 yd** / 0.19 s |

Contour saves a yard on 3 of 7, ties on 3, and saves two on `dragonite`. No document gets worse.

**A shipped forecast that under-quoted — found here, then fixed.** Before the fix, `dragonite` was
reported as **4 yd with 24 of 33 pieces unplaced**: `fitYardLayout` grew the sheet one yard at a time
and abandoned the climb after three consecutive heights that failed to *reduce* the unplaced count.
Dragonite's count is flat at 24 from 4 to 6 yards and then drains to 0, so the loop quit on a sheet
holding 9 pieces and the forecast read as a quote. Measured before the fix:

```
1 yd → 29 unplaced   4 → 24   6 → 24   9 → 20   12 → 8   14 → 0
```

The fix (`printLayout.ts`, `fitYardLayout`) stops climbing altogether: rows depend on the piece
*sequence*, not on how tall the sheet is, so one pass on a 99-yard sheet yields the bottom of the
final row — the height the packer actually needs — and a second pass at `ceil(height / YARD_CM)`
reproduces the same rows. Same call now returns **14 yd, 0 unplaced**, in three packer passes
instead of up to fifteen, and 1.1 s instead of 4.7 s. Only width remains a dead end and is still
reported without a search. Regression test: `cuttingLayout.test.ts` → *"keeps climbing through a
flat stretch instead of giving up on it"*, which fails against the old loop (it returned 1 yd with a
piece missing).

**Print workspace** — A3, gap 0.35, margin 0.8. In the three per-page arms `tiled` pages are
identical, because nesting cannot shrink a piece bigger than a page; the stack arm has none:

| fixture | placed/total | tiled | original | contour | SVGnest | stack, all pieces |
|---|---|---|---|---|---|---|
| agumon | 6/16 | 36 | 41 pg / 0.15 s | 41 pg / 0.00 s | 40 pg / 1.7 s | **27 pg** / 0.03 s (13 cut) |
| dragonite | 10/31 | 125 | 128 pg / 0.40 s | 128 pg / 0.00 s | 128 pg / 0.60 s | **90 pg** / 0.15 s (25 cut) |
| grovyle | 17/24 | 22 | **33 pg** / 0.14 s | 34 pg / 0.01 s | 31 pg / 40.6 s | **24 pg** / 0.09 s (20 cut) |
| latias | 7/27 | 105 | 109 pg / 0.32 s | 109 pg / 0.00 s | 108 pg / 3.0 s (1 unplaced) | **78 pg** / 0.11 s (23 cut) |
| miltank | 20/35 | 62 | 78 pg / 0.32 s | 77 pg / 0.00 s (1 unplaced) | 72 pg / 46.8 s (1 unplaced) | **48 pg** / 0.22 s (29 cut) |
| primarina | 3/14 | 58 | 61 pg / 0.36 s | 60 pg / 0.00 s | 60 pg / 2.4 s | **46 pg** / 0.02 s (13 cut) |
| umbreon | 11/14 | 11 | 20 pg / 0.23 s | 20 pg / 0.00 s | 17 pg / 18.2 s (1 unplaced) | **18 pg** / 0.04 s (12 cut) |
| **total** | 74/141 | 419 | **470 pg** | 469 pg | 456 pg / 1 min 53 s | **331 pg** / 0.7 s |

The stack arm wins on all seven, **470 → 331 pages (−30 %)**, in under a second of nesting for the
whole set. SVGnest — the arm with real NFP geometry — wins 14 pages and costs 113 s, and drops a
piece on three documents where the stack arm seats everything.

Its price is the `cut` column: **135 pieces across the seven arrive in two or more parts**. That is
assembly work, not a rendering detail, and it is the whole decision in
`app/docs/print-page-stack-plan.md` §6.

`placed/total` is what the per-page arms actually seat, not what fits by bounding box: miltank has
21 templates that fit A3 and contour seats 20, because one is 0.35 cm too wide once the gap is
applied. The shelf packer has no gap, so it seats all 21 — into 16 pages instead of 10. The stack
arm seats all 141, because its bin is as wide as the widest piece by construction.

**Counter-example worth keeping:** `grovyle` is the one document where `contour` is *worse* than the
shipped shelf packer (34 vs 33 pages) — 28 small parts with only 22 tiled pages, so there is nothing
for the block to absorb and the BL descent loses a page to the shelf's row packing. The stack arm
still wins (24). Do not read "contour beats original" as universal.


## Cost, measured

An NFP pair on these contours costs ~1–8 s depending on vertex count (mean 42 vertices,
concave), and the pairs dominate everything:

| fixture | pieces | pair NFPs | bin NFPs per height tried | SVGnest total |
|---|---|---|---|---|
| agumon | 24 | 276 | 24 | 239 s |
| umbreon | 25 | 300 | 25 | 252 s |
| miltank | 31 | 465 | 31 | 588 s |

The app's shelf packer does the same job in 0.5–2 s and `contourNest` in 0.1–1.2 s, both
including a full rebuild of the cut geometry. **That gap, not a yard or a page, is the
finding** — which is why the yard count is a measurement (`ceil(usedHeight / 91.44)`) rather
than a search: with a search, the SVGnest cost is paid per attempt.

Those seconds are *this harness's*, though: it evaluates the NFP callback through `vm` per pair,
which is ~8× the app engine's cost (406 pairs: 208 s here vs 24.6 s in the worker, measured). The
app's own numbers, what dominates them (99 % NFP, 1 % placement) and what buys them back —
shape-pair dedupe 2.0×, a worker pool 3–4×, contour simplification 13× at upstream's own 0.3 cm
tolerance but not audit-clean — are in **`app/docs/svgnest-speed-report.md`**; the app's `/lab2` page
runs the levers that measured clean there.

## Page waste, and what to do about it

Print pays for a fixed bin on every page; Size pays once at the end of the strip. That asymmetry
is why Size looks dense and Print does not, and why the page column barely moves while the yard
column moves by a whole yard. What nesting into a *block* of pages would recover, and what it
costs in cut pieces, is measured by `stack-probe.ts` and written up in
**`app/docs/print-page-stack-plan.md`** (which also finds the cheaper answer: bigger paper).



## The audit

`audit.ts` is the shared judge: per bin, it checks (1) no two real outlines cross,
(2) no two outlines are closer than `gap − 0.01 cm`, (3) every piece inside the sheet,
(4) nothing dropped. The gap test inflates both partners by `(gap − 0.01)/2` with **round**
joins — a miter join spikes up to `2 × distance` past a sharp corner and invents shortfalls
that are not there.

`check.ts` proves the judge still has teeth: a stacked pair must report an overlap, a 0.3 cm
pair must report a gap violation against a 0.5 cm rule, a 0.6 cm pair must not, and pieces on
different pages must never be compared.

## Files

| file | role |
|---|---|
| `pieces.ts` | loads a `.riverify`, asks the app for instances / templates, keys them |
| `workspace-size.ts` | Size clone: `originalSize`, `contourSize`, `svgnestSize` |
| `workspace-print.ts` | Print clone: `originalPrint`, `contourPrint`, `svgnestPrint` |
| `svgnest.ts` | SVGnest headless driver + NFP cache + `offsetLoop` |
| `audit.ts` | the shared judge |
| `render.ts` | bolt / page SVGs |
| `compare.ts` | CLI, table, `out/REPORT.md` |
| `check.ts` | assert-based self-check |
| `run.bat` | background launcher that tees to `nest.log` (Windows, long runs) |
