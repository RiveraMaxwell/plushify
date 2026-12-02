# Sparrow speed — the levers that do not cost material

Status: **S7 (L1, parallelise) and S8 (L2, cache) both landed 2026-11-07; S9 (L3, `fast` preset)
optional and last.** Written 2026-11-06 after reading `sparrow/src/optimizer/mod.rs`,
`sparrow-studio/web/src/workers/*`, `sparrow-studio/web/wasm/src/lib.rs`, and the app's
`sparrowClient.ts` / `sparrow/worker.ts` / `runLab.ts` / `svgnest/persist.ts`. See §6 for what each
stage built and for the one measurement still outstanding.

**The question.** Make sparrow runs faster without giving back nesting quality and without making the
app heavy. The operator's first guess was a cache. A cache is one of three real levers, and it is the
*second* best of them — so this plan leads with the one that is bigger.

**The short answer.** Two levers are free of any quality question and are worth building:
**parallelise the two sparrow runs** (up to 2× on the sparrow portion) and **cache solved layouts**
(makes a re-run free). A third, the `fast` preset, is already measured at 11 % but trades
determinism, so it is a judgement call rather than a free win. Threads are measured at 10 % and are
the heaviest option by far, and S3 already closed them with a pre-registered consequence.

---

## 1. Where the time actually goes

`app/src/features/lab/runLab.ts:134-143` — the sparrow block is the last thing a lab run does, and
its two calls are **sequential**:

```ts
if (settings.sparrow) {
  if (scope !== 'print') {
    run.size  = [...run.size,  await runSparrowSize(polygons, progress, SPARROW_BUDGET)]
    update({ ...run })
  }
  if (scope !== 'size') {
    run.print = [...run.print, await runSparrowPrint(templates, context, progress, settings.columns, SPARROW_BUDGET)]
    update({ ...run })
  }
}
```

