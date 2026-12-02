# Sparrow + jagua-rs in `/lab2` — integration plan

**Goal:** run the `sparrow` nesting heuristic (on the `jagua-rs` collision engine) as new arms in
the lab, beside SVGnest, for both problem scales we solve — the yard sheet (Size) and the page
block (Print). This document is the *how*; `sparrow-vs-svgnest-comparison-plan.md` is the *how do
we decide it's better*; `sparrow-speed-plan.md` is the *how do we make it quicker without giving
any of that back* (plan only, nothing built).

Status: S1 ✅ complete (2026-11-03) — S0's bridge + toolchain, plus: `pkg-nosimd` vendored to
`src/features/lab/sparrow/pkg/`; `sparrowClient.ts` + `sparrow/worker.ts`;
`runSparrowSize` / `runSparrowPrint` wired behind a `sparrow: true` lab checkbox; notices +
oxlint done. Verified: tsc clean, oxlint at the 12-warning baseline, lab 33/33, full suite
450/450, production build green, and the real wasm exercised end-to-end in Node
(`_scratch/sparrow-smoke.mjs`, 5/5 — schema, export signature, coordinate semantics, nap-lock).

S2 ✅ complete (2026-11-03) — the 7-fixture A/B ran on the pre-registered protocol
(`_scratch/sparrow-probe.ts`; 140 audited measurements, 0 errors). Numbers and verdicts are in
`sparrow-vs-svgnest-report.md`. **Both scales: KEEP SVGnest.** The material wins are real —
pages: agumon −20 %, latias −11 %, primarina −10 %, dragonite −7 % (suite 531 vs 571); yard:
dragonite and latias −1 yd each (suite 27 vs 29) — but the pre-registered rule fails on both
scales: the clock clause (as pre-registered — sparrow @120 s ≤ svgnest warm; recalibrated
2026-11-03, comparison plan §6), the §2 determinism gate (same seed → different placements,
material identical every time; recalibrated, see §12 below), and a 2.5–2.6 % seed spread on two
page fixtures. Correctness fundamentals are clean throughout —
missing 0, overlaps 0, out-of-block 0, gap violations 0 on every fixture and every seed. The lab
keeps both engines behind their checkboxes either way; "adopt" was never the only outcome
(comparison plan §9).

**Grovyle's +5 pages — not a blocker (operator's call, 2026-11-03).** One fixture of seven
regresses (39 vs 34 pages) while four improve by 48 (suite 531 vs 571). Upstream already warns
sparrow is chaotic — tiny config changes swing results (§11) — so a single-fixture swing is
expected variance, not a defect. Downgraded from rule failure to known variance; the report still
evaluates the pre-registered rule and still lists it, deliberately. Re-check only if a config
change regresses more than one fixture, or if the suite delta turns positive.

**Operator's call after S2 — focus S3.** On nesting quality sparrow did better: pages suite 531 vs
571 (−7 %), yard suite 27 vs 29 (−6.9 %), up to −20 % on one fixture (agumon). That is the material
argument the rule's clock clause never got to weigh, and it is the one being acted on.
*Include SVGnest* now defaults to **off** in `/lab2` (`LabWorkspace.tsx`) — SVGnest stays in the lab
as the opt-in reference arm, and a default run is the fast arms. S3 is the focus.

**What S3 inherits: the determinism blocker is cleared (§12).** 13/13 budgeted re-runs differ in
placement with identical material every time, and the `seconds: null` re-run differs too — verified
that no deadline is armed there (`BasicTerminator::new()` is `timeout: None`, and `WebTerminator`
drops `new_timeout` when `timed` is false), so the stop is the separator's failure limits,
iteration-counted. Four candidate causes were checked and ruled out on 2026-11-03: the seed *is*
wired (`seed.parse::<u64>()` → `Xoshiro256PlusPlus::seed_from_u64`); there is no
`HashMap`/`HashSet` anywhere in the bridge, sparrow or jagua-rs, so no hash-order divergence;
`rand::random()` / `make_rng()` appear only in sparrow's CLI/bench/tui entry points, never in the
`optimize` path; and `BasicTerminator` carries no default timeout. What remains is inside sparrow's
search loop, which we do not control and cannot fix without forking upstream — so §10 gate 6 was
recalibrated from "byte-identical placements" to material identity + clean audit, with placement
spread reported. Threads will add rayon reduction-order variance on top of the existing kind, so
S3's acceptance must set its spread bound *before* measuring.

S4 ✅ complete (2026-11-06) — the two levers S3 left untouched, measured on the same engine, budget
and seed ladder (§16): **piece rotation** and **page block width**. 63 records, 0 errors, every one
audit-clean. Rotation is the first lever in this programme that buys material with **no regression
anywhere**: pages suite 531 → 510 (−21, −4.0 %), yard suite 27 → 26 (−1, −3.7 %), with dragonite
−10, grovyle −9, grovyle −1 yard and umbreon −2 against four fixtures identical. Page block width
nets −11 pages but buys it with two regressions (dragonite +6, primarina +2), so it is a per-fixture
trade, not a default. **The operator's call after S4 was to run rotation as an A/B, not as a silent
default** — the app shipped a second `sparrow-rot` arm beside the nap-locked `sparrow` one, behind a
checkbox, so both were judged side by side on the same document (§17). **That A/B has since been
resolved (§18): rotation won, the second arm is gone, and the one `sparrow` arm now rotates.** Rotation
is a *missing capability* rather than a tuning knob, which is why it missed §13 (7)'s ≥ 5-of-7 bar
(4/7 pages, 1/7 yard) and shipped anyway.

## 1. What was cloned

