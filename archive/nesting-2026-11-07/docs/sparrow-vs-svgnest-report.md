# SVGnest vs sparrow — measured comparison

Run 2026-11-04 by `_scratch/sparrow-probe.ts` (protocol: `sparrow-vs-svgnest-comparison-plan.md` §4;
decision rule: §6, pre-registered). Seven `test_file` fixtures, both scales, every arm audited
with the lab's own `auditLayout`. Engine: sparrow rev `7f0e10f` on jagua-rs 0.8.3, **serial
no-SIMD** build, standard preset, nap-locked, exact cut loops, 0.5 cm / 0.35 cm clearance.

## Yard scale — yards (lower is better)

| fixture | pieces | original | contour | svgnest cold | svgnest warm | sparrow @30 s (median of 3) | sparrow @120 s | Δ best sparrow − svgnest warm |
|---|---|---|---|---|---|---|---|---|
| agumon | 24 | 4 | 3 | 3 | 3 | 3 | 3 | 0 (0 %) |
| dragonite | 33 | 14 | 12 | 10 | 10 | 9 | 9 | -1 (-10 %) |
| grovyle | 28 | 2 | 2 | 2 | 2 | 2 | 2 | 0 (0 %) |
| latias | 27 | 7 | 7 | 6 | 6 | 5 | 5 | -1 (-16.7 %) |
| miltank | 31 | 5 | 4 | 4 | 4 | 4 | 4 | 0 (0 %) |
| primarina | 11 | 2 | 2 | 2 | 2 | 2 | 2 | 0 (0 %) |
| umbreon | 25 | 3 | 2 | 2 | 2 | 2 | 2 | 0 (0 %) |
| **suite total** | | **37** | **32** | **29** | **29** | **27** | **27** | **-2 (-6.9 %)** |

### Wall clock (yard scale)

| fixture | svgnest cold | svgnest warm | sparrow @30 s | sparrow @120 s | sparrow best arm — the clock clause 1 reads |
|---|---|---|---|---|---|
| agumon | 49.0 s | 3.8 s | 34.8 s | 126.5 s | 34.8 s @30 s |
| dragonite | 71.5 s | 14.8 s | 33.9 s | 125.0 s | 33.9 s @30 s |
| grovyle | 147.0 s | 19.7 s | 34.5 s | 131.5 s | 34.5 s @30 s |
| latias | 48.2 s | 6.1 s | 32.9 s | 126.4 s | 32.9 s @30 s |
| miltank | 211.3 s | 5.6 s | 34.2 s | 124.0 s | 34.2 s @30 s |
| primarina | 73.5 s | 3.6 s | 33.6 s | 124.1 s | 33.6 s @30 s |
| umbreon | 188.8 s | 13.2 s | 37.7 s | 127.3 s | 37.7 s @30 s |

### Seed spread at 30 s (yard scale)

| fixture | min | median | max | spread |
|---|---|---|---|---|
| agumon | 3 | 3 | 3 | 0.0 % |
| dragonite | 9 | 9 | 9 | 0.0 % |
| grovyle | 2 | 2 | 2 | 0.0 % |
| latias | 5 | 5 | 5 | 0.0 % |
| miltank | 4 | 4 | 4 | 0.0 % |
| primarina | 2 | 2 | 2 | 0.0 % |
| umbreon | 2 | 2 | 2 | 0.0 % |

### Correctness gates (yard scale) — all must pass before any Δ is read

