# Fix the stretch heatmap with ZERO real-UV risk

Goal: kill the all-red stretch heatmap. **Do not change real UVs** (`model.uvs`) — the
physical cut/sew pattern. This doc is the plan; nothing is built yet.

## 0. Progress checklist

Decisions (locked):
- [x] Combine: `A + λB` additive, **λ = 1** to start.
- [x] Scope: **lab-only** for now. Do NOT port to the shipped Cutter (P2 skipped).
- [x] Color: **keep** current ramp breakpoints.

Tasks:
- [x] P1a — Add two-layer mode (`A + λB`, λ=1) to `features/lab/labStretch.ts`; keep `cv`/`median` for A/B.
- [x] P1b — Unit tests: (1) uniformly-bad piece reads hot, (2) single outlier stays local, (3) healthy pieces unaffected by a bad piece. (4 tests pass)
- [x] P1c — Verified via `_scratch/_p1c.mts` (all 7 fixtures, same-seam rebuild, red = value>0.3):
      no mode shows full-mesh red (max grovyle 13.6%); twolayer localizes distortion. Caveat:
      same-seam rebuild never forces `projectComponent`, so it can't reproduce the true all-red
      split — do the split comparison visually in `/lab` by making a real cut. twolayer runs
      slightly hotter than median (Layer B flagging deviating pieces); λ=1 acceptable, not full-mesh.
- [x] P1d — Lab UI shows the new mode (default; side-by-side UV pane still read-only).
- [x] Gate — `npx tsc -b`, `npx oxlint`, `npx vite build`, targeted vitest all clean.
- [x] Confirm — `model.uvs` byte-identical before/after (lab is read-only/in-memory). Verified: the
      heatmap makes no change to the real UVs / physical cut pattern. Only the UV flat-pane display
      changes (in-memory `rebuildFromSeams` preview projection), never the stored `model.uvs`.

Out of scope (do not do in this effort):
- [ ] ~~P2 — Port to shipped Cutter~~ (deferred; lab-only)
- [ ] ~~Squared / LSCM display UVs~~ (rejected)
- [ ] ~~Two stored UV sets (display vs IRL)~~ (rejected)

## 0c. Print/size accuracy: the real fix is per-piece scale, but we WARN instead (decision)

The user's actual worry: the pattern is printed and sized from the UV, so if the UV is bad the
print/fabric numbers are wrong. Confirmed: `patternScaleFromCalibration` (`sizeMath.ts`) derives one
mesh-wide `scale = modelToPhysicalScale × sqrt(total3DArea / totalUVArea)` and every piece is
printed/sized with it. So a piece whose local 3D/UV ratio differs from the global average IS sized
by an average that is locally wrong.