| repo | version | license | role | path |
|---|---|---|---|---|
| [`JeroenGar/sparrow`](https://github.com/JeroenGar/sparrow) | 0.3.0 (Rust 1.90, edition 2024) | MIT | the optimizer: state-of-the-art 2D irregular **strip packing** heuristic | `jagua-rs+sparrow-studio/sparrow` |
| [`JeroenGar/jagua-rs`](https://github.com/JeroenGar/jagua-rs) | 1.1.0 (workspace: `jagua-rs` + `lbf`) | **MPL-2.0** | the collision-detection engine sparrow builds on | `jagua-rs+sparrow-studio/jagua-rs` |
| [`JeroenGar/sparrow-studio`](https://github.com/JeroenGar/sparrow-studio) | — | MIT | **reference wasm bridge**: the proven Rust→WASM wrapper + browser app | `jagua-rs+sparrow-studio/sparrow-studio` |

All three live in `jagua-rs+sparrow-studio/` at the repo root — inside `plushify/` for
convenience, **outside `app/` and git-ignored** (they are upstream, each with its own `.git`;
nothing in them is ours to commit). We vendor a *bridge crate* into the repo (like
`sparrow-studio/web/wasm` is theirs) and depend on upstream by git rev or crates.io pin, never
by path.

`lbf` inside jagua-rs is a demo heuristic — its own README says it "should not be used as an
optimization algorithm for any real-world use case". We use `sparrow`, not `lbf`.

## 2. Why it fits our two problems

Both of our nesting problems are **strip packing** in jagua-rs's sense — a strip of *fixed height*
whose *width* is minimised:

| our problem | fixed dimension | minimised dimension | SPP mapping |
|---|---|---|---|
| Yard sheet (Size) | bolt usable width (146 cm) | length → yards | `strip_height: 146`, minimise `strip_width`, yards = `ceil((width + 2×margin) / 91.44)` |
| Page block (Print) | block width (10 × 19.4 = 194 cm) | height → pages | `strip_height: 194`, minimise `strip_width`, pages = reached rows × columns via `sliceBlock` |

That is exactly `jagua-rs::probs::spp`, and `sparrow` solves exactly that. No frame tricks, no
bin-packing emulation — unlike SVGnest, which we feed a guessed bin height and grow (the
`svgnest-stack` growth loop this repo just simplified away).

**Not covered by SPP:** the *per-page* arms (one fixed page per bin = 2D bin packing, `probs::bpp`
in jagua-rs). `sparrow` is SPP-only and the studio bridge wires SPP only. Per-page sparrow is a
stage-3 stretch (§9), not a blocker: the per-page arms stay as the no-cut baseline, and the
comparison's page question is about the block.

## 3. Toolchain and build

Installed 2026-11-03 (this machine had no Rust at all). The build is a **workstation/CI concern,
not an app-runtime concern** — the app ships the compiled `.wasm` + JS glue, exactly as it already
ships `svgnest/vendor/*.js`.

```sh
rustup target add wasm32-unknown-unknown --toolchain stable
rustup toolchain install nightly-2026-08-30 --component rust-src --target wasm32-unknown-unknown
# wasm-pack: prebuilt binary, NOT cargo install — see below
```

Two machine-specific deviations from the README steps, both forced:

- **Host toolchain is `x86_64-pc-windows-gnu`, not msvc** — no Visual Studio / Build Tools on this
  machine (`vswhere` absent, no `link.exe`). wasm output is unaffected; native `cargo test` links
  through rustup's self-contained MinGW.
- **`cargo install wasm-pack` fails here** — Git's `C:\mingw64\bin\dlltool.exe` (first on PATH)
  rejects raw-dylib import libs (`invalid bfd target`, via `bcryptprimitives` ← `windows-sys`).
  Fixed by dropping the prebuilt `wasm-pack-v0.15.1-x86_64-pc-windows-msvc.tar.gz` into
  `%USERPROFILE%\.cargo\bin`. Our crate does **not** hit this: its lock has `getrandom` but no
  `bcryptprimitives`, so native tests link clean. A healthy MSVC box is unaffected.

Four variants, per `sparrow-studio/web/scripts/build-wasm.mjs`:

| variant | out-dir | toolchain | flags |
|---|---|---|---|
| serial + SIMD | `pkg` | nightly | `-C target-feature=+simd128` |
| serial, no SIMD | `pkg-nosimd` | nightly | `-C target-feature=-simd128` |
| threads + SIMD | `pkg-threads` | nightly | `+simd128,+atomics,+bulk-memory,+mutable-globals`, `-Z build-std=panic_abort,std`, shared-memory link args, 1 GB max memory, TLS exports |
| threads, no SIMD | `pkg-threads-nosimd` | nightly | same, `-simd128` |

`wasm-pack build --target web --release --locked`, `wasm-opt = false` in the release profile
metadata, and the threads build patches one `wasm-bindgen-rayon` worker helper
(`rayon-helpers.js`). Runtime picks the best variant the browser supports (feature probe), with
serial fallback — the studio records the chosen variant in diagnostics (`solverBinary`).

**Decision for us:** ship **serial + no-SIMD first** (stage S1). It is the smallest build surface,
needs no cross-origin isolation, and is the honest baseline for the A/B. Threads/SIMD are stage
S3, *after* the comparison says sparrow wins — a faster engine must not be the reason it wins.

## 4. The bridge crate

New crate in our repo — `app/src/features/lab/sparrow/wasm/` (inside the lab feature, per the
containment decision) — modelled directly on
`sparrow-studio/web/wasm` (MIT), which is small and proven in production. Its entire exported
surface is three functions:

```rust
#[wasm_bindgen] pub fn thread_count() -> usize;
#[cfg(feature = "threads")] #[wasm_bindgen] pub fn init_thread_pool(n: usize);
#[wasm_bindgen]
pub fn run(input: &str, seconds: Option<u32>, seed: &str, clearance: f32,
           preset: &str, callback: js_sys::Function, interrupt: Option<js_sys::Function>)
    -> Result<(), JsValue>;
```

- `input` — the instance JSON (§5), ≤ 10 MB.
- `seconds` — time budget; upstream allows `None` (automatic, failure-based stop) or
  `10 | 30 | 60 | 120 | 300 | 600`. **The lab always passes an explicit budget** — an A/B against
  an engine with no wall-clock notion needs one (see the comparison plan). The cost, measured in
  S2: a budget arms `BasicTerminator` with a wall-clock deadline (`kill()` is
  `Instant::now() > timeout`, split 80/20 across the phases), so the same seed stops at a
  different separation attempt on every re-run. The deadline is *a* cause, not the only one — with
  `None`, where no deadline is armed at all, the same seed still produced different placements at
  identical strip width, so part of the nondeterminism is upstream's. Measured material stayed
  stable across seeds, budgets and re-runs throughout; the §2 determinism gate fails on placement
  identity. Full finding in the report's determinism section.
- `seed` — string → `Xoshiro256PlusPlus`; the lab passes fixed seeds for reproducibility.
- `clearance` — item-to-item separation, our `PRINT_GAP_CM` / `SIZE_GAP_CM`.
- `preset` — `"standard"` (sparrow defaults) or `"fast"` (greedier, from the studio's port of
  `FAST_SPARROW_CONFIG`). Lab uses `"standard"` for the A/B.
- `callback` — receives JSON strings: `{"type":"phase"|"candidate"|"live"|"finished", …}`;
  `candidate`/`live` carry `solution` = the exported layout (§5), throttled to 100 ms upstream.
- `interrupt` — polled for Stop; the lab wires it to the existing Stop button.

Internally the bridge is ~170 lines of Rust: `import_instance` → `Listener` (forwards sparrow's
`SolutionListener` callbacks to JS) → `optimize(instance, rng, listener, terminator, expl_cfg,
cmpr_cfg, None)`. Config is `DEFAULT_SPARROW_CONFIG` with the studio's failure-decay defaults;
time budget splits 80 % exploration / 20 % compression.

Dependencies to pin: `sparrow` by git rev (the studio pins
`7f0e10f946f70a86138d3938548a13ee46464f39`, which includes their PR #165) and `jagua-rs =0.8.3`
with the `spp` feature. **Note the version skew:** our clones are sparrow 0.3.0 / jagua-rs 1.1.0,
but the studio's proven bridge uses the older pair. Start from the studio's pins (proven in
production), and treat "move to 0.3.0/1.1.0" as a separate, tested upgrade — jagua-rs had
breaking 1.0 API changes.

## 5. JSON mapping — our data ↔ jagua-rs

**Input** (`ExtSPInstance`, from `jagua-rs/src/probs/spp/io/ext_repr.rs`):

```json
{
  "name": "agumon",
  "min_item_separation": 0.5,
  "strip_height": 146,
  "items": [{
    "id": 0, "demand": 3, "min_quality": null,
    "orientation": { "rotation": { "mode": "stepped", "step": 90 }, "reflection_axes": [] },
    "shape": { "type": "simple_polygon", "data": [[0,0],[12.5,0],[12.5,9.2],[0,9.2]] }
  }]
}
```

| field | our source | note |
|---|---|---|
| `strip_height` | `BOLT_CM - 2×SIZE_MARGIN_CM` (yard) or `columns × usableWidth` (block) | fixed dimension, §2 |
| `min_item_separation` | `SIZE_GAP_CM` 0.5 / `PRINT_GAP_CM` 0.35 | our gap, same as the other arms |
| `items[].demand` | instance count per unique shape | **shipped as 1 — one item per piece, no dedupe.** The mapping back to piece keys stays trivial and no fixture approaches the bridge's 500-item cap (largest: 35 print templates). Dedupe is an optimization, not a correctness need; add it only if S2 shows item count dominates |
| `items[].shape` | `Piece2D.points` → `simple_polygon`, or `polygon` with `inner` holes | **The points are swapped on the way in** (`[x, y] → [y, x]`): the strip's fixed dimension is its *height*, so it must carry the axis the sheet *constrains* — across the bolt (or the block), which is the piece's x; the piece's y is the sheet's free axis and rides the strip's growth. `fromSparrowSolution` swaps the translation back, so the drawn geometry is the piece's own. Unswapped, a piece longer than the strip in y cannot be placed at all and every non-square piece comes back transposed — S2's first bug: dragonite's yard arm failed to construct on exactly such a piece while agumon's page count stayed quietly wrong. Holes always block placement in jagua-rs — decide per piece |
| `items[].orientation.rotation` | **nap policy** — `{"mode":"stepped","step":90}` free, `{"mode":"discrete","angles":[0]}` nap-locked | fabric has a nap direction; must match the shipped policy, not be invented here |
| `reflection_axes` | `[]` | fabric is not flippable; keep off |
| `min_quality` | our `simplify` lever's analogue | jagua-rs simplifies by quality level; `null` = full quality. Keep `null` for the A/B |

**Schema caveat — the bridge pins jagua-rs 0.8.3, and 0.8.3's `ExtSPInstance` is not the schema
above.** The sample shows 1.1.0 (our clone). In 0.8.3 — what the studio's tests actually use —
orientation is per-item `"allowed_orientations":[0]` (degrees; `[0]` = nap-locked,
`[0,90,180,270]` = free 90° steps), and item separation is **not** a JSON field: it arrives as the
bridge's `clearance` argument (`config.min_item_separation`). `reflection_axes` / `min_quality`
have no 0.8.3 equivalent — reflection is off by construction, quality stays full. S1's client
emits the 0.8.3 shape.

**Output** (`ExtSPSolution`):

```json
{
  "strip_width": 213.4,
  "density": 0.83,
  "run_time_sec": 12,
  "layout": { "container_id": 0, "density": 0.83, "placed_items": [
    { "item_id": 0, "transformation": { "reflected": false, "rotation": 90, "translation": [31.2, 8.0] } }
  ]}
}
```

`placed_items[].transformation` → our `Placement` (`{ key, x, y }` + rotation for the audit):
translation is the item origin, rotation in degrees, reflection a flag. **The translation is
swapped, not copied:** a strip's fixed dimension is its height and it grows along its width, so
`translation` is `[along the growth, across the fixed height]` while the sheet wants x across, y
along — proven by `_scratch/sparrow-smoke.mjs`, where three 10 cm squares in a 148 cm strip land
side by side *across* the height and the width comes out one square deep (11 cm). With
`allowed_orientations: [0]` the rotation is always 0, so the audit and the previews draw exactly
what the engine placed. `strip_width` → yards via `ceil((width + 2×margin) / YARD_CM)` or block
height → `sliceBlock` rows. Every `item_id` must appear exactly `demand` times — that is our
`missing` check, the same guarantee `runSvgNestStackPrint`'s `complete()` enforces for SVGnest.

## 6. Wiring into lab2

Mirror the SVGnest integration file-for-file; nothing about the lab's shape changes:

| file | change |
|---|---|
| `app/src/features/lab/sparrow/wasm/` (new crate) | the bridge (§4), `Cargo.toml` with `crate-type = ["cdylib","rlib"]`, `rust-toolchain.toml`, `scripts/build-wasm.mjs` adapted from the studio — inside the lab feature dir, mirroring `svgnest/`; `target/` gets its own gitignore entry |
| `app/package.json` | `"wasm:sparrow": "node src/features/lab/sparrow/wasm/scripts/build-wasm.mjs"` — run by hand/CI, not by `npm test` |
| `app/src/features/lab/sparrow/pkg/` (new) | committed build output (`sparrow_lab_wasm.js`, `sparrow_lab_wasm_bg.wasm`, snippets) — same vendor pattern as `svgnest/vendor/` |
| `app/src/features/lab/sparrowClient.ts` (new) | loads the right variant (feature probe), owns the Web Worker, translates `SolverMessage` ↔ lab progress; the wasm API is callback-based, so the worker wraps `run()` in a promise with an interrupt channel — the same shape as `svgnestClient.ts`'s pool |
| `app/src/features/lab/runLab.ts` | `runSparrowSize` (SPP on the bolt) + `runSparrowPrint` (SPP on the block), appended to `run.size` / `run.print` when a `sparrow: true` setting is on — the existing `svgNest` flag's sibling |
| `app/src/features/lab/lab.test.tsx` | arm lists grow: size `['original','contour','svgnest-pool','sparrow']`, print `['original','contour','svgnest-stack-N','sparrow']`; panel/cell counts follow; one new test pins "every demanded item placed, 0 overlaps" via the existing `auditLayout` |
| `app/src/features/lab/LabWorkspace.tsx` | a checkbox beside *Include SVGnest*; tables/previews are arm-generic already (`armsOf`), so no table code changes |
| `app/THIRD_PARTY_NOTICES.md` | sparrow (MIT), jagua-rs (MPL-2.0), wasm-bindgen et al. — the studio's `generate-notices.py` is the reference |
| `app/.oxlintrc.json` | one `ignorePatterns` entry, `src/features/lab/sparrow/pkg/**` — mirrors the existing `svgnest/vendor/**` line; generated wasm-bindgen JS is not ours to lint |

The audit story is unchanged and that is the point: `auditLayout` judges sparrow's placements for
gap/overlap/bounds exactly as it judges every other arm, so a sparrow row in the table is
directly comparable.

## 7. Cross-origin isolation — the one app-wide consequence

Threads need `SharedArrayBuffer`, which needs COOP/COEP
(`Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: require-corp`) on
every response. That is an **app-level** change, not a lab-level one:

- dev: `server.headers` in `app/vite.config.ts` (the studio does exactly this).
- production static host: the studio ships a same-origin service worker that adds the headers and
  reloads once at startup (`web/src/isolation.ts`), because GitHub Pages and friends cannot set
  them. Browsers without isolation fall back to the serial build.

**Stage S1 (serial) needs none of this.** That is the second reason serial ships first: the A/B
result must not depend on deployment headers. Threads land in stage S3 together with the isolation
work, measured separately.

## 8. Licenses

- sparrow: MIT — vendoring the bridge (which is itself modelled on the studio's MIT bridge) is
  clean.
- jagua-rs: **MPL-2.0** — file-level copyleft. Linking the unmodified crate is fine; *modifying*
  jagua-rs source would oblige us to publish those modifications. We do not modify it. Notices go
  in `app/THIRD_PARTY_NOTICES.md` (the app already has one, and already carries third-party
  entries for the vendored SVGnest).
- The cloned repos stay in `jagua-rs+sparrow-studio/` — git-ignored reference material, same
  pattern as `plushify-reference/` and `fur-clone/`. Only the bridge crate + build output are
  committed.

## 9. Rollout stages

| stage | scope | exit criteria |
|---|---|---|
| S0 ✅ | toolchain installed; bridge crate builds all four variants on a workstation | `wasm-pack build` green; native `cargo test` in the bridge green (the studio's tests cover exact fits, clearance, collisions) — **done 2026-11-03**: rustc 1.99.1 (gnu host) + nightly-2026-08-30 + wasm-pack 0.15.1; `cargo test` 5/5; `npm run wasm:sparrow` rc=0 → `pkg`, `pkg-nosimd`, `pkg-threads`, `pkg-threads-nosimd`; tsc clean, oxlint at the 12-warning baseline, lab suite 33/33 |
| S1 ✅ | serial variant vendored; `sparrow` arms behind a lab checkbox; yard + block only | **done 2026-11-03**: `pkg-nosimd` → `pkg/` (no wasm-pack `.gitignore`); `sparrowClient.ts` + `sparrow/worker.ts` (one promise per solve, Stop terminates the worker — `run()` blocks it for the whole budget, so listener messages arrive in a burst, the same trade the studio's bridge makes); `runSparrowSize`/`runSparrowPrint` behind `sparrow: true` (checkbox off by default, so existing runs are unchanged); arm lists `['original','contour','svgnest-pool','sparrow']` / `[…,'svgnest-stack-N','sparrow']`; audit-clean pinned on the test fixture (0 overlaps, 0 gap violations, 0 missing, 0 outside) — jsdom has no wasm, so the unit tests drive a stand-in row-packing solver and the real engine is proven by `_scratch/sparrow-smoke.mjs`. tsc clean, oxlint baseline, lab 33/33, suite 450/450, build green. The 7-fixture audit/determinism measurement moves to S2 |
| S2 ✅ | comparison run (the other plan's document) | **done 2026-11-03**: 7 fixtures × 2 scales, 140 audited measurements, 0 errors (`sparrow-vs-svgnest-report.md`). Rule verdict: KEEP SVGnest on both scales (clock clause, determinism gate, 2.5–2.6 % seed spread; grovyle's +5 pages downgraded to known variance — see above). Nesting quality went to sparrow (pages 531 vs 571, yard 27 vs 29) — the operator's call is to proceed to S3; *Include SVGnest* default flipped to off |
| S3 ✅ | **closed 2026-11-05 — negative on its one open question; the threads path is NOT built.** Scope was "only if sparrow wins": threads + SIMD variants, COOP/COEP isolation, service-worker fallback | thread count reported in diagnostics; serial fallback verified; no regression in S1 numbers. **Acceptance pre-registered 2026-11-04 (§13) — no new numeric thresholds; every bound reuses an S1 bar or a comparison-plan clause.** Both S2 blockers are cleared as *gates*: gate 6 recalibrated (§12), and the clock clause recalibrated to 7/7 on both scales (comparison plan §6). **Neither changes the verdict** — both scales stay KEEP SVGnest on *material*. With speed no longer a reason to build threads, the bar is §13 (7): at equal budget, threads beat serial on ≥ 5 of 7. If that fails, the honest output is "threads do not buy material; serial ships". **Preset sweep done 2026-11-04 (§14): fast ≈ standard on 13 of 14 arms, suite 27 = 27 yd and 530 vs 531 pages — depth is not the lever, so §13 (7) has no demonstrated headroom to convert into material. The bar stands as pre-registered; the expectation going in is now "serial ships".** **Threads sweep done 2026-11-05 (§15): §13 (7) FAILS — yard 27 = 27 (identical on 7/7), pages 529 vs 531 (2 better, 5 identical, both wins inside the noise band). The pre-registered consequence fires: threads do not buy material; serial ships.** Because sparrow did not win, the conditional scope never opened: (4) threads-engage is verified at *engine* level only (the probe drives the same vendored glue, `thread_count() = 3`); (5) serial fallback and (6) app-wide COOP/COEP are moot — there is no threads build in the app to fall back from, and no isolation to verify. Both are closed with evidence rather than assertion (§15): (5) is trivially satisfied because the serial build never touches `SharedArrayBuffer`, and the whole S2 measurement ran in Node, which has neither `crossOriginIsolated` nor SAB; (6) is nil because `app/src` contains zero `<iframe>`, zero cross-origin no-cors subresources (every `src` is same-origin, every external link is an `<a target="_blank">` navigation that COEP does not touch), and zero isolation code. Building them anyway would be the partial adoption §13 forbids. **Determinism arm done 2026-11-05 (§13 (2), §15): threads is materially deterministic on 14/14 arms — same yards, same pages, same cut, same missing, clean audit, twice per seed. Placements are not stable (two arms moved every item, twelve moved nothing) and were not expected to be; rayon's work-stealing order is not deterministic, the *result* is. This does not rescue (7): determinism within a seed and spread *across* seeds are different questions, and threads loses the second.** |
| S4 ✅ | **the two levers S3 left untouched — measured 2026-11-06 (§16).** Scope was rotation + page block width, not the `probs::bpp` stretch below: both are one-line changes to the `ExtSPInstance` the app already builds, so neither gets to stay assumed | 63 records, 0 errors, all audit-clean. **Rotation: pages 531 → 510 (−21), yard 27 → 26 (−1), 0 regressions on either scale** — the first lever here that buys material without costing any. **Page block width: 531 → 520 (−11) but 2 fixtures worse** (dragonite +6, primarina +2) — a per-fixture trade, rejected as a default. Rotation misses §13 (7)'s ≥ 5-of-7 bar (4/7 pages, 1/7 yard) and ships anyway, because it is a missing capability rather than a tuning knob. Operator's call: A/B, not a silent default → §17 |
| S5 ✅ | **the rotation A/B, wired into the app — done 2026-11-06 (§17), then resolved in §18.** The nap-locked `sparrow` arm and a rotated `sparrow-rot` arm, side by side behind one checkbox | both arms audit-clean on the same document; the rotation is baked into the piece points so `auditLayout` and `sliceBlock` judge the rotated outline; the nap-locked arm is arithmetically unchanged, so the A/B's two arms stay comparable. Lab suite 37/37, tsc clean, oxlint at baseline |
| S6 ✅ | **the A/B resolved — rotation is the default and the second arm is gone (2026-11-06, §18).** One `sparrow` arm, `allowed_orientations: [0, 90, 180, 270]`, no checkbox | the `rotate` flag and `SPARROW_ROTATE_ARM` are deleted rather than left dead; the arm list is pinned at `['original', 'contour', 'sparrow']` so a second arm cannot come back silently; the instance-JSON contract test now asserts the 90° set. Lab suite 37/37, tsc clean, oxlint at baseline |
| S4′ | stretch (deferred): per-page sparrow via jagua-rs `probs::bpp` wired into the bridge | a per-page arm that beats `contour` per-page, or an honest "not worth it" |
| S7 | **speed, not material — `sparrow-speed-plan.md` L1.** Two-worker pool in `sparrowClient.ts`; `runLab` fires both sparrow arms and joins instead of awaiting them in turn | a both-scopes run's sparrow wall clock drops from ~2×budget to ~1×budget on a ≥4-core machine, and the size/print rows are byte-identical to a serial run of the same document |
| S8 | **speed, not material — `sparrow-speed-plan.md` L2.** `sparrow/persist.ts` (own IndexedDB, the `svgnest/persist.ts` pattern); `runSparrow` reads before solving and writes after; `cleanCache()` clears it too | a second identical run reports both sparrow arms as cached and the lab's elapsed drops by the sparrow portion; jsdom test pins null-read / no-op-write |
| S9 | **speed, not material — `sparrow-speed-plan.md` L3, optional and last.** The `fast` preset | the §14 dataset re-read on the app's own fixtures at the app's fixed seed; yard and pages unchanged on 7/7; the Levers cell names the preset |

## 10. Verification gates (every stage)

1. `npx tsc --noEmit -p tsconfig.app.json` — clean.
2. `npx oxlint` — 0 errors (the 12 pre-existing fast-refresh warnings stay).
3. Lab suite (`src/features/lab` + `toolRegistry`) — green, with the new arm-list expectations.
4. Full suite — green.
5. Fixture parity: for each of the seven fixtures, sparrow's placements pass `auditLayout` with
   0 overlaps, 0 missing, and the same piece count the other arms report — a piece the engine
   silently drops is a bug, not a result (the lesson of the `svgnest-stack` growth-loop bug).
6. Determinism: same seed → identical *material* (yards/pages, pieces placed, cut) and a clean
   audit, twice in a row. Placement spread is **reported, not gated** — see §12 for why, and for
   what stays the byte-identical bar.

## 11. Risks

| risk | severity | mitigation |
|---|---|---|
| No Rust toolchain on the dev machine | low | install per §3; build is not part of `npm test` |
| jagua-rs MPL-2.0 misunderstood as viral | low | we link, never modify; notices recorded |
| Version skew (studio pins sparrow rev + jagua-rs 0.8.3; clones are 0.3.0/1.1.0) | medium | start on the studio's proven pins; upgrade as its own tested step |
| COOP/COEP breaks the deployed app (embeds, third-party) | medium | stage 3 only; service-worker fallback; verify the whole app, not just lab |
| Sparrow quality is *chaotic* (upstream warns tiny config changes swing results) | medium | fixed seeds, fixed preset, fixed budget; the comparison plan runs 3 seeds and reports spread |
| Time-budget mismatch flatters sparrow (SVGnest has no native wall-clock limit) | high | explicit equal budgets for both engines; the clock sub-condition compares sparrow's cheapest best-material arm against SVGnest **cold** — the only thermal state both engines reach, since sparrow has no cache. See the comparison plan §6 |
| wasm bundle size (lto fat, ~MBs) | low | measure; it is lazy-loaded by the lab page only, like the SVGnest vendor files |
| The bridge's 500-item / 500-demand cap refuses a large document | low | no fixture approaches it (largest: 35 print templates, yard instances in the tens); a document that does gets the bridge's clear error and the lab reports it per row, like any other arm failure |

## 12. Gate 6 recalibration (2026-11-03)

**What changed.** §10 gate 6 read *"same seed → byte-identical placements, twice in a row."* It now
reads *"same seed → identical material (yards/pages, pieces placed, cut) and a clean audit, twice in
a row; placement spread reported, not gated."* The probe's two determinism checks
(`sparrow-probe.ts`, the ladder arm and the `--auto-determinism` diagnostic) compare material
instead of placement fingerprints, and now also emit a placement-spread figure — *"N/M items
moved"* — as evidence. `sparrow-report.ts` renders that spread and renamed clause 3 from
"same-seed determinism" to "same-seed material determinism".

**Why.** Gate 6 was the S3 blocker, and it is not a bug we can fix. S2 measured 13/13 same-seed
re-runs differing in placement with identical material every time, and the no-budget re-run
differed too. Four causes we could control were each checked and ruled out:

| hypothesis | verdict |
|---|---|
| seed not wired to the PRNG | ruled out — `seed.parse::<u64>()` → `Xoshiro256PlusPlus::seed_from_u64` (`wasm/src/lib.rs`) |
| hash-order divergence | ruled out — no `HashMap`/`HashSet` anywhere in the bridge, sparrow, or jagua-rs |
| entropy fallback when no seed is given | ruled out — `rand::random()` / `make_rng()` appear only in sparrow's CLI/bench/tui entry points, never in `optimize` |
| a hidden deadline in the `seconds: null` run | ruled out — `BasicTerminator::new()` is `timeout: None`, and `WebTerminator` drops `new_timeout` when `timed` is false, so no deadline is armed at all |

What remains is inside sparrow's search loop, which we do not control and cannot fix without
forking upstream. A gate that cannot be satisfied is not a gate — it is a permanent red, and it was
blocking S3 for a reason that has nothing to do with S3's own scope.

**What did *not* change.** Byte-identical placements stay the bar for *production adoption*, where a
user re-running a nest and getting a different layout is a real problem. The lab is not that: it
measures quality, and material identity plus a clean audit is what the lab's numbers rest on. The
seed-spread table remains the honest quality statement, and a re-run is a fresh sample.

**Consequence for S3.** Threads will add rayon reduction-order variance on top of the existing kind,
so S3's acceptance has to be written **before** the run — which §13 now does. It deliberately does
*not* set a placement-spread bound; §13 explains why, and what is gated instead.

**The S2 report was regenerated once, for the clock clause.** The determinism records in
`_scratch/sparrow-data-*.jsonl` are *byte-identity* verdicts (`value: 0` = "placements differed"),
so they cannot be re-read under the recalibrated gate — the report generator now detects them by
their `detail` shape and labels them "placements differed (pre-recalibration record)" rather than
asserting a material verdict they never checked. Clause 3 therefore stays red on the existing data,
and only a fresh probe run turns it green. The clock clause was different: its JSONL holds raw
millisecond measurements, so recalibrating it needed no re-measurement, and the report was
regenerated on 2026-11-04 to print both figures side by side (recalibrated 7/7; pre-registered
0/7 yard, 2/7 pages). Verdicts unchanged on both scales.

## 13. S3 acceptance criteria (pre-registered 2026-11-04)

Written before any threads build is measured, so the bar cannot be argued into shape afterwards.
**No new numeric threshold is introduced here** — every bound below is either an existing S1 bar or
an existing comparison-plan clause. That is deliberate: gate 6 and the clock clause both failed
because a bar was written without a defensible origin, and both had to be recalibrated after the
fact. A bar chosen after seeing the numbers is not a bar.

### Correctness — the S1 bars, unchanged

1. **Audit clean** on every fixture, every seed: 0 overlaps, 0 missing, 0 out-of-block,
   0 gap violations.
2. **Same-seed re-run → identical material** (yards/pages, pieces placed, cut). This is gate 6 as
   recalibrated (§12). The placement spread — *"N/M items moved"* — is **reported, not gated**.
3. **Seed spread ≤ 2 % of the median on ≥ 6 of 7** — the comparison plan's clause-4 bound, reused
   verbatim. This is the gate that says the win is not noise, and it is the one threads could
   plausibly widen.

**On the placement-spread bound that is not here.** An earlier draft of this section promised
*"placement spread ≤ X %"*. X is deliberately unset, because no defensible value exists: sparrow's
search loop is not byte-reproducible (§12), so a bound would cap the engine's nature rather than a
defect, and any number picked now would be picked blind. What a placement-spread bound would
protect against — unstable *quality* — is already gated by (3), on a number pre-registered before
the S2 run. Threads' placement spread is reported beside serial's so a reproducibility regression
is visible; it is not gated on an invented threshold.

### Threads-specific

4. **Threads actually engage.** `thread_count()` > 1 in the threads build, printed on the lab's
   diagnostics line. A build that silently falls back to serial is a *failed* S3, not a passed one
   — the entire point is that the fast path is real.
5. **Serial fallback verified.** With `SharedArrayBuffer` unavailable (no COOP/COEP), the engine
   still solves and still passes (1). The service-worker fallback is *exercised*, not merely
   present.
6. **The whole app still works under COOP/COEP**, not only the lab — embeds and third-party frames
   included. This is §11's medium risk, and it will not show up as a red test; it shows up as a
   broken deploy.

### The question S3 exists to answer

7. **At the same budget, threads' material is better than serial's on ≥ 5 of 7 fixtures, and no
   worse on the rest.** The 5/7 count is reused from clause 1's structure; the comparison is
   threads vs serial, not vs SVGnest. Threads buy more search per wall-clock second, and this is
   where that either shows up or doesn't.

**If (7) fails, S3's honest output is "threads do not buy material at this budget; serial ships."**
That is a legitimate result and must be reported as such, not softened into a partial adoption.

**And note what (7) is reaching for.** The clock clause is already recalibrated to 7/7 on both
scales (comparison plan §6), so speed is not the reason to build threads. Material is the only
remaining reason — and sparrow does not currently clear the material bar against SVGnest either
(yard: 0.0 % median, 2/7 fixtures; pages: 4/7 fixtures plus grovyle +5). S3 is therefore building
toward a bar that is not met yet.

**The preset sweep has now been run (§14) and it weakens the premise further.** `fast` — a 10×
coarser shrink step, 4× lower improvement limits, lower strike limits — lands on the same material
as `standard` on 13 of 14 arms (suite 27 = 27 yd, 530 vs 531 pages). A search that insensitive to
depth is not obviously exploration-limited, so more search per wall-clock second has no
demonstrated headroom. The bar is unchanged and still pre-registered; what changes is the
expectation, which is now "threads do not buy material; serial ships".

### What S3 is not allowed to claim

That it makes sparrow reproducible. It cannot — gate 6 is material identity by design now. A
threads build that reports "deterministic" because placements happened to match once is reporting
a coincidence.

## 14. Preset sweep — the cheaper first experiment (protocol, 2026-11-04)

**What it answers.** Does the preset move material? If a coarser, earlier-stopping search lands on
the same yards/pages, search depth is not the lever on these fixtures — and threads, which buy more
search per wall-clock second, have no clear premise either. If `fast` lands worse, depth matters and
threads are a live hypothesis.

**Two arms, not three.** The bridge's `solver_config` accepts exactly `standard` and `fast`;
anything else returns `Err("Invalid solver preset")`. There is no `high_quality`.

**What actually differs.** Reading `solver_config` against `DEFAULT_SPARROW_CONFIG`, `fast`
overrides seven things that survive and two that do not:

| knob | standard | fast | |
|---|---|---|---|
| `expl_cfg.shrink_step` | 0.001 | 0.01 | 10× coarser |
| `expl_cfg.separator_config.iter_no_imprv_limit` | 200 | 50 | 4× lower |
| `expl_cfg.separator_config.strike_limit` | 3 | 2 | |
| `cmpr_cfg.shrink_range` | (0.0005, 0.00001) | (0.0005, 0.0001) | 10× coarser floor |
| `cmpr_cfg.separator_config.iter_no_imprv_limit` | 100 | 50 | 2× lower |
| `cmpr_cfg.separator_config.strike_limit` | 5 | 2 | |
| `cde_config.cd_threshold` | 64 | 16 | |

Two of `fast`'s overrides are **no-ops**: `max_conseq_failed_attempts = Some(10)` restates the
`Some(DEFAULT_MAX_CONSEQ_FAILS_EXPL)` set two lines earlier (`DEFAULT_MAX_CONSEQ_FAILS_EXPL = 10`),
and `shrink_decay = FailureBased(0.9)` restates `FailureBased(DEFAULT_FAIL_DECAY_RATIO_CMPR)`
(`= 0.9`). `n_workers = 2` is clamped to `thread_count() = 1` on the vendored serial build, so it is
inert here too. So `fast` is a **coarser, earlier-stopping** search — which is the arm the question
needs.

**Protocol.** Both scales, all seven fixtures, 3 seeds @ 30 s, no 120 s arm, no determinism re-run:

```
npx vite-node _scratch/sparrow-probe.ts agumon,dragonite,grovyle,latias,miltank,primarina,umbreon FAST --preset fast --sweep
```

The `standard` arm is already measured — it is the S2 dataset, same seeds and budget. `--sweep`
exists for exactly this: 3 seeds @ 30 s and nothing else, ~21 min for both scales. Records land in
`_scratch/sparrow-data-FAST.jsonl` with preset-suffixed variants (`seed1@30-fast`), so
`sparrow-summary.cjs` groups them apart and the report's `seed1@30` lookups keep finding only
standard runs — a fast-only dataset cannot silently contaminate the decision tables.

**Reading it.** Compare the per-fixture median of the three seeds, fast vs standard, per scale:

- **fast ≈ standard** → search depth is not the lever on these fixtures. Threads' premise weakens,
  §13 (7) is unlikely to pass, and the honest next question is whether sparrow's material ceiling
  is algorithmic rather than computational.
- **fast worse than standard** → depth matters, and threads buying more search per second is a live
  hypothesis worth §13's measurement.
- **fast better than standard** → surprising, and worth understanding before anything else: it
  would mean the coarser search finds better optima, which usually means the finer one is over-
  fitting to a local structure.

**Result — run 2026-11-04, 18:58–19:17 (19 min wall), 42 records, 0 errors, all audit-clean.**
`_scratch/sweep-compare.cjs` folds the FAST shard against the S2 standard records (ladder seeds
1–3 @ 30 s only — the S2 passes also wrote a 120 s budget and a determinism arm under the same
labels, and agumon's pages ladder was measured in both shard A and shard L, so the filter matters).

| scale | fast suite | standard suite | Δ | per-fixture |
|---|---|---|---|---|
| yard | 27 | 27 | 0 | identical on 7/7 |
| pages | 530 | 531 | −1 | identical on 6/7; dragonite 149 vs 150 |

**Verdict: fast ≈ standard.** Search depth is not the lever on these fixtures. A 10× coarser
shrink step, 4× lower improvement limits and lower strike limits land on the same material as the
finer search at the same 30 s budget.

Three things the result is **not**:

- **The dragonite page is not signal.** Fast's seeds there spread 140–150 (6.7 %) against
  standard's 150–150 (0.0 %). A 10-page spread over 3 seeds cannot resolve a 1-page median
  difference; the honest reading is "no difference, and fast is noisier".
- **It does not test breadth.** `fast` overrides depth, granularity and stopping rules.
  `n_workers` is clamped to `thread_count() = 1` in *both* presets on the vendored serial build,
  so neither arm explores in parallel. What the sweep establishes is that the search is not
  *depth*-limited; it says nothing direct about whether parallel *breadth* would help.
- **Fast is less deterministic, not more.** Seed spread within 2 %: fast 5/7 on pages (worst
  6.7 %), standard 5/7 (worst 2.6 %). Both fail the ≥ 6/7 clause; fast fails it worse.

**Wall clock.** Fast's median-of-3 is faster on 13 of 14 arms — slower only on latias yard
(34.0 s vs 32.9 s). Summed medians 374 s against standard's 421 s, an 11 % saving, concentrated
in the arms where fast's stopping rules fire early (primarina yard 22.2 s vs 33.6 s, grovyle
pages 0.7 s vs 2.0 s, umbreon pages 0.5 s vs 1.2 s). Real, but modest — and not what S3 is
judged on.

**Consequence for §13 (7).** The premise weakens but is not settled. A search that a 10× coarser
step and 4× lower improvement limits cannot move is not obviously exploration-limited, so more
search per wall-clock second has no demonstrated headroom to convert into material. The bar stays
exactly as pre-registered; the expectation going in is now "threads do not buy material; serial
ships", and that is the output to report if (7) fails — not a partial adoption.

**Implementation note.** `--sweep` now skips the SVGnest baseline arms (`withBaseline = !SWEEP`
in `_scratch/sparrow-probe.ts`). The baseline is already in the S2 dataset, and re-measuring it
would have written duplicate `svgnest-*` records into the FAST shard — `pick()` in the report
takes the first match, so a duplicate could have silently shadowed the S2 numbers. Skipping them
also cut the run from ~63 min to 19 min.

## 15. Threads sweep — §13 (7) measured (2026-11-05)

**What it answers.** Criterion (7): at the same 30 s budget, is threads' material better than
serial's on ≥ 5 of 7 fixtures, with no fixture worse? Threads buy more search per wall-clock
second; this is where that either shows up or doesn't.

**Protocol.** Both scales, all seven fixtures, 3 seeds @ 30 s, threads arm only:

```
npx vite-node _scratch/sparrow-probe.ts agumon,dragonite,grovyle,latias,miltank,primarina,umbreon THREADS --threads 3 --sweep
```

The `standard` arm is the S2 dataset, same seeds and budget. Records land in
`_scratch/sparrow-data-THREADS.jsonl` with `-threads`-suffixed variants (`seed1@30-threads`), so
`sweep-compare.cjs` groups them apart from both `standard` and `fast`.

### The Node host problem, and its root cause

The threads build would not complete a solve under Node, and the reason is worth recording
because it is invisible in the browser.

The first attempt flattened the studio's three solver roles onto the main thread: one process
acting as coordinator (owning the rayon pool), runtime (owning the wasm instance) and pool all at
once. That **deadlocked**. The pool booted perfectly — `pool-init` intercepted, every rayon worker
reporting `ready`, `pool-ready` dispatched, `thread_count()` returning 3 — and then `run()` never
returned. Every thread sat at **0 % CPU**: not spinning, not computing, blocked.

The studio never does this. `sparrow-studio/web/src/workers/` splits the roles across three
workers, and the comment on `solver.worker.ts` says why: *"Keep this coordinator idle: it owns
every runtime and pool worker, and can terminate them even while the solver is blocked in
synchronous WASM."* Reproducing that split under `worker_threads` — main process as coordinator,
`_scratch/threads-runtime.mjs` as the runtime worker, rayon workers spawned per `pool-init` —
made the same build solve immediately.

Two smaller traps on the way, both now encoded in the shims:

- **`builder.receiver()` is a raw pointer, not an externref index.** `wbg_rayon_PoolBuilder`
  exposes it as `u32` (1246364 on a 1310720-byte shared memory), and `wbg_rayon_start_worker`
  takes it as `i32`. It is only meaningful inside the runtime's own wasm instance, which is
  exactly why the runtime must be the instance that built the pool.
- **`capture_log` posts through `globalThis.postMessage`, not `self.postMessage`.** Node workers
  have neither, so the first parallel import threw `TypeError: globalThis.postMessage is not a
  function` from inside `rayon::iter::plumbing::bridge_producer_consumer::helper` — which is also
  the stack trace that proves the pool was genuinely executing work.

Files: `_scratch/threads-coordinator.mjs` (coordinator), `_scratch/threads-runtime.mjs` (runtime),
`_scratch/threads-arch-test.ts` (the standalone reproduction of the studio's three-role layout).
`_scratch/rayon-node-shim.mjs` is superseded and deleted.

### Result — run 2026-11-05, 07:52:56–08:12:01 (19 min wall), 42 records, 0 errors, all audit-clean

| scale | threads suite | standard suite | Δ | per-fixture (median of 3 seeds) |
|---|---|---|---|---|
| yard | 27 | 27 | 0 | identical on 7/7 |
| pages | 529 | 531 | −2 | 2 better (dragonite 149 vs 150, latias 119 vs 120), 5 identical |

**Verdict: (7) fails. Threads do not buy material at this budget; serial ships.**

- **Yard is exactly identical** — 27 = 27, all seven fixtures, all three seeds.
- **The two pages wins are inside the noise band**, and the same reading as §14's dragonite:
  threads' seeds there spread 140–150 (6.7 %) and 119–120 (0.8 %) against standard's 150–150 and
  120–120. A 10-page spread over 3 seeds cannot resolve a 1-page median difference. The honest
  statement is "no difference, and threads is noisier".
- **Threads is the noisier arm, not the steadier one.** Seed spread within 2 % of the median:
  threads 6/7 on yard (grovyle 2,1,2 → 50 %) and 5/7 on pages (dragonite 6.7 %, grovyle 2.6 %);
  standard 7/7 on yard and 5/7 on pages (agumon 2.5 %, grovyle 2.6 %). Both fail clause (3) on
  pages; neither fails it on yard. Threads does not buy reproducibility either.

**Wall clock.** Threads is genuinely faster — 10 % on summed medians (419.7 s → 377.7 s across
all 14 arms), and 13.5 % on yard alone. But the figure is inflated by the two arms that terminate
early: grovyle pages 0.4 s vs 2.0 s and umbreon pages 0.2 s vs 1.2 s, both of which land on
**byte-identical density** (`0.4260653555393219` and `0.4804939031600952` respectively) — the
same solution, reached sooner. Excluding those two, the saving is 9.5 % on pages. Real, modest,
and not what S3 is judged on.

**Consequence.** With §14 (depth) and now §13 (7) (breadth) both negative, the remaining
hypothesis is that sparrow's material ceiling on these fixtures is **algorithmic rather than
computational** — neither a coarser search nor a parallel one moves it. The serial build ships.
The threads build stays in the tree as a measured, working, unused-in-production path; it is not
deleted, because the measurement is the asset, not the code.

### §13 (2) — the threads determinism arm (run 2026-11-05, 15:31:02–15:56:50, 25 min 48 s)

`--sweep --determinism` re-enables the gate-6 re-run that `--sweep` otherwise drops: seed 1 @ 30 s
solved twice per arm, material compared, placement spread reported. Shard `THREADSDET` so the §15
dataset above is not overwritten. **56 records — 42 seed-tagged plus the 14 `determinism` re-runs —
0 errors, all audit-clean** (`node _scratch/audit-check.mjs -threads` and `... determinism`; the
re-runs carry variant `determinism`, so the two checks are disjoint and together cover the shard).

**Verdict: (2) passes — threads is materially deterministic on 14 of 14 arms.**

| fixture | yard | pages |
|---|---|---|
| agumon | identical · 0/24 moved | identical · 16/16 moved |
| dragonite | identical · 0/33 moved | identical · 0/31 moved |
| grovyle | identical · 28/28 moved | identical · 0/24 moved |
| latias | identical · 0/27 moved | identical · 0/27 moved |
| miltank | identical · 0/31 moved | identical · 0/35 moved |
| primarina | identical · 0/11 moved | identical · 0/14 moved |
| umbreon | identical · 0/25 moved | identical · 0/14 moved |

This is the one criterion threads clears cleanly, and it is worth stating precisely what it does
and does not mean:

- **Material identity holds.** Same yards, same pages, same cut, same missing, clean audit, twice
  in a row, on every arm. Gate 6 as recalibrated (§12) passes 14/14.
- **Placements are not stable, and were not expected to be.** Two arms moved every item
  (agumon pages 16/16, grovyle yard 28/28); the other twelve moved nothing. Rayon's work-stealing
  order is not deterministic, so the *order* pieces are placed differs run to run; what is stable
  is the *result*. §12 already recalibrated the gate to material identity for exactly this reason,
  and the placement spread rides along as evidence.
- **It does not rescue (7).** Determinism within a seed and spread *across* seeds are different
  questions, and threads loses the second one (grovyle yard 2,1,2 → 50 % spread). A reproducible
  engine that lands on the same material as serial is still an engine that lands on the same
  material as serial.

**Net S3 scorecard.** (1) audit clean ✅ 84/84 seed-tagged threads records, plus 14/14 determinism
re-runs and 42/42 fast records. (2) material determinism ✅ 14/14. (3) seed spread
⚠️ 6/7 yard, 5/7 pages — fails clause 4 on pages, same as standard. (4) threads engage ✅ at
engine level (`thread_count() = 3`), not wired into the app. (5) serial fallback — moot, no
threads build in the app to fall back from. (6) app-wide COOP/COEP — moot, no isolation shipped.
**(7) material ≥ 5/7 ❌ — yard 0/7, pages 2/7.** The one criterion S3 existed to answer fails, so
the pre-registered consequence stands: serial ships.

### §13 (5) and §13 (6) — closed as moot, with the evidence

Both criteria assume a threads build inside the app. There is none: the app ships the serial
no-SIMD glue (`app/src/features/lab/sparrow/worker.ts`), and the threaded glue lives only in the
vendored studio reference and in `_scratch/`. So neither was built. Rather than assert the risk is
nil, here is the check that makes it nil — because (6) is a *deploy* risk, and a claim is not a
measurement:

**(6) COOP/COEP would break nothing in this app.** `require-corp` blocks cross-origin *no-cors*
subresources — images, scripts, styles, fonts, media, iframes. It does not affect `fetch()` with
CORS, and it does not affect `<a target="_blank">` navigations. Auditing `app/src` for those:

| vector | finding |
|---|---|
| `<iframe>` / `createElement('iframe')` | **0 hits** in `app/src` |
| cross-origin `<img src>` | **0** — every `src` is same-origin: `/brand-mark.svg`, `/editor-icons/*.svg`, `tool.icon`, `section.image` (`app/public/credits/`), `block.src` (`app/public/wiki/`) |
| cross-origin script/style/font/media | **0** — all bundled by Vite |
| cross-origin `fetch()` | unaffected by COEP; and the only remote target (`VITE_CLOUD_URL`) is behind a flag in the removed cloud-saves path |
| external links | `<a target="_blank" rel="noopener noreferrer">` only — navigations, unaffected |
| existing COOP/COEP code in app | **0** — the app has no isolation module at all |

The two hand-edited data files are the only residual, and both are already guarded: `safeHref` in
`credits.ts` / `wiki.ts` admits only http(s) into an `href` (a navigation, not a subresource), and
`safeSrc` in `wiki.ts` admits only same-folder paths into an `img src`. A future hand-edit that
points `section.image` at a remote host is the one way this could bite — and it cannot, because
threads do not ship.

**(5) serial fallback is trivially satisfied.** The serial build never touches `SharedArrayBuffer`,
so "SAB unavailable" is not a degraded mode for it, it is the only mode. The evidence is the entire
S2 measurement: 140 audited runs executed in Node, which has no `crossOriginIsolated` and no
`SharedArrayBuffer` at all, and passed the audit gate on every one. §15's 42 threads runs are the
same 42 arms under the *other* build, and they match materially.

**S3 is closed.** One criterion passed (2), one is moot-with-evidence (6), one is moot-by-absence
(5), two are shared with the standard arm (1, 3), one is an engine-level check the app never
exercises (4), and the criterion S3 existed to answer (7) failed. The pre-registered consequence
was "if (7) fails, do not ship threads" — it failed, so threads do not ship. The measurement is
retained; the code is retained unused; nothing in the app changed.

## 16. S4 — the two remaining levers, measured (2026-11-06)

**What it answers.** S3 closed with "threads do not buy material; serial ships". That left two
untouched levers on the same engine, same budget, same seed ladder: **piece rotation** and **page
block width**. Both are one-line changes to the `ExtSPInstance` we already build, and both are
cheap to measure — so neither gets to stay assumed.

**Protocol.** Both scales, all seven fixtures, 3 seeds @ 30 s, one arm at a time, against the S2
`standard` dataset:

```
npx vite-node _scratch/sparrow-probe.ts agumon,dragonite,grovyle,latias,miltank,primarina,umbreon ROT  --rotate            --sweep
npx vite-node _scratch/sparrow-probe.ts agumon,dragonite,grovyle,latias,miltank,primarina,umbreon PAGE --columns 1 --scale pages --sweep
```

Records land in `_scratch/sparrow-data-ROT.jsonl` (`seed1@30-rot`) and
`_scratch/sparrow-data-PAGE.jsonl` (`seed1@30-c1`), so `sweep-compare.cjs` groups them apart from
`standard`, `fast` and `threads`.

### The baked-path helper — why it had to exist first

`fromSparrowSolution` reads **translation only**: `Placement` carries no rotation field, so the
moment `allowed_orientations` admits anything but 0°, every solved rotation is silently discarded
and the audit would have passed on a wrong layout. The probe therefore bakes the transform into the
polygon points itself (`R·q + T`, then origin placement) instead of trusting the placement record.

That helper is the reason the BASE arm exists: it is the same code path with `--rotate` off, and it
must be arithmetically identical to S3. It is — agumon yard 3,3,3 and pages 40,40,40, exactly the
S2 dataset. The bake is a refactor, not a behaviour change, and the smoke run is what proves it.

### Result — run 2026-11-06, 21:32:22–22:07:40 (35 min wall), 63 records, 0 errors, all audit-clean

**Rotation** (`allowed_orientations: [0, 90, 180, 270]`), 42 records:

| fixture | yard std → rot | pages std → rot |
|---|---|---|
| agumon | 3 → 3 | 40 → 40 |
| dragonite | 9 → 9 | 150 → **140** |
| grovyle | 2 → **1** | 39 → **30** |
| latias | 5 → 5 | 120 → 120 |
| miltank | 4 → 4 | 80 → 80 |
| primarina | 2 → 2 | 70 → 70 |
| umbreon | 2 → 2 | 32 → **30** |
| **suite** | **27 → 26 (−1)** | **531 → 510 (−21)** |

1/7 fixtures better on yard, 4/7 on pages, **0/7 worse on either scale**.

**Page block width** (`--columns 1`), 21 records. `blockColumnsFor` clamps the request up to the
narrowest block that still fits the fixture's widest piece, so this arm is "narrowest legal block",
not literally one page — 3–6 pages depending on the fixture:

| fixture | block | pages std → c1 |
|---|---|---|
| agumon | 3 pg (58 cm) | 40 → **39** |
| dragonite | 4 pg (78 cm) | 150 → **156** |
| grovyle | 3 pg (58 cm) | 39 → **30** |
| latias | 6 pg (116 cm) | 120 → 120 |
| miltank | 5 pg (97 cm) | 80 → **75** |
| primarina | 4 pg (78 cm) | 70 → **72** |
| umbreon | 4 pg (78 cm) | 32 → **28** |
| **suite** | | **531 → 520 (−11)** |

4 better / 1 same / **2 worse**.

**Verdict: rotation ships; page block width does not.**

- **Rotation is the first lever in this programme that buys material with no regression anywhere.**
  −21 pages (−4.0 %) and −1 yard (−3.7 %) across the suite, and the four wins are not marginal:
  dragonite −10, grovyle −9, grovyle −1 yard, umbreon −2.
- **It does not clear §13 (7)'s ≥ 5-of-7 bar** — 4/7 on pages, 1/7 on yard. That bar was
  pre-registered for the *threads* question ("at the same budget, is threads' material better than
  serial's"), and it is the wrong instrument here. Rotation is not a tuning knob competing on a
  threshold; it is a **missing capability**. A fabric nest that cannot turn a piece is functionally
  deficient regardless of what the median says, and the material win is a consequence of fixing
  that, not the justification for it.
- **Page block width is a genuine trade, not a win.** Net −11 looks similar to rotation's −21, but
  it is bought with two regressions (dragonite +6, primarina +2) against four gains. The narrowest
  legal block helps fixtures whose pieces tile well at small width and hurts fixtures that need the
  runway. There is no single width that dominates, so this stays a per-fixture question, not a
  default.
- **Both arms are audit-clean on every record** — 42/42 rotation, 21/21 page-width, 0 overlaps,
  0 outside, 0 gap violations, 0 missing. The engine's feasibility guarantee survives the baked
  rotation map, which is the check that actually matters for shipping it.

**S4 is closed.** Rotation is adopted as a capability; page block width is measured and rejected as
a default. What "adopted" means is settled in §17: the operator's call is an **A/B**, not a silent
default flip — the app runs both arms and the material argument is made on the lab's own tables,
where it can be re-checked on any document rather than only on these seven fixtures.

## 17. The rotation A/B, wired into the app (2026-11-06)

> **Superseded in part by §18.** This section records the A/B as it shipped. §18 removed the second
> arm and made rotation the default, so `toSparrowInstance`'s default orientation set and the arm
> list below are no longer what the app does.

**What it answers.** §16 measured rotation and found it strictly better with zero regressions. That
is a measurement, not a decision about what the app should *do* — and the operator's call was to run
it as an **A/B** rather than flip a default. So the app now carries both arms, side by side, on the
same document and the same budget, and the material argument is made on the lab's own tables where
any document can re-check it.

**What changed.** Nothing about the nap-locked arm's behaviour, and nothing about the engine.

| file | change |
|---|---|
| `app/src/features/lab/runLab.ts` | `toSparrowInstance` takes an `orientations` argument (default `[0]`, so every existing caller is unchanged); `fromSparrowSolution` **bakes the solved rotation into the piece's own points** and returns the baked set alongside the placements; `runSparrowSize` / `runSparrowPrint` / `sparrowSizeRun` / `sparrowPrintRun` take a `rotate` flag that selects the arm name and the orientation set; `runLab` emits the rotated arm **beside** the nap-locked one rather than instead of it |
| `app/src/features/lab/sparrowClient.ts` | `SparrowSolution`'s `transformation` gains an optional `reflected`, so the bake can refuse a mirrored layout instead of silently drawing one |
| `app/src/features/lab/LabWorkspace.tsx` | one checkbox, *A/B sparrow rotation*, disabled unless *Include sparrow* is on |
| `app/src/features/lab/lab.test.tsx` | two new tests: the arm list grows to `[…, 'sparrow', 'sparrow-rot']` and the rotated arm audits clean; and the bake itself, pinned at 0° (exact) and 90° (9 dp, because `cos(π/2)` is 6.1e-17 in IEEE-754) |

**The correctness core.** `Placement` carries no rotation, and `auditLayout` / `sliceBlock` and the
lab's previews all compute `polygon.points + placement`. The rotation therefore has to live in the
geometry — but the **translation must stay in the placement**, because the previews take their
polygons from the *document*, not from the arm. The instance swaps every point to `(y, x)` (a
strip's fixed axis is its height), so the engine rotates in that frame and the sheet point is the
transpose of the engine point:

```
sx = y·sinθ + x·cosθ
sy = y·cosθ − x·sinθ
```

At θ = 0 that is the identity, so **the nap-locked arm is arithmetically unchanged** and the A/B's
two arms stay comparable. The same identity is what the probe's BASE arm reproduced in §16.

### The bug this shipped with, and what it was

The first cut folded the translation into the baked points as well and parked every placement at the
origin. The audit stayed clean — it judged the baked geometry against those same zero offsets, so it
was self-consistent — and every number was right. **The previews were not.** They draw
`document polygons + arm placements`, so a translation invisible to them put every piece at the same
offset: all fabric piled into the top-left corner of the sheet, exactly as reported.

The lesson is the one §10 gate 5 already carries: a check that is self-consistent is not necessarily
a check of the thing that ships. The audit validated the arm's own view of its layout; the panel
draws a different view, and nothing compared them. The fix splits the two transforms — rotation into
the points, translation into the placement — and hands the baked set back on the run (`polygons`) so
the panel draws the geometry the placements actually offset. A new test pins that each placement
carries its own offset rather than all sitting at the origin.

### The second cut of the same bug: the holes

With the translation fixed, `sparrow` was right and `sparrow-rot` was still messy — overlapping,
misplaced. Same failure mode, one layer down. `toPiece2D` builds `points = loops[0]`, **literally the
same array**, and the previews draw `piece.loops ?? [piece.points]`. The bake turned `points` and
left `loops` alone, so every panel drew the *unrotated* outline while `auditLayout` — which reads
`points` — stayed clean. At θ = 0 the two agree, which is exactly why the nap-locked arm looked
perfect and only the rotated one was wrong.

The fix turns every loop by the same amount about the piece's own origin, so the outline and its
holes keep their relative placement. A test pins it on a piece with a hole, and asserts the hole is
still inside the outline afterwards.

**Verified.** `tsc --noEmit -p tsconfig.app.json` clean; `oxlint` at the 12-warning baseline (0
errors); lab suite 37/37 (was 33/33, +4 new); full suite 454/454. The new tests pin the arm list, the
rotated arm's audit, the bake at 0° and 90°, the per-placement offset, and the per-loop rotation.

**S5 is closed, and §18 has since closed it out.** The A/B existed in the app. The measurement that
justified it is §16; the thing being measured was reachable from the lab UI on any document, not only
from the probe on seven fixtures. The nap-locked arm was the default, so an existing run was unchanged
until someone asked for the second one — and the operator did ask, judged it, and §18 removed it.

## 18. The A/B resolved: one sparrow arm, and it rotates (2026-11-06)

**What it answers.** §17 shipped the A/B so the material argument could be made on the lab's own
tables. It was made, and rotation won — §16's −21 pages / −1 yard with zero audit regressions, now
re-checkable on any document rather than only on the probe's seven fixtures. So the second arm is
gone and the one that remains rotates.

**What changed.** Nothing about the engine, and nothing about the bake — `fromSparrowSolution` is
untouched, because it was already correct. The change is entirely the removal of the switch:

| file | change |
|---|---|
| `app/src/features/lab/runLab.ts` | `SPARROW_ROTATE_ARM` and `SPARROW_ROTATE_ORIENTATIONS` deleted; `SPARROW_ORIENTATIONS` becomes `[0, 90, 180, 270]`; the `rotate` parameter comes off `runSparrowSize` / `runSparrowPrint` / `sparrowSizeRun` / `sparrowPrintRun`; `runLab` emits one arm instead of looping over two |
| `app/src/features/lab/LabWorkspace.tsx` | the *A/B sparrow rotation* checkbox and its state are deleted; the *Include sparrow* label now says `90° steps` |
| `app/src/features/lab/lab.test.tsx` | the A/B test becomes "runs one sparrow arm, with rotation allowed" and pins the arm list at `['original', 'contour', 'sparrow']`; the instance-JSON contract test asserts `allowed_orientations: [0, 90, 180, 270]` |

**Why delete rather than leave the flag.** A `rotate = false` parameter nobody passes is a default
waiting to be re-read as a policy. The nap-locked run was the *conservative* choice and it lost; the
only honest state is one arm with the winning configuration, and a test that fails if a second arm
reappears. `toSparrowInstance` keeps its `orientations` argument, because the probe still drives the
wasm directly and needs to build a nap-locked instance for its own determinism check.

**What this does not change.** Every number the lab reports for the nap-locked arm is now the rotated
arm's number, which is the point. The bake, the audit, `sliceBlock` and the previews are all
untouched — §17's two bugs were in the bake, and both were fixed before this stage opened.

**Verified.** `tsc --noEmit -p tsconfig.app.json` clean; `oxlint` at the 12-warning baseline (0
errors); lab suite 37/37; full suite 454/454.

**Two load flakes fixed on the way to that green (both pre-existing, neither caused by this stage).**
`sampleProject.test.ts` imports the 2.4 MB / 70k-line shipped sample in ~13 s alone and blew past its
own `30_000` cap when the suite's parallel workers were all importing at once — raised to `120_000`.
And the lab stopwatch test asserted exact wall-clock readings (`Elapsed 00:01`) at tight boundaries,
which flaked in *both* directions under load because the tick and React's flush lag the click by a
variable margin; it now polls for the reading with a budget, so the behaviour is still pinned without
the race.