| fixture | missing | overlaps | outside / gap | determinism | verdict |
|---|---|---|---|---|---|
| agumon | 0 | 0 | 0 / 0 | FAIL | FAIL — placements differed (pre-recalibration record) |
| dragonite | 0 | 0 | 0 / 0 | FAIL | FAIL — placements differed (pre-recalibration record) |
| grovyle | 0 | 0 | 0 / 0 | FAIL (re-run 2 vs 2) | FAIL — placements differed (pre-recalibration record) |
| latias | 0 | 0 | 0 / 0 | FAIL | FAIL — placements differed (pre-recalibration record) |
| miltank | 0 | 0 | 0 / 0 | FAIL | FAIL — placements differed (pre-recalibration record) |
| primarina | 0 | 0 | 0 / 0 | FAIL (re-run 2 vs 2) · no-budget DIFFERENT (strips 116.477 vs 116.477 cm) | FAIL — placements differed (pre-recalibration record) |
| umbreon | 0 | 0 | 0 / 0 | FAIL (re-run 2 vs 2) | FAIL — placements differed (pre-recalibration record) |

### Decision rule (yard scale)

- ❌ **Median material saving ≥ 3 % on ≥ 5 of 7 vs the best SVGnest arm, at a wall clock no worse than SVGnest cold** — median 0.0 %, 2/7 fixtures ≥ 3 %, clock ok on 7/7 (pre-registered @120 s vs warm, reported not gated: 0/7)
- ❌ **Sparrow @ 30 s already beats SVGnest cold on ≥ 4 of 7** — 2/7 fixtures
- ❌ **missing = 0, auditLayout clean, and same-seed material determinism on every fixture, every seed (§2 gates)** — agumon: placements differed (pre-recalibration record); dragonite: placements differed (pre-recalibration record); grovyle: placements differed (pre-recalibration record); latias: placements differed (pre-recalibration record); miltank: placements differed (pre-recalibration record); primarina: placements differed (pre-recalibration record); umbreon: placements differed (pre-recalibration record)
- ✅ **Seed spread (max − min) ≤ 2 % of the median on ≥ 6 of 7** — 7/7 within 2 % (worst 0.0 %)
- ✅ **No fixture regresses by more than 1 yard** — none

**Verdict, yard scale: KEEP SVGnest.**

## Page scale — pages (lower is better)

| fixture | pieces | original | contour | svgnest cold | svgnest warm | sparrow @30 s (median of 3) | sparrow @120 s | Δ best sparrow − svgnest warm |
|---|---|---|---|---|---|---|---|---|
| agumon | 16 | 60 | 60 | 50 | 50 | 40 | 40 | -10 (-20 %) |
| dragonite | 31 | 240 | 240 | 162 | 162 | 150 | 150 | -12 (-7.4 %) |
| grovyle | 24 | 65 | 64 | 34 | 34 | 39 | 40 | +5 (+14.7 %) |
| latias | 27 | 210 | 211 | 135 | 135 | 120 | 120 | -15 (-11.1 %) |
| miltank | 35 | 141 | 140 | 80 | 80 | 80 | 80 | 0 (0 %) |
| primarina | 14 | 109 | 109 | 78 | 78 | 70 | 70 | -8 (-10.3 %) |
| umbreon | 14 | 52 | 51 | 32 | 32 | 32 | 32 | 0 (0 %) |
| **suite total** | | **877** | **875** | **571** | **571** | **531** | **532** | **-40 (-7 %)** |

Pieces a page seam cuts in two (gluing), beside each block arm:

| fixture | svgnest cold | svgnest warm | sparrow @30 s | sparrow @120 s |
|---|---|---|---|---|
| agumon | 15 | 15 | 16 | 16 |
| dragonite | 27 | 27 | 28 | 29 |
| grovyle | 22 | 22 | 21 | 21 |
| latias | 25 | 25 | 25 | 27 |
| miltank | 32 | 32 | 34 | 34 |
| primarina | 13 | 13 | 14 | 14 |
| umbreon | 14 | 14 | 12 | 12 |

### Wall clock (pages scale)

