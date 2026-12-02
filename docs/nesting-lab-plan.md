# New Nesting Lab — plan

Status: proposed (not started)
Date: 2026-09-23
Supersedes: `sdd-workspace/nesting-lab/` → archived at
`archive/nesting-lab-2026-09-23.zip` (+ `archive/nesting-svgnest-integration-plan.archived.md`)

## 0. Why a new plan

The old lab passed its gate but took **45 minutes** to do it. Measured, from the archived
`run.log` (the run that passed):

| Fixture | Pieces | Attempt | Cost |
|---|---|---|---|
| agumon | 24 | yard 4 / 3 | 20 s / 20 s |
| agumon | 24 | yard 2 (could not fit) | **600 s** |
| umbreon | 25 | yard 3 / 2 | 31 s / 21 s |
| miltank | 31 | yard 5 / 4 | 30 s / 30 s |
| miltank | 31 | yard 3 (could not fit) | **600 s** |

**88% of the wall time was the two attempts that failed to fit.** A failing attempt never
triggers `finish()` (that only fires on success), so it runs its entire budget looking for an
improvement that does not exist.

The gate itself did pass — `PASS` on all three fixtures, `PASS determinism` identical on all
three, min gap 0.82 / 0.75 / 0.77 cm, and fewer yards than the shelf-pack baseline on all
three (3 vs 4, 2 vs 3, 4 vs 5). So: **the algorithm works.** What is wrong is cost, and it has
three causes, all measurable.

## 1. The three causes, with the measurement

### 1.1 Failing attempts burn the whole budget (88% of wall time)

Already mitigated in the last iteration by capping a below-best-fit attempt at 20 individuals
instead of 60 → ~200 s instead of 600 s. That change is in the archive, but it was **never
verified live** because the archive happened first.

### 1.2 O(n²) no-fit polygons

`geometryutil.js:1417 noFitPolygon()` runs per ordered pair of placed parts, plus part-vs-bin:

| Fixture | Pieces | NFP computations per individual |
|---|---|---|
| agumon | 24 | 300 |
| umbreon | 25 | 325 |
| miltank | 31 | **496** |

The upstream demo nests ~10–15 shapes (≈50–120 NFPs) and converges on generation 1, because its
bin has slack and it stops immediately. Our fixtures genuinely compete for the band, so they run
the full budget.

### 1.3 Vertex count, and the tolerance trade

Measured mean vertex counts: agumon 42.3, umbreon 39.1, miltank 46.5. The upstream demo runs
~10. Coarsening `curveTolerance` 0.1 → 0.4 would cut each shape to maybe 15 vertices, ~8× cheaper
per NFP. **But the floor is real**: measured erosion at `curveTolerance 0.30` was **1.20 cm**
against a required gap of 0.5 cm. Coarsening tolerance without raising the erosion compensation
silently shrinks the audited gap. It is a trade, not a free win, and it must be re-measured.

### 1.4 The safety net is wall-clock, so it is not deterministic

`main.mjs` cuts at 600 000 ms and a stall watchdog at 30 s. Both are wall-clock. On a slower
machine the cut lands on a different step count, so a *would-be-successful* attempt could be cut
short and report a different yard count. This is the one determinism hole in the old gate.


## 2. Goal

A lab that answers the same question in **under 60 seconds**, on the same three real fixtures,
with the same acceptance criteria — so iteration is not painful and the gate can actually be
re-run. Target: the same PASS lines, in < 60 s, from a cold start.

## 3. What the new lab is

Not a fork of SVGnest. A **benchmark harness** around the app's own printLayout code that
answers: "does irregular nesting buy fewer yards than shelf-pack, and what does it cost?"

Location: `sdd-workspace/nesting-lab/` (same convention as `sdd-workspace/fur-clone/`).

### 3.1 Changes from the old lab, and why

| Old | New | Reason |
|---|---|---|
| Port-held zombie server, manual F5 | `node serve.mjs --port 0` (ephemeral port printed on the ready line) | no EADDRINUSE, no stale code |
| CDP-driven gate over a debug port | In-page **Run gate** button + `/__log` sink appending to `run.log` | shell tool calls are capped at 30 s; a run cannot be polled from one |
| Boot auto-ran the first fixture | Boot is passive; panel reads `not run yet — press Run A/B` | opening the page must not start minutes of work nobody asked for |
| Fixed step budget only | Fixed step budget **plus a step-counting safety net** | the 600 s wall-clock cut is the one real determinism hole |
| 60 individuals at every yard count | 60 at the baseline count, **20 below it** | 88% of the cost was failing attempts (1.1) |
| Same tolerance for every fixture | **measure first**: per-fixture tolerance/vertex curve, then decide | 1.3 is a trade and must not be assumed |

### 3.2 What is NOT changing

- `nesting/SVGnest/` stays as the upstream MIT reference, unmodified, served straight from
  `nesting/SVGnest/util/*` — never copied or forked.
- The seeded PRNG approach (`prng.mjs`): SVGnest's GA is the only `Math.random` consumer on the
  main thread, so one `installSeed()` makes a *step* reproducible.
- The acceptance criteria (§5 below), verbatim.

## 4. Files to build

All under `sdd-workspace/nesting-lab/`:

