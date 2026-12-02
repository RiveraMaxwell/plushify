# Auto-row block width Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Improve the shipped narrowest-legal print block width only if current Sparrow measurements prove a useful page reduction without adding a second 30-second wait.

**Architecture:** Measure the current engine on the seven print fixtures. If one alternate width offset from the legal width clears the pre-registered gate, compare exactly two widths (legal and alternate) concurrently through the existing two-worker pool; return fewer pages, prefer legal width on ties, and fall back to either successful result if the other solve fails. Otherwise keep today's narrowest-legal width unchanged and start Phase F.


**Tech Stack:** TypeScript, Vitest, jagua-rs 0.8.3 sparrow bridge (wasm, in a Web Worker), existing `sparrow/persist` IndexedDB cache.

**Spec:** This plan implements the follow-up recorded in `app/docs/sparrow-adoption-plan.md` §3.4 ("per-document block width") and is informed by the width table in `app/docs/print-page-stack-plan.md` §4.6. Both travel with this plan.

---

## What "auto-row" means here (read this first)

The user's term is *auto-row*. In the code the knob is `blockColumns` — the block is `blockColumns` **pages wide** and grows to as many **rows** as the nest needs. So auto-row = *choose the block width automatically*, and the row count already falls out for free (`rows = ceil((strip_width − overlap) / stepY)`).

What shipped on 2026-11-13 was the first, crudest version of this:

```ts
const blockColumns = Math.max(Math.ceil((widest - overlap) / stepX), 1)
```

That replaced a fixed 10 with the **narrowest legal** width. It is a big win over `Math.max(10, …)` (877 → 524 pages suite-wide) but it is **not** the best width per document, and the repo already has the data to prove it.

### The evidence that narrowest-legal is not optimal

`print-page-stack-plan.md` §4.6 measured page count against block width on A3 (nestContours, older engine, but the shape of the curve is what matters):

| fixture | 2 | 3 | 4 | 6 | 10 |
|---|---|---|---|---|---|
| agumon | 28 | **23** | 24 | 23 | 27 |
| umbreon | — | **15** | 16 | 16 | 18 |
| miltank | — | 45 | 44 | **42** | 48 |

Two things to take from it:

1. **The optimum is interior, not at the narrowest.** agumon's narrowest is 2 (28 pages) but 3 gives 23. Narrowest-legal costs agumon 5 pages, umbreon 2, miltank 3.
2. **The curve is flat-ish and noisy.** agumon 3 and 6 both give 23; miltank's best is 6, not 3. So this is a *search*, not a formula — which is exactly why the next step is measurement-driven rather than analytic.

### The honest risk, stated up front

For an ideal packer, `pages ≈ totalPieceArea / (usableWidth × usableHeight)`, i.e. **independent of block width**. All the variation in that table is packer inefficiency, not geometry. So:

- The **upside is small and fixture-dependent** — single-digit pages per document, not the 40 % the clamp already bought.
- The **cost is real** — each candidate is a full solve (seconds to tens of seconds).
- Therefore Task 1 measures the spread through the *current* sparrow engine before any production code changes. If the spread does not clear the gate in Task 2, **this plan stops there** and Phase F begins anyway. That is a good outcome, not a failure.

## Global Constraints

- Production Print has no wasm fallback: a candidate that throws must not lose the layout. Keep the first successful candidate as the floor and treat later failures as "no improvement".
- Backwards compatibility for the **lab** arms: `blockColumnsFor` in `app/src/features/lab/arms.ts` is the *fairness control* for engine comparisons (`sparrow-vs-svgnest-comparison-plan.md` §7.3) and must keep its fixed `STACK_COLUMNS = 10` default. Do **not** change it in this plan.
- Determinism: same document + same seed must give the same width. The candidate list is geometry-derived, so this holds as long as ties are broken narrowest-first.
- Page count is the only metric. Do not trade a page for solve time, glue seams, or cut length.
- Version floors and dependencies: none added. `ponytail:` — no new package for this.
- Full runs exceed the 30 s tool cap. Redirect to a file and poll (see §6 of `sparrow-handoff.md`).

---