| fixture | svgnest cold | svgnest warm | sparrow @30 s | sparrow @120 s | sparrow best arm — the clock clause 1 reads |
|---|---|---|---|---|---|
| agumon | 59.7 s | 1.8 s | 33.7 s | 123.0 s | 33.7 s @30 s |
| dragonite | 116.0 s | 43.1 s | 35.6 s | 125.1 s | 35.6 s @30 s |
| grovyle | 120.0 s | 10.6 s | 2.0 s | 1.2 s | 2.0 s @30 s |
| latias | 148.2 s | 22.0 s | 36.2 s | 122.8 s | 36.2 s @30 s |
| miltank | 719.8 s | 33.6 s | 37.7 s | 130.5 s | 37.7 s @30 s |
| primarina | 207.8 s | 6.0 s | 32.9 s | 129.5 s | 32.9 s @30 s |
| umbreon | 83.7 s | 2.6 s | 1.2 s | 1.8 s | 1.2 s @30 s |

### Seed spread at 30 s (pages scale)

| fixture | min | median | max | spread |
|---|---|---|---|---|
| agumon | 39 | 40 | 40 | 2.5 % |
| dragonite | 150 | 150 | 150 | 0.0 % |
| grovyle | 39 | 39 | 40 | 2.6 % |
| latias | 120 | 120 | 120 | 0.0 % |
| miltank | 80 | 80 | 80 | 0.0 % |
| primarina | 70 | 70 | 70 | 0.0 % |
| umbreon | 32 | 32 | 32 | 0.0 % |

### Correctness gates (pages scale) — all must pass before any Δ is read

| fixture | missing | overlaps | outside · cut | determinism | verdict |
|---|---|---|---|---|---|
| agumon | 0 | 0 | 0 · 16 cut | FAIL (re-run 40 vs 40) | FAIL — placements differed (pre-recalibration record) |
| dragonite | 0 | 0 | 0 · 28 cut | FAIL (re-run 150 vs 150) | FAIL — placements differed (pre-recalibration record) |
| grovyle | 0 | 0 | 0 · 21 cut | FAIL (re-run 40 vs 40) | FAIL — placements differed (pre-recalibration record) |
| latias | 0 | 0 | 0 · 25 cut | FAIL (re-run 120 vs 120) | FAIL — placements differed (pre-recalibration record) |
| miltank | 0 | 0 | 0 · 34 cut | FAIL (re-run 80 vs 80) | FAIL — placements differed (pre-recalibration record) |
| primarina | 0 | 0 | 0 · 14 cut | FAIL (re-run 70 vs 70) | FAIL — placements differed (pre-recalibration record) |
| umbreon | 0 | 0 | 0 · 12 cut | FAIL (re-run 32 vs 32) | FAIL — placements differed (pre-recalibration record) |

### Decision rule (pages scale)

- ❌ **Median material saving ≥ 3 % on ≥ 5 of 7 vs the best SVGnest arm, at a wall clock no worse than SVGnest cold** — median 7.4 %, 4/7 fixtures ≥ 3 %, clock ok on 7/7 (pre-registered @120 s vs warm, reported not gated: 2/7)
- ✅ **Sparrow @ 30 s already beats SVGnest cold on ≥ 4 of 7** — 4/7 fixtures
- ❌ **missing = 0, auditLayout clean, and same-seed material determinism on every fixture, every seed (§2 gates)** — agumon: placements differed (pre-recalibration record); dragonite: placements differed (pre-recalibration record); grovyle: placements differed (pre-recalibration record); latias: placements differed (pre-recalibration record); miltank: placements differed (pre-recalibration record); primarina: placements differed (pre-recalibration record); umbreon: placements differed (pre-recalibration record)
- ❌ **Seed spread (max − min) ≤ 2 % of the median on ≥ 6 of 7** — 5/7 within 2 % (worst 2.6 %)
- ❌ **No fixture regresses by more than 2 pages** — grovyle +5

**Verdict, pages scale: KEEP SVGnest.**

## Notes and limitations

