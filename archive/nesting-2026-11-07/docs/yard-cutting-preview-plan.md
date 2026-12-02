# Yard-Based Cutting Preview — Detailed Plan

Status: implemented 2026-09-12
Date: 2026-09-12
Scope: `app/src/features/size/*`, `app/src/features/print/printLayout.ts`
Reference: `plushify-reference/editor/size.md` (Fabric Needed / Cutting Preview)

## 1. Problem

Current forecast shows `X CM / bolt`: `lengthCm = areaCm2 / fabricWidthCm * 1.15`.
E.g. `7.7 CM / bolt` = "7.7cm of length off a 150cm-wide bolt". Nobody shops like that.

Real planning buys **yards**: 1 yard = fixed **36 in = 91.44 cm** length x
supplier **bolt width** (default 59 in = 150 cm, editable). Need more -> buy 2, 3, N.

Current preview also wrong model: tight-fit free sheet, tick ruler, no yard
count, no leftover visualization.

## 2. Goal

Preview answers: **how many yards to buy per fabric, and do pieces fit.**

- Sheet = N fixed yard cells, not shrink-wrapped. Empty space = leftover.
- Dimension arrows, not ruler ticks: `<--- 36 inch --->` per yard cell (top),
  vertical bolt-width arrow (left).
- Forecast row shows buy quantity: `N yard(s)` + needed length + bolt detail.
- Unit-aware: in-mode `36 inch`, cm-mode `91.4 cm`.

## 3. Definitions (axis lock)

| Term | Meaning | Default | Editable |
|---|---|---|---|
| `YARD_CM` | fabric length per yard, fixed | `36*2.54=91.44` | NO, constant |
| `boltWidthCm` | supplier width (`productionProfile.fabricWidthCm`) | `150` | YES, existing input |
| sheet X (horizontal) | yard direction, extends with count | `yards*91.44` | derived |
| sheet Y (vertical) | bolt-width direction, fixed | `boltWidthCm` | derived |
| `lengthCm` | strip length needed off that bolt | computed | derived |
| `yards` | buy quantity | `max(1,ceil(lengthCm/91.44))` | derived |

Your "extend the Width, count as 2 yards" = screen-horizontal width is the yard
side. So 2 yards = 72in wide x same bolt height. Lock X=yards, Y=boltWidth.
Flip only if you say so (math unchanged, §6 only).

## 4. Math (unchanged core + new derived field)

`sizeMath.ts` additions:

```ts
export const YARD_CM = 36 * 2.54 // 91.44
export function yardsNeeded(lengthCm: number): number {
  if (!Number.isFinite(lengthCm) || lengthCm <= 0) return 1
  return Math.max(1, Math.ceil(lengthCm / YARD_CM - 1e-9))
}
```

Chain stays: scale -> cutArea per template -> x copies -> sum by colorId
(`areaCm2`, skips `includeInPrint=false`) -> `lengthCm = area/boltWidth*1.15`
(keep 15% waste) -> NEW `yards = yardsNeeded(lengthCm)` on `FabricEstimate`.

Ex: bolt=150, area=1000 -> len 7.7 -> 1 yard; area=14000 -> len 107.3 ->
2 yards. Half bolt doubles length. No migration: `fabricWidthCm` already
persisted; `YARD_CM` constant.

## 5. Sheet layout (new constrained packer)

`createFullPatternLayout` free-packs to `targetWidth`. Cannot show yards.
Add alongside, do not modify (Print keeps it):

```ts
export interface YardSheet { width: number; height: number; yards: number; placements: PrintPlacement[]; unplaced: PrintPiece[] }
export function createYardLayout(project, fabricId, boltWidthCm, yards): YardSheet
```

- width = yards*YARD_CM, height = boltWidthCm (cm).
- Reuse `buildPiece()` verbatim. Shelf-pack rows to fixed width, no growth.
- Margins reuse `FULL_PATTERN_MARGIN_CM=1`, gap 0.5. Dividers are overlay.
- Biggest-first sort, same as now. Overflow -> `unplaced[]`, never scale.
- `ponytail:` shelf-pack ceiling = wasteful vs true nesting.

## 6. ViewBox + dimension arrows (replaces ruler)

Delete `cutting-ruler` tick group. ViewBox = full sheet:

```text
viewBox = `0 0 ${yards*YARD_CM} ${boltWidthCm + LABEL_CM}`
```

`LABEL_CM ~ 3` top strip for yard arrows + left strip for bolt arrow.
Empty area stays visible = leftover fabric.

Top arrow per yard cell: `<--------- 36 inch --------->` (in-mode) /
`<--- 91.4 cm --->` (cm-mode). Line + `<` `>` heads (reuse GrainArrow wing
math, `#94a7a0`), centered mono text, `aria-hidden`, y ~ -1.6cm.
Yards > 3: single spanning arrow `N x 36 inch (N yards)`, dividers still
show cells. Dividers: vertical dashed at x = k*YARD_CM, k=1..yards-1,
labels `Yard 1..N`.

Left vertical arrow: spans boltWidthCm, x ~ -1.6cm, rotated label with
`displaySize(boltWidthCm)` + unit. Same `displaySize(...,rounded)` path.

A11y: sheet `role="img"` label `Cutting layout for {fabric}, {yards} yard(s)`.

## 7. UI changes

7a. `SizeEditor` row: bold buy number `{N} yard(s)`; small line keeps area +
lengthCm + bolt width. Bolt input unchanged (defines yard cell). ⌕ opens
yard preview.

7b. `CuttingPreview` dialog: sub-line `{N} yard(s) · {length} needed · {bolt} bolt {· pile}`. Sheet = `createYardLayout` SVG per §6. Overflow: warning `Does not fit in {N} yard(s)` + `Show {N+1} yards` local bump (no persist, cap +3). Props add `yards: number`; internal `yardsShown` defaults to it.

7c. `CalibrationTool`: pass-through only (builds previewProject already).

## 8. Files to touch

1. `sizeMath.ts`: `YARD_CM`, `yardsNeeded()`, `yards` on estimate.
2. `printLayout.ts`: `createYardLayout()` + `YardSheet`, reuse buildPiece.
3. `CuttingPreview.tsx`: yard sheet + arrows, delete ruler, overflow bump.
4. `SizeEditor.tsx`: row shows N yards, passes yards to preview.
5. `App.css`: one rule `.yard-divider`.
6. Tests: `sizeMath.test.ts`, `cuttingLayout`/`yardLayout.test.ts`,
   `CuttingPreview.test.tsx`.

No changes: `types/project.ts`, `normalizeProject.ts`, `database.ts`,
`PrintStudio.tsx`, `productionCompiler.ts`.

## 9. Tests

- `yardsNeeded` boundaries: 91.44->1, 91.45->2, 0/NaN->1; estimate yards=2
  for lengthCm=107.3.
- Yard sheet: size = yards*91.44 x boltWidth; placements inside; dividers =
  yards-1; overflow in `unplaced`; full-pattern regression unchanged.
- Dialog: shows `2 yards`, top arrow `36 inch`/`91.4 cm`, `yard-arrows`
  present, ruler gone, overflow bump works.
- Manual: 1-yard fit -> 1 cell; 200cm need -> 3 cells; cm/in relabel;
  excluded piece absent both places.

## 10. Edge cases

- boltWidth<=0/NaN -> DEFAULT_FABRIC_WIDTH_CM (existing clamp).
- Piece wider than 1 yard: NO auto-rotate v1 -> unplaced + message
  ("rotate in Pattern or widen bolt").
- 10+ yards: spanning arrow, scrollable dialog (existing scroll).
- rounded follows displaySize path. Empty fabric keeps empty message.
- Fur pile: sub-line only, no yard math effect (nominal dims exclude pile).

## 11. Order

1. sizeMath + tests. 2. createYardLayout + tests. 3. CuttingPreview swap +
   tests. 4. SizeEditor row + tests. 5. CSS + full suite.

## 12. Confirmations needed

1. Yards extend horizontally (X), bolt vertical (Y). 2. Overflow = local
   bump, no persist. 3. Per-cell arrows <=3 yards, spanning above.
   4. Yard length fixed 36in, bolt width only editable. 5. Keep 15% waste.

## 13. Non-goals

Nesting optimizer, auto-rotate, grain enforcement, price calc, bottom/right
rulers, Print sheet changes, persisted fields, format bump.