### Task 1: Measure the width→pages curve on the current sparrow engine

**Files:**
- Create: `_scratch/auto-row-probe.ts`
- Modify: `app/src/features/print/printLayout.ts` (add optional `blockColumns` override to `PrePrintSettings` — measurement only, no behavior change)
- Test: none; this task produces data, not behavior.

**Interfaces:**
- Consumes: `createPrePrintLayout(project, settings)`; `PrePrintSettings` gains `blockColumns?: number`.
- Produces: `legalBlockColumns(pieces, usableWidth, overlap): number` exported from `printLayout.ts`; `_scratch/auto-row-results.jsonl` with rows `{ fixture, paper, columns, pages, seconds }`. Task 2 folds these to decide GO/NO-GO; Task 3 reuses `legalBlockColumns` as the search floor.

- [x] **Step 1: Extract the legal-width formula, and add an opt-in override**

In `app/src/features/print/printLayout.ts`, extend the settings type:

```ts
export type PrePrintSettings = { paper: PaperSize; allowanceMm: number; marginMm: number; tileOverlapMm: number; blockColumns?: number }
```

Hoist the existing inline formula into a named export, so the probe and the layout cannot drift:

```ts
/** Narrowest legal block: the fewest whole page columns whose usable width still fits the widest piece. */
export function legalBlockColumns(pieces: Piece2D[], usableWidth: number, overlap: number): number {
  const stepX = usableWidth - overlap
  const widest = Math.max(...pieces.map((p) => Math.max(...p.points.map(([x]) => x)) - Math.min(...p.points.map(([x]) => x))))
  return Math.max(Math.ceil((widest - overlap) / stepX), 1)
}
```

Replace the three inline lines (the `stepX` / `widest` / `blockColumns` block at the top of the
block-strip section) with:

```ts
const legalColumns = legalBlockColumns(pieces, usableWidth, overlap)
// Requested width is a floor, never a ceiling; the widest piece must still fit.
const blockColumns = Math.max(settings.blockColumns ?? legalColumns, legalColumns)
```

Leave the comment about the narrowest-legal win in place — it is still the default behaviour.

- [x] **Step 2: Build the probe**

Create `_scratch/auto-row-probe.ts`, reusing fixture loading and worker shim from
`_scratch/sparrow-probe.ts`. Task 3 ships exactly one `AUTO_ROW_OFFSET`, so the probe measures that
**same behaviour directly**: call the real `createPrePrintLayout` once per candidate offset and
record what it returns (it solves `[legal, legal + d]` and keeps the better):

```ts
const FIXTURES = ['agumon', 'dragonite', 'grovyle', 'latias', 'miltank', 'primarina', 'umbreon']
const OUT = '_scratch/auto-row-results.jsonl'
writeFileSync(OUT, '')
for (const name of FIXTURES) {
  const { project } = await parseProjectData(new Uint8Array(readFileSync(`test_file/${name}.riverify`)))
  const settings = { paper: 'A4', allowanceMm: project.productionProfile.allowanceMm, marginMm: 8, tileOverlapMm: 6 }
  const legal = legalBlockColumns(buildPieces(project, settings), 21 - 2 * 0.8, 0.6)  // see Step 1
  for (const offset of [0, 1, 2, 3]) {
    const started = performance.now()
    const layout = await createPrePrintLayout(project, { ...settings, blockColumns: legal + offset })
    const seconds = (performance.now() - started) / 1000
    appendFileSync(OUT, JSON.stringify({ fixture: name, paper: 'A4', offset, columns: legal + offset, pages: layout.pages.length, seconds }) + '\n')
  }
}
```

`buildPieces` replicates `createPrePrintLayout`'s piece build (the `fullPlacements → Piece2D`
mapping); `legalBlockColumns` is the exported helper from Step 1, so probe and layout cannot drift.
At `offset 0` both solves are the same width, so the single-solve base case is measured too.
28 solves total; the legal-width solve is cached and reused across offsets.

- [x] **Step 3: Run probe, redirected**

