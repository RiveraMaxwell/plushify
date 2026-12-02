# Cutting Preview: Expand Copy Counts — Plan

Status: implemented 2026-09-12
Date: 2026-09-12
Scope: `app/src/features/size/*`, `app/src/features/print/printLayout.ts` (preview path only)
Prior: `app/docs/yard-cutting-preview-plan.md` (implemented 2026-09-12)

## 1. Goal

Cutting Preview answers "how much fabric do I buy" — so it must place
**every cut instance**, not one shape per template.

Example: template A with `copy 2, flip-copy 2` must occupy **4 footprints**
on the yard sheet (2 regular + 2 flipped), not 1. Forecast `yards` already
scales area by physical family size; the preview is the part that under-shows.

Constraint: expand **only in Cutting Preview**. Paper print
(`createPrintLayout`) and full-pattern sheet (`createFullPatternLayout`)
keep one placement per template + copy-plan label.

## 2. Current behavior (traced)

- `pieceSet.pieces` holds **physical pieces**. Templates satisfy
  `(templateId ?? id) === id`; copies share `templateId`. `mirrored` flags
  flip copies (classified in `geometry/mirror.ts`).
- `pieceCopyPlan(pattern, id)` → `{ copies, flippedCopies, label }`:
  no override → derived from family (`flipped` = mirrored count,
  `copies` = rest). `copyCount` override on template → `copies = copyCount`,
  `flipped = copyCount` iff family has any mirrored piece, else 0.
- `pieceCutCount(pattern, id)` → physical family length. **Ignores
  `copyCount`.**
- `fabricEstimatesFromScale` (sizeMath.ts:102) uses `pieceCutCount`:
  forecast scales with physical copies, not the override.
- `buildPiece` returns **exactly one** `PrintPiece` per template, carrying
  `copyPlan.label` for print labels only.
- `createYardLayout` / `createFullPatternLayout` / `createPrintLayout` all
  do `templates.flatMap(buildPiece)` → **one placement per template**.
  The `copy 2, flip-copy 2` text is label-only; no extra footprints.

So today: forecast ≈ physical count × area, preview = 1 × shape.
Both wrong when `copyCount` override is set; preview wrong in all
multi-copy cases.

## 3. Definitions

| Term | Meaning |
|---|---|
| `totalInstances` | `copies + flippedCopies` from `pieceCopyPlan(pattern, templateId)` |
| regular instance | one footprint built from the regular exemplar's own faces |
| flipped instance | one footprint built from the **mirrored copy's own faces** (true mirrored contour, own seam marks) |
| `copyCount = 0` | CONFIRMED: total 0 → template skipped in preview AND forecast (absent from summary; empty fabric message if nothing left) |

No new persisted fields. No `YARD_CM` / 15%-waste change.

## 4. Design: exemplar-based instances (preview only)

CONFIRMED: flipped instances are built from the mirrored copy's **own
faces**, not by reusing template geometry.

New helper in `printLayout.ts`, used only by `createYardLayout`:

- `plan = pieceCopyPlan(project.pieceSet.pieces, template.id)`
- `total = plan.copies + plan.flippedCopies`; `total <= 0` → return `[]`
  (CONFIRMED §7.1: `copyCount: 0` skips the template entirely)
- regular exemplar = the template itself → `buildPiece(...)` once, emit
  `plan.copies` clones (unique `id = template.id * 1000 + k`, `flipped: false`)
- flipped exemplar = first family member with `mirrored === true` →
  `buildPiece(...)` once from **its own `faceIds`**, emit `plan.flippedCopies`
  clones (`flipped: true`). True mirrored contour + own seam marks come free,
  because geometry derives from the copy's faces.
  - `flipped > 0` implies a mirrored physical piece exists (`pieceCopyPlan`
    only returns flipped when the family contains one), so the exemplar is
    always available. Override counts beyond physical family size repeat the
    exemplar — correct for buy-quantity (same area per cut).
  - flipped instance inherits the template build's `directionAngle` /
    `directionType` (grain arrow); copies rarely carry their own `direction`.
    True mirrored grain via `mirroredUvMaps` is a follow-up, not v1.
  - all instances share the template's `displayId`; `PrintPiece` gains
    `templateId`, `flipped`, `instance` fields for keys + summary grouping.