Each call carries `SPARROW_BUDGET = { seconds: 30, seed: '42' }` and `preset: 'standard'`. So a
document with sparrow on and both scopes selected pays **up to 60 s of solver wall clock, one after
the other**, and `sparrowClient.ts` holds exactly **one** `Worker`, whose `run()` blocks it for the
whole budget (`sparrow/worker.ts`: "`run()` blocks this worker for the whole time budget — sparrow is
a synchronous optimizer with no yield points").

The two calls are independent:

| | strip height | clearance | instance |
|---|---|---|---|
| `runSparrowSize` | `BOLT_CM - SIZE_MARGIN_CM * 2` | `SIZE_GAP_CM` | yard sheet |
| `runSparrowPrint` | `blockColumns * context.usableWidth` | `PRINT_GAP_CM` | page block |

Different geometry, different clearance, no shared mutable state, and `fromSparrowSolution` is pure.
Nothing about them needs to be serialised except the single worker.

**Measured cost of one arm.** §15's standard arm summed to 421 s of median solve time across 14 arms
(7 fixtures × 2 scales) — about 30 s each, which is the budget being spent in full. §14's `fast` arm
summed to 374 s. Those are the only wall-clock numbers that exist; everything below either reuses
them or is explicitly unmeasured.

---

## 2. The levers, ranked

| # | lever | measured win | quality cost | weight | verdict |
|---|---|---|---|---|---|
| L1 | parallelise size + print | up to **2×** on the sparrow portion | none — identical inputs, deterministic | ~30 lines | **build** |
| L2 | cache solved layouts in IndexedDB | re-runs become **free** | none — pure function of its inputs | ~70 lines | **build** |
| L3 | `fast` preset | **11 %** (§14) | noisier: seed spread 6.7 % vs 2.6 % | 2 strings | judgement call |
| — | threads | 10 % (§15) | none | heaviest — COOP/COEP + SAB + rayon pool | **closed by S3** |
| — | warm start | unmeasured | changes the search path | Rust change + rebuild | possible, unproven |
| — | skip-to-compression | unmeasured | cuts exploration | studio-only today | quality risk |
| — | lower the budget | linear | direct | 1 constant | excluded by the constraint |

---

## 3. L1 — parallelise the two sparrow runs

### Why it is safe

The solver is a pure function of `(instance JSON, seconds, seed, clearance, preset)`. §13 (2) proved
material determinism **14/14** — same inputs, same yards/pages/cut/missing, clean audit, twice in a
row, on every arm. Running two solves at once cannot change either result; it only changes when they
land. There is no shared state to race on: `pending` in `sparrowClient.ts` is keyed by an id, and
`fromSparrowSolution` allocates fresh arrays.

### The change

`sparrowClient.ts` keeps one worker today. It needs a pool of two, lazily spawned and reused:

- `idle: Worker[]` plus a `spawned` counter and a `MAX_WORKERS = 2` cap.
- `runSparrow` acquires an idle worker, or spawns one while under the cap, or queues.
- On `done` / `error` the worker goes back to `idle` instead of being dropped.
- `stopSparrow()` terminates every worker in the pool and rejects everything pending — the current
  behaviour, extended to N.

`runLab.ts` then fires both and joins once:

```ts
if (settings.sparrow) {
  const jobs: Promise<void>[] = []
  if (scope !== 'print') jobs.push(runSparrowSize(polygons, progress, SPARROW_BUDGET).then((r) => { run.size = [...run.size, r] }))
  if (scope !== 'size')  jobs.push(runSparrowPrint(templates, context, progress, settings.columns, SPARROW_BUDGET).then((r) => { run.print = [...run.print, r] }))
  await Promise.all(jobs)
  update({ ...run })
}
```

**Progressive fill is preserved, not lost.** Time-to-first-sparrow-row is unchanged (still ~30 s,
because the size solve is the long pole either way). What changes is that the print row arrives at
~30 s instead of ~60 s. Total time-to-complete halves.

### Cost, and the ceiling

- One extra wasm instance. The binary is **1,076,056 B**; two instances are ~2.2 MB. Not heavy.
- One extra wasm init on the second worker — `fetch` + compile of a 1 MB module. Unmeasured here;
  expect low hundreds of ms, against ~30 s saved. **Verify before shipping** (see §7).
- **The ceiling is core count.** On 1–2 logical cores the two solves timeshare and the win shrinks
  toward zero, possibly slightly negative from context switching. The pool is lazy, so a
  single-scope run still uses one worker and pays nothing. Mark the cap with a `ponytail:` comment
  naming the ceiling and the upgrade path (`navigator.hardwareConcurrency`, the same formula
  `solver.worker.ts:12` uses).

### What it does not touch

The SVGnest arms, the audit, `sliceBlock`, the previews, the bake. This is transport only.

---

## 4. L2 — cache solved layouts

### The operator's guess, and where it lands

A cache is sound here for the same reason L1 is: the solver is a pure function of its inputs. It is
the *second* best lever because it only helps a run whose inputs were already solved — it does
nothing for the first run on a new document.

### The gap is already documented

`app/docs/sparrow-vs-svgnest-comparison-plan.md:38` records the asymmetry plainly:

> Wall clock per arm per fixture, **cold** (no NFP cache for SVGnest; sparrow has no cache at all)
> and **warm** (SVGnest's L4 IndexedDB pairs; sparrow cold-only — an asymmetry we report, not hide).

L2 closes it.

### The pattern to copy, not invent

`app/src/features/lab/svgnest/persist.ts` already does exactly this for pair NFPs, and it is the
right shape:

- its **own** IndexedDB (`plushify-nfp`), not a table in the document DB — "this is a disposable
  cache … no schema version, no migration, nothing to lose";
- **raw IndexedDB**, no dependency;
- **jsdom-safe by construction**: `typeof indexedDB === 'undefined'` → reads answer `null`, writes
  do nothing, which `pool.test.ts:116-120` already pins;
- **one connection per page**, opened lazily and cached, because "opening per call would leak one per
  attempt of the yard ladder".

`sparrow/persist.ts` should be that file with a different `DB_NAME` (`plushify-sparrow`) and store
(`solutions`).

### The key

```
version + instance JSON + seconds + seed + clearance + preset
```

`version` is a new exported constant bumped whenever the vendored wasm under
`app/src/features/lab/sparrow/pkg/` is rebuilt — the studio's `SOLVER_REVISION` in `model.ts` is the
same idea. Without it, a rebuilt engine would serve stale layouts forever. Hash the instance JSON
rather than storing it: the sample instance is large (the shipped OBJ is 2.4 MB / 70k lines) and the
hash is what the key needs.

### The value, and one honesty problem

The value is the `SparrowSolution` — `strip_width`, `density`, `placed_items`. Small.

**The problem:** `SparrowSolution.run_time_sec` is the *engine's* cost, and the lab's own `ms` is
measured with `performance.now()`. On a cache hit `ms` is ~0 while `run_time_sec` still says 28.3 s.
The Levers cell would then read "solved in 28.3 s" for a run that took 3 ms. Spec: keep the original
`run_time_sec` (it is the real engine cost and the comparison tables depend on it) and append
`cached` to `sparrowNote`'s string so the cell says which it was. Do not silently report 0.

### Wiring

`LabWorkspace.tsx:227` `cleanCache()` drops "both halves" today — `clearPairCache()` and
`clearNfpCaches()`. It must also clear the sparrow store, or the button's own tooltip ("so the
SVGnest arms pay for their pairs from scratch") becomes a lie about sparrow. The button label says
"Clean cache & re-run" and is generic enough not to need rewording.

### What it buys, precisely

| scenario | hit? |
|---|---|
| first run on a new document | no |
| re-run, nothing changed | **yes — both sparrow arms free** |
| re-run after changing fabric only | **yes** — the instance is geometry-only |
| re-run after changing paper / columns | no — `sheetWidth` moves |
| re-run after toggling scope | the surviving arm hits |
| page reload | **yes** — IndexedDB outlives the tab |

Cap the store. An LRU by `savedAt`, or a plain count cap with oldest-first eviction — the SVGnest
report's own L4 note says "cap with an LRU" and the size is modest either way.

---

## 5. What is *not* a lever, and why

### Threads — measured, and closed

§15 measured threads at **10 %** on summed medians (419.7 s → 377.7 s) and 13.5 % on yard alone,
with **zero** material change (yard 27 = 27 on 7/7; pages 529 vs 531, both wins inside the noise
band). So the speed is real.

It is still not the answer here. Threads need app-wide COOP/COEP, `SharedArrayBuffer`, a rayon worker
pool, and a serial fallback — the heaviest change on the table by a wide margin, and directly against
"without making the program heavy". S3 pre-registered the consequence ("if (7) fails, do not ship
threads"), (7) failed, and the decision stands. Reopening a closed stage to chase 10 % when L1 gives
up to 2× on the same portion for 30 lines is not a trade worth making. The measurement stays in the
tree as the asset; the code stays unused.

### Warm start — exists in the engine, unexposed, unmeasured

`sparrow/src/optimizer/mod.rs:28-36`:

```rust
pub fn optimize(
    instance: SPInstance,
    mut rng: Xoshiro256PlusPlus,
    sol_listener: &mut impl SolutionListener,
    terminator: &mut impl Terminator,
    expl_config: &ExplorationConfig,
    cmpr_config: &CompressionConfig,
    initial_solution: Option<&SPSolution>,   // ← the bridge passes None
)
```

`Some(init_sol)` logs `"[OPT] warm starting from provided initial solution"` and `prob.restore()`s
it instead of running the `LBFBuilder` construction heuristic. So the capability is real and the
bridge (`wasm/src/lib.rs:107-108`) simply does not use it.

**Why it is not on the build list.** It needs a Rust change, a new bridge parameter, a wasm rebuild,
and a way to get a previous `SPSolution` back across the boundary — and it changes the search
trajectory, which makes it a *quality* question before it is a speed one. The construction heuristic
it skips is also a small fraction of a 30 s budget; exploration is 80 % of it
(`expl_cfg.time_limit = seconds * 0.8`). Unmeasured, speculative, and the most expensive thing here
to even try. Recorded so the next person does not rediscover it from scratch.

### Skip-to-compression — a quality risk

The studio exposes it (`useSolver.ts` `skipToCompression()`, gated on `canSkip`, the Exploration
phase, and an existing best). It ends exploration early. Exploration is what finds the initial
feasible layout and narrows the strip, and §16's rotation win came from giving the search *more*
room, not less. Nothing measures what skipping costs. Not a lever under "without sacrificing
quality".

### Lower the budget — excluded by the constraint

`SPARROW_SECONDS = 30` → anything less is a direct material trade. The constraint rules it out, so
it is not analysed.

---

## 6. Rollout stages

| stage | scope | exit criteria |
|---|---|---|
| S7 ✅ | **L1** — two-worker pool in `sparrowClient.ts`; `runLab.ts` fires both sparrow arms and joins | tsc clean; oxlint at baseline; lab suite green; **measured**: a both-scopes run's sparrow wall clock drops from ~2×budget to ~1×budget on a ≥4-core machine, and the size/print rows are byte-identical to a serial run of the same document |
| S8 ✅ | **L2** — `sparrow/persist.ts`; `runSparrow` reads before solving and writes after; `cleanCache()` clears it | tsc clean; oxlint baseline; lab suite green; jsdom test pins null-read / no-op-write; **measured**: a second identical run reports both sparrow arms as cached and the lab's elapsed drops by the sparrow portion |
| S9 | **L3** — `fast` preset, only if S7+S8 are not enough | the §14 dataset re-read on the app's own fixtures at the app's fixed seed; yard and pages unchanged on 7/7; the Levers cell names the preset |

S7 and S8 are independent and can land in either order. S9 is optional and last.

**S7 landed 2026-11-07.** What was built:

- `sparrowClient.ts` — `idle`/`live`/`waiting`/`pending` plus `MAX_WORKERS = 2`; `acquire()` takes an idle
  worker, spawns while under the cap, or queues; `release()` hands the worker to the next queued solve
  or parks it; `retire()` terminates and unparks. `onerror` rejects only the requests that were on the
  crashed worker. `stopSparrow()` rejects pending *and* queued, then terminates the pool.
- `runLab.ts` — the two sparrow arms are pushed as jobs and joined with `Promise.all`, each still
  calling `update()` as it lands, so progressive fill is unchanged.
- `sparrowClient.test.ts` (new, `// @vitest-environment node`) — 5 tests over a stand-in worker: two
  concurrent solves spawn two workers; a third queues and reuses the freed one; an error reply rejects
  and parks the worker; a crash fails only its own solve; Stop rejects in-flight *and* queued. jsdom
  has no `Worker`, so the pool was otherwise untested. Mutation-checked: breaking `release()`'s
  hand-off fails the queue test.

Verified: tsc clean, oxlint at the 1-warning baseline, lab suite 42/42 (37 + the 5 new), full suite
459/459. Two lab tests (`clears both caches…`, `walks every source…`) had fixed 250 ms / 2000 ms sleeps
that raced the run under load — one measured 4570 ms against a 5000 ms timeout. Both now poll for the
run being over instead of assuming a duration, which also cut them to ~1.1 s and ~0.4 s.

**S8 landed 2026-11-07.** What was built:

- `sparrow/persist.ts` (new) — `svgnest/persist.ts` with a different database (`plushify-sparrow`) and
  store (`solutions`): one lazily-opened connection, raw IndexedDB, `typeof indexedDB === 'undefined'`
  → null read / no-op write. `SPARROW_CACHE_VERSION = 1` is the first thing in every key, to be bumped
  on a wasm rebuild. The key is `version + hash(instance) + seconds + seed + clearance + preset`; the
  instance is hashed with cyrb53 (53-bit, synchronous, no dependency) because `crypto.subtle` is absent
  over plain HTTP and in a private window, and a cache that throws there is worse than one that misses.
  The store is capped at 50 with oldest-first eviction by `savedAt`.
- `runLab.ts` — `solveSparrow()` reads before solving and writes after; both arms go through it, so
  the pool from S7 and the cache compose without either knowing about the other. `sparrowNote` takes a
  `cached` flag and appends ` (cached)` while keeping the engine's own `run_time_sec`.
- `LabWorkspace.tsx` — `cleanCache()` clears the sparrow store alongside the NFP one, and the button's
  tooltip now says so instead of naming only the pairs.

Verified: tsc clean, oxlint at the 1-warning baseline, lab suite 48/48 (42 + 3 persist + 3 arm), full
suite 465/465. The three new arm tests are mutation-checked: breaking the read fails all three.

Two notes on what the tests actually pin. jsdom has no IndexedDB, so `sparrow/persist.test.ts` pins the
degradation (null read, no-op write) and the key's properties — including that a 70k-item instance
still makes a key under 80 characters. The hit path is exercised in `lab.test.tsx` through an
in-memory stand-in for the store, which is where the quality gate lives: a re-run's yards, placements,
audit, pages, seams and page rows are asserted equal to the cold run's, and the note says `(cached)`
while still reporting `solved in 0 s`. The plan's §4 table claims "re-run after changing fabric only"
is a hit; on this fixture it is not — `fabricInstances` selects by the pieces' `colorId`, so renaming
a fabric selects nothing and the instance changes. The test pins the property that is actually true
instead: the key tracks geometry, not the fabric label, so picking the other fabric of one document
misses and coming back to the first hits.

**S7's gate 6 is still open.** The second worker's wasm init cost (`fetch` + compile of a 1,076,056 B
module) is unmeasured — it needs a real browser, and this environment has none. The pool spawns
eagerly on the second concurrent solve, so if that cost turns out to be large the fix is to make
`acquire()` lazy on contention only; the code is structured for it. The determinism half of S7's gate 5
is covered by §13 (2) plus the pool test; the byte-identical-rows half needs the same browser run.
S8's own quality gate is covered in jsdom (see above), so what remains for both stages is one browser
session: measure the second worker's init, and confirm a real both-scopes run's sparrow wall clock
drops from ~2× budget to ~1× with a warm cache on top.

## 7. Verification gates (every stage)

1. `npx tsc --noEmit -p tsconfig.app.json` — clean.
2. `npx oxlint` — 0 errors, the 12 pre-existing fast-refresh warnings stay.
3. Lab suite (`src/features/lab` + `toolRegistry`) — green.
4. Full suite — green. (`sampleProject.test.ts` carries an explicit `120_000`; the lab stopwatch test
   polls rather than asserting an exact millisecond. Both were load flakes, fixed 2026-11-06.)
5. **The quality gate that matters:** for S7 and S8, run one document twice — once serial, once
   through the new path — and assert the size and print rows are identical in yards, pages, cut and
   missing. §13 (2) already establishes that the engine is deterministic; this gate establishes that
   the *transport* did not break it. A diff here is a bug, not noise.
6. For S7, record the actual wasm init cost of the second worker. If it is not clearly under a
   second, the pool should spawn lazily on contention only.

## 8. Risks

| risk | mitigation |
|---|---|
| Two wasm solves on a 2-core box timeshare, and the win is zero or negative | lazy pool; a single-scope run still uses one worker; measure before shipping (gate 6) |
| A stale cache serves a layout from a previous engine build | `version` in the key, bumped on every wasm rebuild |
| The Levers cell lies about what a cached run cost | keep `run_time_sec`, append `cached` to the note |
| `cleanCache()` no longer clears everything | add the sparrow store to it in the same change as L2 |
| IndexedDB unavailable (private window, quota) | `persist.ts`'s pattern: null read, no-op write, correct-but-slow |
| S9's `fast` lands worse on a fixture the §14 sweep did not cover | S9 is optional and gated on its own re-measurement at the app's fixed seed |

## 9. What this plan deliberately does not do

- No new dependency. Raw IndexedDB, as `svgnest/persist.ts` already does.
- No engine fork. Every lever is in the app's transport or in a bridge parameter that already exists.
- No change to the bake, the audit, `sliceBlock`, the previews, or the arm list.
- No reopening of S3. Threads stay closed; the measurement stays.