Run: `cd app && node node_modules/vite-node/vite-node.mjs ../_scratch/auto-row-probe.ts > ..\_scratch\auto-row-probe.txt 2>&1`
Expected: 28 rows (7 fixtures × 4 widths), no failures. Runtime is minutes; redirect and poll, do not block.


- [x] **Step 4: Record results**

Add a `## Task 1 result` section to this plan: fixture × width table, elapsed time, and each fixture's minimum-page width. Do not change production's default width yet.

**Result (2026-11-13).** 28/28 solves, `EXITCODE=0`, **0 errors**, 15.1 min of measured solver time (~33 s per solve, one 4.0 s warm-cache hit on grovyle 6c). Data: `_scratch/auto-row-results.jsonl`; fold: `_scratch/auto-row-task1-summary.cjs`. Widths are the resolved `layout.blockColumns` the layout reported, not the requested offset.

| fixture | legal width | legal pages | widths measured | best measured | delta |
|---|---:|---:|---:|---:|---:|
| agumon | 3 | 39 | 3c:39, 4c:36, 5c:35, 6c:36 | 5c / 35 | −4 |
| dragonite | 4 | 152 | 4c:152, 5c:145, 6c:144, 7c:140 | 7c / 140 | −12 |
| grovyle | 3 | 30 | 3c:30, 4c:32, 5c:30, 6c:30 | 3c / 30 | 0 |
| latias | 6 | 114 | 6c:114, 7c:112, 8c:120, 9c:116 | 7c / 112 | −2 |
| miltank | 5 | 75 | 5c:75, 6c:72, 7c:77, 8c:72 | 6c / 72 | −3 |
| primarina | 4 | 68 | 4c:68, 5c:65, 6c:66, 7c:69 | 5c / 65 | −3 |
| umbreon | 4 | 24 | 4c:24, 5c:25, 6c:24, 7c:28 | 4c / 24 | 0 |

Survey totals: legal **502**, best **478** (−4.8 %).

Three findings Task 2 must respect:

1. **The measured legal widths are smaller than the plan assumed** (3–6, not 5–10), so `legal + 3` is a real 6–9 column block, and the offsets do not all stay inside the "at most 3 solves" budget for wide fixtures.
2. **Two fixtures (grovyle, umbreon) gain nothing.** Any single fixed offset that regresses them fails the per-fixture clause — grovyle already regresses at offset 1 (30 → 32).
3. **The curve is non-monotone and fixture-specific.** dragonite keeps improving to the widest measured (7c), while latias and primarina turn upward after one step. A single global offset cannot be each fixture's optimum; the gate in Task 2 is written to reject exactly that.


- [ ] **Step 5: Commit**

```bash
git add app/src/features/print/printLayout.ts _scratch/auto-row-probe.ts
git commit -m "measure print block width vs page count"
```

---

### Task 2: Decide, against a gate fixed before the numbers

**Files:**
- Create: `_scratch/auto-row-fold.cjs`
- Modify: this plan file (verdict section)

**Interfaces:**
- Consumes: `_scratch/auto-row-results.jsonl` from Task 1.
- Produces: a **GO / NO-GO** line plus, on GO, the literal candidate rule Task 3 implements.

- [x] **Step 1: Write the fold**

Create `_scratch/auto-row-fold.cjs`. It must print, per fixture, pages at each measured width
(legal, +1, +2, +3); then, per offset `d ∈ {1, 2, 3}`, the suite total and how many fixtures beat
the legal width:

```js
const rows = require('node:fs').readFileSync('_scratch/auto-row-results.jsonl', 'utf8')
  .split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line))
const byFixture = (fixture) => rows.filter((row) => row.fixture === fixture).sort((a, b) => a.offset - b.offset)
const pages = (f, d) => { const mine = byFixture(f); const hit = mine.find((row) => row.offset === d); return hit ? hit.pages : mine[0].pages }
const base = (f) => pages(f, 0)
let sumBase = 0, sumOff = { 1: 0, 2: 0, 3: 0 }
for (const fixture of [...new Set(rows.map((row) => row.fixture))]) {
  sumBase += base(fixture)
  for (const d of [1, 2, 3]) sumOff[d] += pages(fixture, d)
}
for (const d of [1, 2, 3]) {
  const wins = [...new Set(rows.map((row) => row.fixture))].filter((fixture) => pages(fixture, d) < base(fixture)).length
  console.log(`offset +${d}: suite ${sumBase} → ${sumOff[d]} (${(((sumOff[d] - sumBase) / sumBase) * 100).toFixed(1)}%), beats legal on ${wins}/7 fixtures`)
}
```