- Biggest-first sort still applies; duplicates sort adjacently. Shelf-pack
  unchanged; extra instances flow to new rows / next yard / `unplaced[]`
  naturally, and the overflow warning already counts pieces.

`createFullPatternLayout` / `createPrintLayout` untouched (still one
`buildPiece` per template + copy-plan label).

## 5. Forecast alignment (required companion fix)

Preview expansion without forecast alignment re-opens the mismatch the
other way (preview 4x, yards 1x) whenever `copyCount` override is set.
So `fabricEstimatesFromScale` must use the **same total**:

- replace `pieceCutCount(pattern, piece.id)` with
  `pieceCopyPlan(pattern, piece.id)` → `copies + flippedCopies`
- one counting rule shared by forecast and preview
- `lengthCm → yardsNeeded` chain updates `yards` automatically
- dialog sub-line and SizeEditor row unchanged

Effect matrix (CONFIRMED §7.4: forecast adopts `pieceCopyPlan` totals):

| Case | Forecast today | Preview today | After |
|---|---|---|---|
| 1 template, no copies | 1x | 1 | 1x / 1 (unchanged) |
| physical family 4 (2+2) | 4x | 1 | 4x / 4 |
| `copyCount: 3`, mirrored family | 4x physical (wrong) | 1 | 6x / 6 |
| `copyCount: 0` | physical x (wrong) | 1 | 0 / absent (CONFIRMED) |


## 6. UI changes (minimal)

CONFIRMED (§7.3): one row per template with `× N` badge. The yard `svg`
still draws every instance footprint (buy-quantity needs all footprints),
but the `export-summary` list groups placements by `templateId`:

- row = template name + `× {count}` badge + per-instance dims
  (`{w} × {h} cm`) once; flipped instances add a `mirrored` tag in the row.
- single-instance templates keep today's row unchanged (no badge).
- `unplaced[]` groups the same way (overflow warning counts instances,
  summary shows `× N` per template).

- `SizeEditor.tsx`: no change (row already shows `N yards`).
- Overflow warning already generic (`{n} piece(s) overflow` + bump);
  with expansion it triggers sooner — correct behavior.

## 7. Confirmations — all answered 2026-09-12

1. CONFIRMED: `copyCount: 0` → zero footprints + zero area; template absent
   from preview summary; empty-fabric message if nothing remains.
2. CONFIRMED: flipped instances built from the mirrored **copy's own faces**
   (true mirrored contour + own seam marks via `buildPiece` on the copy).
3. CONFIRMED: one row per template with `× N` badge (not one row per
   instance); flipped presence shown as `mirrored` tag in the row.
4. CONFIRMED: yes — forecast adopts `pieceCopyPlan` totals so preview and
   yards share one counting rule.

## 8. Files to touch

1. `printLayout.ts`: new `buildYardInstances()` helper (template exemplar +
   mirrored-copy exemplar via `buildPiece` on own faces) used only by
   `createYardLayout`; `PrintPiece` gains `templateId`, `flipped`, `instance`.
2. `sizeMath.ts`: `fabricEstimatesFromScale` uses `pieceCopyPlan` totals
   instead of `pieceCutCount` (same helper preview uses — one counting rule).
3. `CuttingPreview.tsx`: group `export-summary` rows by `templateId`
   (`× N` badge + `mirrored` tag); svg still draws every instance.
   Tests: `sizeMath.test.ts` (override totals, zero-skips),
   `cuttingLayout.test.ts` (2+2 → 4 placements with own-face geometry;
   `copyCount` override count; zero → empty), `CuttingPreview.test.tsx`
   (grouped `× 4` row, overflow bump with copies).
4. No changes: `types/project.ts`, `PrintStudio.tsx`,
   `createPrintLayout`, `createFullPatternLayout`, `App.css`, persistence.

## 9. Edge cases

- `copyCount` invalid (negative/non-integer) → `pieceCopyPlan` already falls
  back to derived family counts; expansion inherits that.
- Template `includeInPrint: false` → filtered before expansion (unchanged).
- Copies assumed same fabric as template (existing assumption, unchanged).
- 10+ instances: existing scroll + spanning yard arrow handle it; shelf-pack
  waste grows — expected, buy-quantity stays correct.

## 10. Non-goals

Nesting optimizer, auto-rotate, true mirrored grain arrows
(`mirroredUvMaps` remap — follow-up), print-sheet
expansion, price calc, persisted fields, format bump.

