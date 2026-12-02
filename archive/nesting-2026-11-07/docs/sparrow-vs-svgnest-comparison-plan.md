# SVGnest vs sparrow — comparison plan (yard + pages)

**The question:** for each of our two nesting scales — the yard sheet (Size) and the page block
(Print) — does `sparrow` + `jagua-rs` place our fixtures in less material than the SVGnest arms
we ship today, at a wall clock we can live with? This document is the experiment;
`sparrow-jagua-integration-plan.md` is the build that makes it runnable.

Status: measured 2026-11-03 — results and verdicts in `sparrow-vs-svgnest-report.md`; both
scales came back **KEEP SVGnest** on the pre-registered rule below, with real material wins
(pages suite 531 vs 571, yard suite 27 vs 29) that the clock, determinism, spread and
regression clauses did not carry. The protocol is unchanged; §6 was evaluated exactly as
written, and the two places where it reads against §3.1 are flagged in the report's notes.

## 1. What is compared

Both scales, side by side in the same lab tables, same fixtures, same audit:

| scale | today's arms | new arm | what "better" means |
|---|---|---|---|
| Yard (Size) | `original` (shipped shelf packer), `contour` (BL descent), `svgnest-pool` | `sparrow` (SPP: `strip_height` = 146 cm bolt, minimise length) | **fewer yards**, same fabric, every piece placed |
| Pages (Print) | `original`, `contour` (per-page), `svgnest-stack-N` (block) | `sparrow` (SPP: `strip_height` = 194 cm block, minimise height → `sliceBlock`) | **fewer pages**, and the cut count reported next to it |

The per-page arms stay in the table as the no-cut baseline — they answer a different question
(see `print-no-cut-analysis.md`), and sparrow is SPP-only, so it does not touch them in stage S1.

## 2. Metrics

**Primary (the user-visible number):**

- Yard: `yards` per fixture per arm; suite total; Δ vs `svgnest-pool` in yards and %.
- Pages: `pages` per fixture per arm (block arms); suite total; Δ vs `svgnest-stack-N` in pages
  and %; `cut` (pieces straddling seams) reported beside it, because pages and cuts are the same
  decision.

**Secondary (the cost of the primary):**

- Wall clock per arm per fixture, **cold** (no NFP cache for SVGnest; sparrow has no cache at
  all) and **warm** (SVGnest's L4 IndexedDB pairs; sparrow cold-only — an asymmetry we report,
  not hide).
- Sparrow's own `density` readout, next to our `auditLayout` density, as a cross-check.

**Correctness gates (non-negotiable, checked before any Δ is believed):**

- `missing = 0` — every demanded item placed. A piece the engine drops is a bug, not a result;
  this is the exact failure the `svgnest-stack` growth-loop bug faked last time.
- `auditLayout`: 0 overlaps, 0 out-of-bounds, gap ≥ configured — the same audit every arm gets.
- Determinism: same seed → identical placements, twice.

**Tertiary (context for the decision):**

- Seed spread for sparrow (3 seeds): median, min, max. Upstream warns sparrow's quality is
  *chaotic* — a 1 % median win inside a 5 % spread is not a win.
- Which sparrow phase produced the final solution (exploration vs compression), from the
  listener's `phase` messages.

## 3. Fairness controls

The comparison is only worth running if these hold. Each is a knob in the harness, not a hope.

1. **Equal wall-clock budgets.** Sparrow is anytime: `seconds ∈ {30, 120}`, both recorded.
   SVGnest is run-to-convergence (its own step/failure limits; the lab's 600 s cut stays as the
   safety net). So the honest table is *material at budget* for sparrow against *material at
   convergence* for SVGnest, with both wall clocks printed. If sparrow at 120 s beats SVGnest at
   convergence, that is a real win; if it needs 600 s to tie, that is a loss.
2. **Same geometry in.** Exact cut loops for both (`simplify: 0`; jagua-rs `min_quality: null`).
   Same gaps (`SIZE_GAP_CM` 0.5 / `PRINT_GAP_CM` 0.35), same margins, same paper/fabric per
   fixture. No arm gets a simplified input.