- [x] **Step 2: Run the fold**

Run: `node _scratch/auto-row-fold.cjs`
Expected: three offset lines plus one per fixture.

- [x] **Step 3: Apply the gate and record the verdict**

The gate was fixed before the numbers were seen:

```
GO iff  (a) some offset d ∈ {1, 2, 3} never regresses a fixture, AND
        (b) the same offset d is at least 3 % below narrowest-legal across the suite, AND
        (c) exactly one width is added — the panel keeps its single-solve wall clock because
            the pool holds two workers and the pair runs concurrently.
NO-GO otherwise (keep narrowest-legal, start Phase F).
```

A regression means a fixture prints more pages at `legal + d` than at `legal`.
`ponytail:` a per-fixture offset would win more, but this plan ships one constant — the simplest
thing that clears the gate, and one wrong fixture costs one wasted solve, not a wrong layout.

Add a `## Task 2 verdict` section with the folded table, the GO/NO-GO line, and — on GO — the exact
offset `AUTO_ROW_OFFSET = d` Task 3 implements.

**If NO-GO:** write the failed clause with its numbers, commit, and go to Task 4. Phase F then
starts with no production change from this plan.


## Task 2 verdict

**NO-GO.** Keep the current narrowest-legal production width; skip Task 3. None of the three fixed offsets satisfies the pre-registered gate:

| offset | suite pages (legal → offset) | change | fixtures beaten | regressions |
|---:|---:|---:|---:|---|
| +1 | 502 → 487 | −3.0% (15/502 = 2.99%; short of the strict ≥3% gate) | 5/7 | grovyle +2; umbreon +1 |
| +2 | 502 → 496 | −1.2% | 3/7 | latias +6; miltank +2 |
| +3 | 502 → 491 | −2.2% | 3/7 | latias +2; primarina +1; umbreon +4 |

**Failed gate clauses:** (a) every offset regresses at least one fixture; (b) no offset reaches 3% suite improvement. Clause (c) is not sufficient to rescue either failure. The suite's measured per-fixture best (478 pages, −4.8%) is not a candidate production rule: it chooses a different offset per fixture and requires extra solves. No production code changed for Task 2.

Next per plan: skip Task 3 and proceed to Task 4 (verify NO-GO, record outcome, then hand off to Phase F). Task 2 commit intentionally deferred: `_scratch/` is outside the app Git repository and this worktree has extensive unrelated staged changes.

- [ ] **Step 4: Commit**

```bash
git add _scratch/auto-row-fold.cjs app/docs/superpowers/plans/2026-11-13-auto-row-block-width.md
git commit -m "fold block-width sweep and record the gate decision"
```

---

### Task 3: Implement the two-width comparison (GO only)

**Files:**
- Modify: `app/src/features/print/printLayout.ts`
- Modify: `app/src/features/print/prePrintLayout.test.ts`

**Interfaces:**
- Consumes: the `AUTO_ROW_OFFSET` integer chosen in Task 2's verdict.
- Produces: no new export. `createPrePrintLayout` keeps its signature and return type; it just solves
  two widths and returns the better one.

- [ ] **Step 1: Add the constant**

At the top of `printLayout.ts`, next to the other tuning constants:

```ts
/** Second block width tried alongside the narrowest legal one; chosen by measurement (Task 2). */
const AUTO_ROW_OFFSET = 1
```

`ponytail:` one global offset, not a per-document search. It is the laziest thing the Task 2 data can
justify, and a wrong constant costs one wasted solve, not a wrong layout.

- [ ] **Step 2: Write the failing tests first**

Add to `prePrintLayout.test.ts`:

```ts
it('returns the narrower layout when it has no more pages', async () => {
  const source = project()
  runSparrow.mockResolvedValue({ strip_width: 10, layout: { container_id: 0, density: 1, placed_items: [{ item_id: 0, transformation: { rotation: 0, translation: [0, 0] } }] }, run_time_sec: 0 })
  const layout = await createPrePrintLayout(source, { paper: 'A4', allowanceMm: 10, marginMm: 8, tileOverlapMm: 6 })
  // Both widths tie at one page, so the legal (first) width must win.
  expect(JSON.parse(runSparrow.mock.calls[0][0] as string).strip_height)
    .toBeLessThan(JSON.parse(runSparrow.mock.calls[1][0] as string).strip_height)
  expect(layout.pages.length).toBe(1)
})

it('still returns a layout when the alternate width fails', async () => {
  const source = project()
  runSparrow.mockResolvedValueOnce({ strip_width: 10, layout: { container_id: 0, density: 1, placed_items: [{ item_id: 0, transformation: { rotation: 0, translation: [0, 0] } }] }, run_time_sec: 0 })
  runSparrow.mockRejectedValueOnce(new Error('sparrow reported no feasible layout'))
  await expect(createPrePrintLayout(source, { paper: 'A4', allowanceMm: 10, marginMm: 8, tileOverlapMm: 6 })).resolves.toBeDefined()
})

it('keeps the existing error when no width can be solved', async () => {
  runSparrow.mockRejectedValue(new Error('sparrow reported no feasible layout'))
  await expect(createPrePrintLayout(project(), { paper: 'A4', allowanceMm: 10, marginMm: 8, tileOverlapMm: 6 }))
    .rejects.toThrow('sparrow reported no feasible layout')
})
```

- [ ] **Step 3: Run them; confirm they fail**

Run: `cd app && npx vitest run src/features/print/prePrintLayout.test.ts --config vitest.config.ts`
Expected: FAIL — `runSparrow` is still called once, so `calls[1]` is undefined.

- [ ] **Step 4: Replace the single solve with the concurrent pair**

In `createPrePrintLayout`, keep piece generation, legality checks, and slicing unchanged. Replace the
single solve with a **concurrent pair** — the pool holds 2 workers (`sparrowClient.ts` `MAX_WORKERS`),
so this costs the same wall clock as one solve:

```ts
const legalColumns = legalBlockColumns(pieces, usableWidth, overlap)
const widths = [legalColumns, settings.blockColumns ?? legalColumns + AUTO_ROW_OFFSET]
const solves = widths.map(async (columns) => {
  const stripHeight = columns * usableWidth
  if (rejectsInstance(pieces, stripHeight, options.clearance)) throw new Error(`Too little cut area (${pieces.length} piece(s)) to build a sparrow strip; widen the block or lower the allowance.`)
  const input = toSparrowInstance(pieces, stripHeight)
  const key = sparrowCacheKey(input, options)
  const solution = await readSparrowCache(key) ?? await runSparrow(input, options)
  if (solution.layout.placed_items.length !== pieces.length) throw new Error('Sparrow returned a partial print layout.')
  void writeSparrowCache(key, solution)
  return { columns, solution }
})
const settled = await Promise.allSettled(solves)
```

Then pick:

1. Keep only fulfilled results whose `fromSparrowSolution(...).missing` is empty.
2. From those, build the page count with the **existing slicer** and choose the fewest pages, ties
   broken by `columns` ascending — so a tie keeps the legal width.