- **Transport.** Node has no browser `Worker`, so sparrow ran in-process through the same
  vendored glue the lab worker runs, reusing the lab's own mapping (`sparrowSizeRun` /
  `sparrowPrintRun`). The worker transport itself is verified separately (S1: production build
  + `_scratch/sparrow-smoke.mjs`, 5/5). SVGnest likewise took its no-Worker serial path — the
  pool only ever added work, so the placements are the engine's either way.
- **Warm = in-process.** "Warm" is the engine's in-process pair cache (`clearNfpCaches()`
  between fixtures). IndexedDB (L4) does not exist in Node, so the warm column understates
  what a browser re-run gets; sparrow has no cache at all, cold-only, as the plan states.
- **Anytime vs convergent.** Sparrow's numbers are material-at-budget; SVGnest's are
  material-at-convergence. Both wall clocks are printed above.
- **Determinism (§2 gate) — failed, and the gate recalibrated.** Same seed, twice, different
  placements: all seven yard fixtures and every measured page fixture come back DIFFERENT,
  and the material is identical in every case (the `re-run` column: 2 vs 2, 32 vs 32,
  150 vs 150 …), so the artifact is in placement identity, not in the quality metric. An
  explicit budget is one sufficient cause — the bridge arms `BasicTerminator` with a
  wall-clock deadline (`kill()` is `Instant::now() > timeout`, split 80/20 across the phases)
  — but it is not the only one: the same check with `seconds: null`, where no deadline is
  armed at all, still came back DIFFERENT (primarina, strip 116.477 cm on both runs, 827 s
  and 609 s). Four causes we could control were each checked and ruled out on 2026-11-03:
  the seed *is* wired (`seed.parse::<u64>()` → `Xoshiro256PlusPlus::seed_from_u64`); there is
  no `HashMap`/`HashSet` anywhere in the bridge, sparrow or jagua-rs; `rand::random()` /
  `make_rng()` appear only in sparrow's CLI/bench/tui entry points, never in `optimize`; and
  `BasicTerminator::new()` is `timeout: None` with no default. What is left is inside
  sparrow's search loop, which we do not control. **Gate 6 is therefore recalibrated to
  material identity** (integration plan §10 and §12): treat sparrow as a quality engine, not
  a reproducible one — a re-run is a fresh sample, and the seed-spread table is the honest
  quality statement.
- **The clock clause — recalibrated, with the old verdict kept.** The pre-registered form
  required sparrow @120 s ≤ svgnest *warm*. That sub-condition is unsatisfiable by
  construction, not by measurement: it bills sparrow for its slowest arm against SVGnest's
  fastest state, and sparrow has no cache at all, so warm is a thermal state it can never
  reach. It also billed for time that bought nothing — @30 s already matches or beats
  @120 s on material on both scales (yard 27 vs 27, pages 531 vs 532). Clause 1 now reads
  sparrow's *cheapest arm that achieves its best material* against SVGnest *cold*, the only
  state both engines reach — the same cold-vs-cold basis clause 2 already used. The old
  figure is still printed in the evidence line, reported and not gated. On the measured data
  the recalibrated clock is 7/7 on both scales (yard: sparrow 32.9–37.7 s vs cold
  48.2–211.3 s; pages: 1.2–37.7 s vs 59.7–719.8 s). **The verdict does not change** —
  clause 1 still fails on material, not on the clock (yard median 0.0 %, 2/7 fixtures;
  pages 4/7 fixtures and grovyle +5).
- **Provenance.** The first pass was interrupted after the four yard scales; the missing arms
  were re-measured in a second pass, so every record above is a complete audited measurement
  either way. The determinism `re-run` detail field was added with that second pass — the four
  yard records from the first pass carry the verdict only.
- **Per-page arms are not compared.** sparrow is SPP-only; `original` and `contour` stay in
  the table as the no-cut baseline.
- **Suite totals** sum each column across the seven fixtures; the sparrow @30 s total sums
  per-fixture medians, so it is the "median pick per document" total, not one global run.