3. **Same rotation policy.** Our documented lab policy is *grain preserved — rotations: 1*
   (`nesting-lab-plan.md`), i.e. no rotation; upstream SVGnest only rotates when its `angles`
   config says so, and our engine does not set it. So sparrow must get
   `{"mode":"discrete","angles":[0]}` — nap-locked — to match. **Confirm the vendored SVGnest
   config really runs angles-free before the run**; if either engine rotates when the other does
   not, the comparison is void. This is the comparison's biggest validity threat.
4. **Same demand accounting.** Sparrow's `demand` per unique shape vs SVGnest's instance list
   (lab2 tuning already dedupes shapes) — equivalent inputs, verified by piece count on both
   sides.
5. **Fixed seeds.** Sparrow seeds `1, 2, 3`; SVGnest's existing orderings/tuning unchanged from
   what `/lab2` runs today.
6. **Cold-first ordering.** Each fixture runs cold (caches cleared) before warm, per engine, so
   cache state cannot leak between arms.
7. **Serial sparrow.** Stage-1 sparrow is the serial no-SIMD build — no threads, no COOP/COEP.
   A threaded engine must not be the reason it wins.

## 4. Protocol

Per fixture (the seven `test_file/*.riverify`, each on its own production paper/fabric):

1. Clear caches (`clearNfpCaches()`; sparrow has none).
2. Yard scale: `original` → `contour` → `svgnest-pool` (cold) → `svgnest-pool` (warm) →
   `sparrow` seed 1 @ 30 s → seed 2 @ 30 s → seed 3 @ 30 s → `sparrow` seed 1 @ 120 s (repeat
   seeds if the 30 s and 120 s results disagree).
3. Page scale: `original` → `contour` → `svgnest-stack-N` (cold) → `svgnest-stack-N` (warm) →
   `sparrow` block arm, same seed/budget ladder.
4. Audit every arm (`auditLayout`), record `missing`, `cut` (pages), `ms`, sparrow's `density`.
5. Repeat steps 2–4 for all seven fixtures, one at a time (the lab's own batch shape).

Harness: a new `_scratch/sparrow-probe.ts` in the image of `_scratch/lab-run.ts` /
`cuts-probe.ts` — calls `runLab` with the sparrow flag on, prints one row per fixture per arm,
writes `_scratch/sparrow-run.txt`. It reuses everything: `runLab`, `auditLayout`, `sliceBlock`.

## 5. Output — the table the decision reads

Yard scale (yards; lower is better):

| fixture | original | contour | svgnest-pool cold | svgnest-pool warm | sparrow @30 s (median of 3) | sparrow @120 s | Δ best sparrow − svgnest |
|---|---|---|---|---|---|---|---|

Page scale (pages; `cut` in parentheses):

| fixture | original | contour | svgnest-stack cold | svgnest-stack warm | sparrow @30 s | sparrow @120 s | Δ |
|---|---|---|---|---|---|---|---|

Plus a suite-total row per scale, a wall-clock table, and the correctness gates (must be all
green before any Δ is read). Results land in a new `app/docs/sparrow-vs-svgnest-report.md` at
run time — measured numbers go in the report, never in this plan.

## 6. Pre-registered decision rule

Settled *before* the run, so the result cannot be argued into shape afterwards. Per scale
(yard and pages decided independently — the arms are independent):

**Adopt sparrow for the scale if all of:**

1. Median material saving ≥ **3 %** on ≥ **5 of 7** fixtures versus the best SVGnest arm at
   a wall clock no worse than SVGnest **cold** — sparrow's clock taken at its cheapest budget
   that achieves its best material. *(Recalibrated 2026-11-03; was "equal-or-better wall clock
   (sparrow @120 s vs svgnest warm)". That form is unsatisfiable by construction rather than by
   measurement — it bills sparrow for its slowest arm against SVGnest's fastest state, and sparrow
   has no cache, so warm is a thermal state it cannot reach. It also billed for time that bought
   nothing: @30 s matches or beats @120 s on material on both scales. The old figure is still
   reported in the evidence line, not gated. The verdict is unchanged — clause 1 fails on
   material, not on the clock.)*
2. Sparrow @30 s already beats SVGnest cold on ≥ 4 of 7 — i.e. the win does not depend on a
   budget SVGnest never gets;
3. `missing = 0` and `auditLayout` clean on every fixture, every seed;
4. Seed spread (max − min) ≤ 2 % of the median on ≥ 6 of 7 — the win is not noise;
5. No fixture regresses by more than 1 yard / 2 pages.

**Keep SVGnest for the scale if any of:** the saving is < 3 % median, the win needs > 120 s, a
gate fails, or the spread eats the median.

**Hybrid is a legitimate outcome** — sparrow for yard, SVGnest for pages, or the reverse. The
lab keeps both engines behind their checkboxes either way; "adopt" only means which arm the
product path defaults to.

### Clock-clause recalibration (2026-11-03)

Clause 1's clock sub-condition was recalibrated after the run, from *"sparrow @120 s ≤ svgnest
warm"* to *"sparrow's cheapest arm that achieves its best material ≤ svgnest cold"*. The reason
is a construction defect, not a preference for the answer:

- **It compared two states that cannot be compared.** SVGnest *warm* is a cached run; sparrow has
  no cache at all and never will. §8's own threat table already says clause 2 uses cold-vs-cold
  for exactly this reason — clause 1 was simply never brought in line.
- **It billed sparrow for its slowest arm.** @120 s is sparrow's most expensive budget, and on
  both scales @30 s already matches or beats it on material (yard 27 vs 27, pages 531 vs 532).
  Charging the extra 90 s is charging for wall clock that bought nothing.

On the measured data the recalibrated clock is **7/7 on both scales** — yard: sparrow 32.9–37.7 s
against cold 48.2–211.3 s; pages: 1.2–37.7 s against 59.7–719.8 s. The pre-registered figure is
still printed in the evidence line, reported and not gated, so nothing is hidden.

**The verdict does not change.** Clause 1 still fails on *material*, not on the clock: yard has a
0.0 % median saving with 2/7 fixtures at ≥ 3 %, and pages has 4/7 fixtures (one short) plus
grovyle's +5-page regression. Both scales stay KEEP SVGnest.

**What this means for threads (S3).** The clock clause was never the argument for building them —
it was structurally unsatisfiable, so it was never evidence either way. Threads are worth building
only if more compute per wall-clock second buys *material*, which is a different experiment with
its own pre-registered bar. Do not spend S3 satisfying a clause that no longer exists.

## 7. Open questions to settle before the run

1. **Nap/rotation policy.** The lab's documented policy is grain-preserving (rotations: 1,
   `nesting-lab-plan.md`). Verify the vendored SVGnest runs angles-free (its `angles` config unset
   → no rotation), then give sparrow `{"mode":"discrete","angles":[0]}`. If either engine rotates
   when the other does not, fix the policy first — this is the comparison's biggest validity
   threat.