The correct fix is per-piece scale (`sqrt(piece3DArea / pieceUVArea)` per piece). But that makes
neighboring pieces inconsistent with each other — bad for sewing a shared seam (piece A at 1.02×
won't match piece B at 0.98× along their seam). So per-piece scale was REJECTED for now.

Decision: **keep the global scale, but WARN when a piece's area is unreliable.** Zero output risk.

Implemented (read-only, no UV writes, no print-output change):
- `sizeMath.ts` — new `pieceAreaDrift(model, pattern)`: per-piece local 3D/UV ratio vs the MEDIAN
  ratio across pieces (median is robust to one outlier dragging the mean), returns
  `{ worstName, worstError, unreliableCount }`; a piece is "unreliable" above a 10% drift threshold.
  Read-only — changes no print/size output.
- `SizeEditor.tsx` — surfaces a warning banner above the fabric forecast when
  `unreliableCount > 0` (names the worst piece). `.estimate-warn` CSS added to `App.css`.
- `sizeMath.test.ts` — 2 new assertions: zero drift on a faithful mesh; the distorted piece is
  singled out among faithful ones (median baseline). 12/12 pass; tsc, oxlint, vite build clean.

Empirical: on real fixtures (miltank, latias) the worst piece drift is 1.7% / 3.6% — under the
threshold, so NO warning fires, correctly (their UVs are largely faithful). The warning only
surfaces when a piece genuinely can't be trusted.

A true conformal unwrap (LSCM/ARAP) would fix the underlying distortion AND size/print would
auto-follow (scale recomputes from whatever the UV is) — but that changes the visible pattern, so
it stays deferred/opt-in per the earlier decisions above.

## 0b. Why the heatmap barely reacts to a cut (investigated)

Symptom: make a new cut in `/lab`; the UV pane shifts but the heatmap (all modes) barely moves.

Root cause (empirical, `_cutreact` scratch on miltank): the heatmap reads the **real**
`rebuildFromSeams` result. For every piece still UV-connected, `preserveComponent` copies the
original UVs verbatim (translate only) → per-face area ratios identical → colors identical. Only a
cut that genuinely **splits** a piece forces `projectComponent` and moves the score. So:
- UV pane changes on every cut (it shows packing/layout).
- Heatmap changes only on a split (it reads area ratios).

Tested the obvious fix — forcing every component to re-project (`forceProject` flag) to score
"projected flatten cost" — and it **does not help**: an interior (non-splitting) seam doesn't
change any 3D area, so per-face ratios are still identical (5/6 cuts: zero change). And because
`projectComponent` is a naive planar axis-drop, forced projection scores ~97% stretched on
everything (miltank), so no cut meaningfully differentiates. cv was 6027% (the all-red), median
frozen at 86.466, twolayer 97.281 regardless of cut.

Conclusion: the heatmap can't respond to cut *decisions* until the flattener is meaningful.
`projectComponent` produces near-useless per-face numbers. Making the heatmap a real cut-evaluation
tool requires a proper unwrap (LSCM/ARAP/conformal) — which is the "changing real UVs" scope we
explicitly deferred. So for now: **the heatmap reflects actual flatten quality of the current
pieces, not projected cost of a candidate cut.** That is a real limitation, documented, not a bug
to patch in the lab.

## 1. The fact that makes this safe

A heatmap is a **read-only overlay**: a pure function
`(vertices, uvs, faces) → per-face number[] → color`. It reads UVs and colors faces. It
**never writes UVs**. So "fix the heatmap" and "change UVs" are independent problems.
We fix the **metric** only. Structurally, the heatmap path cannot alter the pattern.

Empirical baseline (from `_scratch/_uvdiagnose.mts`, real fixtures, recalculate with unchanged
seams):

```
miltank | 14994 faces | UV size SAME 14994 | CHANGED 0 | degenerate 0 | median 10.6% -> 10.6%
latias  |  6206 faces | UV size SAME  6206 | CHANGED 0 | degenerate 0 | median 10.0% -> 10.0%
```

So plain recalculate changes **nothing** about UVs — the heatmap not moving is CORRECT.
The all-red appears only when a cut creates a genuine split that forces `projectComponent`.

## 2. Two problems — do not conflate them

**A. The artifact (metric bug) — TARGET.**
`calculateStretch` (`geometry/obj.ts`) uses global-mean CV:
`ratio = 3Darea / UVarea`, `o = total3Darea / totalUVarea` over measurable faces,
`perFace = |ratio - o| / o`. When one piece is compressed, its small UV areas pull the
global `o` up, so **every healthy face** now deviates from the shifted mean → all red.
Measured: miltank CV 11% → 6027% after re-projection; red faces 543 → 7378/14994.
This is a *measurement* bug. Fixable read-only, zero UV risk.

**B. True distortion (UV bug) — OUT OF SCOPE.**
`projectComponent` (naive planar axis-drop in `geometry/seams.ts`) collapses curved faces
on genuine splits. Those faces **are** bad. A correct heatmap should still mark them red.
Fixing them means changing UVs = the risk you're declining. Not touched here.

Consequence: after the fix, a genuinely bad split will still show local red. That is
correct behavior, not a remaining bug. The goal is "no more whole-mesh red from one bad
piece," not "never red."

## 3. Recommended metric — two-layer, read-only

Input is the **real** UVs; output is color numbers. Nothing stored.

**Layer A — local deviation (per face, within its piece):**
- group faces by `face.pieceId`
- per face: `ratio = 3Darea / UVarea` (measurable faces only)
- `baseline = median(ratios in this piece)`
- `A[face] = |log(ratio / baseline)|`; degenerate face → `Infinity`

**Layer B — piece severity (whole piece, vs global):**
- `pieceScale = median ratio of the piece`
- `globalScale = median of all piece scales`
- `B[piece] = |log(pieceScale / globalScale)|`

**Combine:** `colorValue[face] = A[face] + λ·B[piece]` (or `A·(1 + λ·B)`), λ tuned ~1.

Why two layers:
- Pure Layer A localizes a single outlier but **hides** a uniformly compressed piece
  (its own median equals its ratio → reads 0). Layer B restores that signal.
- Together: one bad face stays local; one uniformly bad piece reads hot; neither
  reddens healthy pieces. No global mean involved.

This matches the archived v2 `areaBalance` metric and the lab's `median` mode
(`features/lab/labStretch.ts`), both already proven to localize distortion.

## 4. Implementation phases

**P0 — Decide the metric (this doc).** Two-layer `A + λB`, on real UVs.

**P1 — Prototype in `/lab` (zero risk), already partly there.**
- `features/lab/labStretch.ts` already has `median` mode (Layer A).
- Add the two-layer combination as a third mode; keep `cv`/`median` for A/B comparison.
- Pin with a unit test: (1) uniformly-bad piece reads hot, (2) single outlier stays local,
  (3) healthy pieces unaffected by a bad piece.
- Verify on all 7 fixtures: bad split → local red only, no full-mesh red.

**P2 — Port to the Cutter (display only).**
- Add a pure `calculateHeatmap(vertices, uvs, faces)` in `geometry/` (or reuse a lab-proven
  module) returning `{ perFace, score, worstFace, pieceCount }`.
- Wire into `useCutToolController` `stretchDiagnostics` useMemo (replaces the old CV call).
- Restore `qualityValues` + `heatmapColor` on `Model` in `App.tsx` (currently stripped —
  heatmap was removed from `App.tsx`), feed `displayedQuality = perFace`.
- Reuse the existing green→yellow→orange→red ramp; degenerate = magenta.
- Legend shows score / worst face / piece count.

**P3 — Verify + gate.**
- Before/after screenshots on a known all-red case.
- Confirm byte-identical UVs: `model.uvs` unchanged before/after enabling the heatmap.
  Add a unit test asserting the heatmap function does not mutate its inputs.

## 5. Why real UVs are provably untouched

- The production heatmap path only **reads** `model.vertices/uvs/faces`; `calculateStretch`
  and the new metric build new arrays and never assign to `model.uvs` or `face.uvs`.
- Enabling/disabling the overlay is a React render state (`activeHeatmap`), not a document
  command — it never reaches `executeDocumentCommand` / `saveProject`.
- No change to `rebuildPattern`, `rebuildFromSeams`, `projectComponent`, `persistence/`,
  `.riverify` format, print/export, or `buildUvMapGeometry` (the IRL outline path).
- The lab remains read-only/in-memory as already verified.

## 6. What this does NOT fix (explicit)

- The naive re-projection (`projectComponent`) on genuine splits still produces real
  distortion and will still show as local red. Fixing that means changing UVs (LSCM/ARAP),
  which is explicitly out of scope and would need its own opt-in, area-preserving,
  before/after-gated change.
- Two stored UVs (display vs IRL): rejected — large persistence/format blast radius;
  the derived-on-the-fly heatmap achieves the same decoupling with no schema change.

## 7. Open decisions — RESOLVED

1. **Combination:** `A + λB` additive, **λ = 1** to start. ✅ locked
2. **Scope:** **lab-only** for now — P2 (shipped Cutter) deferred. ✅ locked
3. **Threshold/color scale:** **keep** current ramp breakpoints; tune only if before/after looks off. ✅ locked

See §0 checklist for the resulting task list (P1a–P1d, Gate, Confirm).

## 8. Status

Discussion only. No code changed in this round. Prior lab edits are read-only/in-memory;
`seams.ts` only gained two `export` keywords (visibility, no logic) and is otherwise untouched.
Tests baseline: `seams.test.ts` 7/7, `labStretch.test.ts` 2/2, tsc clean, build clean.

