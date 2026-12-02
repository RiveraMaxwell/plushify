# Nesting lab — original vs contour vs SVGnest

Generated 2026-10-28T16:59:26.414Z. Bolt 150 cm, margin 1 cm, gap 0.5 cm, yard = 91.44 cm.
Every arm consumes the same cut contours, produced by the app itself.

## Run

- command: `vite-node nesting/lab/compare.ts --skip-svgnest`
- size arm: on · print arm: on · svgnest: skipped · stack columns: auto (≥ widest piece)
- fixtures: agumon, dragonite, grovyle, latias, miltank, primarina, umbreon · papers: A3 · svgnest orderings: area
- node v24.18.0 on win32, commit b6bc021
- panels: `out/index.html` (`vite-node nesting/lab/view.ts`) · plan: `app/docs/print-page-stack-plan.md`
- times are wall clock for one cold nest; SVGnest is a single area-descending seed, no GA (see README)

## Size workspace (fabric forecast / cutting preview)

| fixture | pcs | area floor | original | contour | svgnest |
|---|---|---|---|---|---|
| agumon | 24 | 1.46 yd | 4 yd / 1.7 s | 3 yd / 0.49 s | skipped |
| dragonite | 33 | 6.09 yd | 14 yd / 3.7 s | 12 yd / 1.6 s | skipped |
| grovyle | 28 | 0.70 yd | 2 yd / 1.6 s | 2 yd / 0.34 s | skipped |
| latias | 27 | 3.05 yd | 7 yd / 2.0 s | 7 yd / 0.65 s | skipped |
| miltank | 31 | 2.30 yd | 5 yd / 2.7 s | 4 yd / 2.5 s | skipped |
| primarina | 11 | 0.78 yd | 2 yd / 0.98 s | 2 yd / 0.03 s | skipped |
| umbreon | 25 | 1.17 yd | 3 yd / 1.8 s | 2 yd / 0.47 s | skipped |

## Print workspace (pages)

| fixture | paper | placed/total | tiled | original | contour | svgnest | stack |
|---|---|---|---|---|---|---|---|
| agumon | A3 | 6/16 | 36 | 41 pg / 0.45 s | 41 pg / 0.00 s | skipped | 27 pg / 0.05 s (13 cut) |
| dragonite | A3 | 10/31 | 125 | 128 pg / 0.62 s | 128 pg / 0.00 s | skipped | 90 pg / 0.22 s (25 cut) |
| grovyle | A3 | 17/24 | 22 | 33 pg / 0.40 s | 34 pg / 0.01 s | skipped | 24 pg / 0.13 s (20 cut) |
| latias | A3 | 7/27 | 105 | 109 pg / 0.53 s | 109 pg / 0.00 s | skipped | 78 pg / 0.18 s (23 cut) |
| miltank | A3 | 20/35 | 62 | 78 pg / 1.2 s | 77 pg / 0.02 s (1 unplaced) | skipped | 48 pg / 0.46 s (29 cut) |
| primarina | A3 | 3/14 | 58 | 61 pg / 0.46 s | 60 pg / 0.00 s | skipped | 46 pg / 0.08 s (13 cut) |
| umbreon | A3 | 11/14 | 11 | 20 pg / 0.57 s | 20 pg / 0.01 s | skipped | 18 pg / 0.08 s (12 cut) |

## Notes

- agumon A3: 6/16 templates fit a page; 36 tiled pages in the per-page arms, none in the stack
- agumon A3: stack 10c = 27 pages for all 16 pieces (13 cut at seams; block 281 × 98 cm) vs 41 per-page
- dragonite A3: 10/31 templates fit a page; 125 tiled pages in the per-page arms, none in the stack
- dragonite A3: stack 10c = 90 pages for all 31 pieces (25 cut at seams; block 281 × 349 cm) vs 128 per-page
- grovyle A3: 17/24 templates fit a page; 22 tiled pages in the per-page arms, none in the stack
- grovyle A3: stack 10c = 24 pages for all 24 pieces (20 cut at seams; block 281 × 135 cm) vs 34 per-page
- latias A3: 7/27 templates fit a page; 105 tiled pages in the per-page arms, none in the stack
- latias A3: stack 10c = 78 pages for all 27 pieces (23 cut at seams; block 281 × 316 cm) vs 109 per-page
- miltank A3: 20/35 templates fit a page; 62 tiled pages in the per-page arms, none in the stack
- miltank A3: stack 10c = 48 pages for all 35 pieces (29 cut at seams; block 281 × 166 cm) vs 77 per-page
- primarina A3: 3/14 templates fit a page; 58 tiled pages in the per-page arms, none in the stack
- primarina A3: stack 10c = 46 pages for all 14 pieces (13 cut at seams; block 281 × 176 cm) vs 60 per-page
- umbreon A3: 11/14 templates fit a page; 11 tiled pages in the per-page arms, none in the stack
- umbreon A3: stack 10c = 18 pages for all 14 pieces (12 cut at seams; block 281 × 98 cm) vs 20 per-page