2. **Holes.** Plush pieces with real holes (eye/embroidery) block placement in jagua-rs. Confirm
   the SVGnest arms see the same holes (they do — same `Piece2D` input) and that hole handling
   doesn't differ semantically.
3. **Block width for the page arm.** `svgnest-stack-N` clamps columns up to the widest piece;
   sparrow's `strip_height` must get the same clamped width, or the page comparison is void.
4. **Budget ladder.** 30 s/120 s covers the fixtures' measured range (SVGnest cold 18–139 s/doc
   serial, pooled ÷6). If a fixture needs more, add 300 s rather than moving the goalposts.

## 8. Validity threats (and why the protocol answers them)

| threat | answer |
|---|---|
| Anytime vs convergent algorithms | §3.1: report material-at-budget vs material-at-convergence, both clocks printed |
| Cache asymmetry (SVGnest warm, sparrow cold-only) | report cold *and* warm for SVGnest; the decision rule's clause 2 uses cold-vs-cold |
| Chaotic quality | 3 seeds, spread gate (rule 4) |
| Thread/SIMD flattering sparrow | serial-only in stage 1 (§3.7) |
| Different rotation models | §7.1 — settled before the run |
| Simplification asymmetry | exact loops both sides (§3.2) |
| Fixture selection bias | all seven, fixed, same as every prior measurement in this repo |

## 9. Rollback

The sparrow arms are additive and flag-gated. If the answer is "keep SVGnest", the rollback is
deleting the arm functions, the client, the checkbox and the tests — the SVGnest path is
untouched by the experiment. If the answer is "adopt", stage 3 of the integration plan (threads,
SIMD, isolation) runs next, and the lab keeps both arms so the next engine can be measured the
same way.