3. If none are valid, rethrow the first rejection (today's error surface, unchanged).
4. Run mapping, seam rotation, and page slicing **once**, on the winner only.

Do not add a retry loop, a candidate search, or a preset change. Do not touch the lab's
`blockColumnsFor` or its fixed-ten fairness default.

`ponytail:` two concurrent solves assume the pool has both workers free. In PrintStudio it does; if
`runLab` ever calls this while its own solves are in flight, the second solve queues behind them and
the pair costs 2×. Accept that until a measurement says otherwise.

- [ ] **Step 5: Run focused tests and typecheck**

Run: `cd app && npx vitest run src/features/print/prePrintLayout.test.ts --config vitest.config.ts`
Expected: PASS.
Run: `cd app && npx tsc -b`
Expected: exit 0.

- [ ] **Step 6: Commit**

```bash
git add src/features/print/printLayout.ts src/features/print/prePrintLayout.test.ts
git commit -m "print: solve legal and legal+offset block widths in parallel"
```


---

### Task 4: Verify and hand off to Phase F

**Files:**
- Modify: `app/docs/superpowers/plans/2026-11-13-auto-row-block-width.md`
- Modify: `app/docs/sparrow-adoption-plan.md` only to record the auto-row outcome and explicit next phase.

**Interfaces:**
- Consumes: Task 2 verdict; Task 3 implementation only if GO.
- Produces: final evidence and explicit Phase F handoff. Do not mark Phase F complete here.

- [x] **Step 1: Verify**

If GO: rerun all print/cloud tests, `npm test`, `npx tsc -b`, and confirm the fixture table folds
from the JSONL. If NO-GO: confirm tests/typecheck pass on unchanged production search behavior.

- [x] **Step 2: Record evidence**

Append the chosen rule, full fixture table, suite page delta, test/typecheck totals, and caveats.
Check only steps that actually ran.


## Task 4 evidence and handoff

**Decision: NO-GO.** Narrowest-legal width remains production behavior; Task 3 was correctly skipped. The complete Task 1 fold (A4, seven fixtures; columns/pages shown as legal, +1, +2, +3) is:

| fixture | legal | +1 | +2 | +3 |
|---|---:|---:|---:|---:|
| agumon | 3c / 39 | 4c / 36 | 5c / 35 | 6c / 36 |
| dragonite | 4c / 152 | 5c / 145 | 6c / 144 | 7c / 140 |
| grovyle | 3c / 30 | 4c / 32 | 5c / 30 | 6c / 30 |
| latias | 6c / 114 | 7c / 112 | 8c / 120 | 9c / 116 |
| miltank | 5c / 75 | 6c / 72 | 7c / 77 | 8c / 72 |
| primarina | 4c / 68 | 5c / 65 | 6c / 66 | 7c / 69 |
| umbreon | 4c / 24 | 5c / 25 | 6c / 24 | 7c / 28 |
| **suite** | **502** | **487 (−2.99%)** | **496 (−1.20%)** | **491 (−2.19%)** |

Offset +1 regresses grovyle (+2) and umbreon (+1); +2 regresses latias (+6) and miltank (+2); +3 regresses latias (+2), primarina (+1), and umbreon (+4). Thus every offset fails gate (a), and all miss strict gate (b) (15/502 = 2.99% for +1, just below 3%). Per-fixture best totals 478 (−4.78%) but uses different offsets per fixture and is not the gated single-offset rule. Task 1's fold reran successfully from `_scratch/auto-row-results.jsonl`.

NO-GO verification on the unchanged production search behavior: `cd app && npm test` — **86 files, 490 tests passed, exit 0**, 196.28 s; `cd app && npx tsc -b` — **exit 0**. The first foreground invocations exceeded the 30 s tool timeout; detached execution completed normally. No adaptive production search was added. Phase D budget/fast remains intentionally skipped.

> Auto-row plan complete (NO-GO). Next: continue Phase F per `app/docs/sparrow-adoption-plan.md` §5.5–5.6 (archive move to `archive/nesting-2026-11-07/` + `README.md` + `MANIFEST.md`), §5.7 (config unwiring in `App.tsx` / `App.css` / `vite.config.ts` / `.oxlintrc.json` / `package.json` / `tsconfig.app.json`), then the §8 Phase F gate (archive complete, unwired, suite green). Phase D budget/fast remains intentionally skipped.

- [x] **Step 3: Handoff**

The explicit handoff line is recorded in the Task 4 evidence section above.

Do not check Phase F complete in `sparrow-adoption-plan.md` or `sparrow-handoff.md`; this plan only hands off to it.

- [ ] **Step 4: Commit**

```bash
git add app/docs/superpowers/plans/2026-11-13-auto-row-block-width.md app/docs/sparrow-adoption-plan.md
git commit -m "close auto-row plan and hand off to phase F"
```