| File | Purpose |
|---|---|
| `serve.mjs` | static host, **ephemeral port** (`listen(0)`), prints the ready URL, hosts `/__log` |
| `index.html` | UI, loads the SVGnest runtime in order |
| `main.mjs` | browser glue: build SVG → run baseline + nest → audit → render both |
| `geometry.mjs` | the audit: overlap, gap, bounds, placed polygons *(keep from archive)* |
| `baseline.mjs` | pure shelf-pack model for sanity *(keep from archive)* |
| `fixture.mjs` | real-fixture loader `toPieces`/`parsePathData` *(keep from archive)* |
| `labels.mjs` | map SVGnest's anonymous `<g>` clones back to fixture names *(keep)* |
| `prng.mjs` | seeded `Math.random` *(keep)* |
| `check.mjs` | pure-math checks incl. the tolerance-vs-gap invariant *(keep, extend)* |
| `export-fixtures.mjs` | regenerate fixtures from the app's shipped `fitYardLayout` *(keep)* |
| `budget.mjs` | **new**: work budget in individuals, plus a deterministic step-count ceiling |
| `results.mjs` | same-basis row shape for REPORT.md *(keep)* |
| `probe-tolerance.mjs` | **new**: measures the tolerance → vertex → gap curve before any tuning |
| `REPORT.md` | generated readings between markers *(keep)* |

`fixtures/*.json` (agumon 24, umbreon 25, miltank 31) can be **copied straight out of the
archive zip** — they are derived from the app's shipped `fitYardLayout`, which has not changed.

## 5. Acceptance criteria (the gate)

Same as the old plan §6.4, unchanged. **Every criterion below was met by the archived run.**

1. SVGnest ≤ baseline on every metric; strictly better on ≥ 2 of the 3 fixtures.
   *Last measured: better on **3 of 3** (3 vs 4, 2 vs 3, 4 vs 5 yards).*
2. Deterministic (seeded) — identical output across runs.
   *Last measured: layout identical on all 3.*
3. No overlap, constant gap, grain preserved (rotations: 1), oversize handled.
   *Last measured: min gap 0.82 / 0.75 / 0.77 cm, zero overlap, zero out of bounds.*
4. Time budget — **revised**, see below.
5. User signs off in `REPORT.md`.

### 5.1 The revised time criterion

The old `< 3 s for the large fixture` was unreachable: measured 20–50 s per nest inside a
synchronous GA. It is replaced with an honest, falsifiable budget:

> The full gate (3 fixtures, deterministic re-run) completes in **under 60 s** on this machine
> (Ryzen 5 2500U, 8 cores), and the per-fixture report prints the measured split.

That is a real target, not a relabelled failure, and it is the thing that decides whether the
rest of the work is tolerable.

## 6. Phases

### Phase A — Rebuild the harness (fast, no research)

1. Copy `serve.mjs`, `index.html`, `main.mjs`, `geometry.mjs`, `baseline.mjs`, `fixture.mjs`,
   `labels.mjs`, `prng.mjs`, `results.mjs`, `check.mjs` out of the archive as the starting point.
2. Change `serve.mjs` to `listen(0)` + print the bound port. *(the old EADDRINUSE bug)*
3. Remove the auto-run from `loadFixtures()`. *(the "it starts nesting on open" bug)*
4. Add the in-page **Run gate** button and `/__log` sink. *(the only way a multi-minute run can
   be observed from a 30 s tool call)*
5. Add the per-attempt budget split (60 baseline / 20 below).
6. Replace the wall-clock safety net with a step-count ceiling.
7. `node check.mjs` — 31/31 green.

**Exit:** gate runs end to end from a button, `run.log` written, `check.mjs` clean.

### Phase B — Measure before tuning (the research part)

8. `probe-tolerance.mjs`: for each fixture, run the audit at `curveTolerance` 0.05 / 0.1 / 0.2 /
   0.4 and record (a) mean vertices per piece, (b) mean seconds per individual, (c) the audited
   min gap. Publish as a table.
9. From that table, pick the **coarsest tolerance whose audited gap still holds 0.5 cm** after
   compensation. This is the number that decides whether 45 min → 3 min is real.
10. If step 9 is not real, stop and report: the algorithm works (gate already passed) but the
    cost is inherent to real plush contours, and the honest recommendation is Phase 2 behind a
    worker + a "computing…" state with a generous budget.

**Exit:** either a measured ≤ 60 s gate, or a documented "not achievable" with the numbers.

### Phase C — Record and sign off

11. Populate `REPORT.md` from `run.log` (generated rows, not transcribed).
12. Tick the four achievable criteria; state the revised time line.
13. Request user sign-off.

**Exit:** `REPORT.md` signed off, or an explicit rejection with a reason.

## 7. Explicitly out of scope

- Porting the core into `app/src/features/print/svgNest.ts`. The old plan called this Phase 2;
  it stays blocked until the gate passes, and it is a separate piece of work.
- Forking SVGnest, or copying `nesting/SVGnest/` into the lab. It is served, never copied.
- Any change to `/app` source. The lab is a harness; nothing in `/app` depends on it.

## 8. Risks, stated up front

| Risk | Mitigation |
|---|---|
| Tolerance tuning breaks the audited gap | Phase B measures the gap **before** choosing any tolerance; `check.mjs` pins the invariant |
| 20-individual probe misses a valid tight packing | recorded yard count can be conservative; the gate asserts `≤ baseline`, not minimality |
| Rebuild reintroduces the old bugs | Phases A.2–A.6 are exactly the four bugs found in the old lab; `check.mjs` asserts boot is passive and the safety net counts steps |
| Still not under 60 s | Phase B step 10 is an explicit stop-and-report, not a silent overrun |

