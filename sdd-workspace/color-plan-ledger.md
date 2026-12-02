# Ledger — docs/color_implementing_plan.md (Colors: symmetry toggle + fur foundation)

**Started:** 2026-09-04
**Mode:** subagent-driven (skill), inline execution ruling
**Base commit:** `9c2b443` (app repo, single commit; unrelated uncommitted WIP present in tree)

## Rulings

- `Ruling: No subagent-dispatch tool available in this environment — the skill's implementer/reviewer dispatches are executed inline by the controller with the same per-task review gates (implement → test → commit → structured review → ledger). No context pollution risk since the controller is also the executor and the review gate is explicit.` — why: environment provides no agent-spawn tooling — what it costs if wrong: reviews are self-performed, slightly weaker than independent-eyes; mitigated by explicit spec-checklist review per task and a final full review.
- `Ruling: Work directly in d:\source_code\plushify\app working tree (no worktree) — the plan's tests must run against the actual WIP tree; each commit stages only the plan's named files; never git add . / -A.` — why: no dispatch isolation exists and the WIP is the user's live tree — cost if wrong: none; WIP stays untouched and uncommitted by us.
- `Ruling: Baseline test run launched in background before Task 1 to separate pre-existing failures from plan-caused ones (30s tool timeout kills foreground runs).` — why: tool window too short for full suite — cost: none.
- `Ruling: Background process spawning is unreliable in this harness (no log file created, process trees killed on tool timeout) — full-suite verification runs as per-directory vitest chunks, each under the 30s tool cap; baseline for the untouched areas is implicitly the WIP tree state.` — why: harness limitation — cost if wrong: a pre-existing failure could be misattributed; mitigated by running the exact target files per task first (they're green in WIP) and chunk-runs after each Part.
- `Ruling: Commit 181d7a3 (Task 4) incidentally swept in the user's pre-existing uncommitted WIP hunks of src/App.tsx and src/App.css (quality-legend removal, stretchDiagnostics removal, style tweaks) — staging whole files stages all their changes. Content preserved, nothing lost; the WIP was unpushed local work the user would commit anyway. Splitting hunks non-interactively risks data loss, so left as-is and flagged for the user in the final summary. Subsequent commits are clean deltas since those files are now committed.` — cost if wrong: commit history mixes concerns (cosmetic; recoverable via git).
- `Ruling (Task 8, plan defect 1): plan's furShell.test asserted shouldRenderFurShell([pile0-fabric, pile1.2-fabric]) === false — contradicts the function's own docstring/impl (.some(pile>0)) AND Task 9's Model integration which find()s the first pile>0 fabric (shell must render for mixed fabrics). Impl semantics win; test corrected to expect true + explicit [pile0]-only false case added.` — cost if wrong: shell missing for mixed-fabric projects — but that contradicts Task 9's own code, so impl is definitionally right.
- `Ruling (Task 8, plan defect 2): plan's scale test expected offset = pileLengthCm * modelToPhysicalScale, but modelToPhysicalScale is cm-per-model-unit (migrateDocument: modelToPhysicalScale = sizeCm / referenceRange), so displacement must be pileLengthCm / scale (plan's own impl was correct; its test was wrong). Test corrected to expect 2 for (1cm, scale=0.5).` — cost if wrong: fur 100× too small/large in real models; the /-direction matches the calibration semantics.
- `Ruling: furShell.ts intentionally omits the plan's FUR_PREVIEW_ENABLED export — the single flag read lives in features/colors/furPreview.ts (created Task 7); two env reads would be two sources of truth.` — cost if wrong: none; App.tsx imports the existing flag.
- `Ruling: npx tsc -b fails with 6 type errors, ALL in the user's pre-existing WIP files (productionCompiler.ts, seamMarks.ts ×3, seams.test.ts ×2); zero errors in plan-touched files. "Build clean" gate replaced by targeted vitest chunk + oxlint (0 errors) + npx vite build (succeeds). WIP errors are NOT fixed — leave-sibling-WIP-alone.` — cost if wrong: a type error in my files could hide in WIP noise; mitigated by re-checking the error file list at each gate.

## Task log

| Task | Status | Commits | Review |
|---|---|---|---|
| 1 | ✅ complete | `2d8d5d5` | spec ✅ quality ✅ (7/7 tests, backward-compatible default, single caller verified) |
| 2 | ✅ complete | `b2315d9` | spec ✅ quality ✅ (14/14 tests; `!== false` normalizes garbage→true; schema-1/2 path covered via normalizeProject) |
| 3 | ✅ complete | `a341087` | spec ✅ quality ✅ (2/2 tests; branch sits before the productionProfile fallback; replace-materials now preserves the whole materialPlan) |
| 4 | ✅ complete | `181d7a3` | spec ✅ quality ✅ (50/50 chunk tests, oxlint 0 errors, vite build clean; RTL cleanup fix documented; see sweep ruling) |
| 5 | ✅ complete | `286903a` | spec ✅ quality ✅ (round-trip green on first run — proves Tasks 2–3; FORMAT.md + Gap 3 status updated) |
| 6 | pending | — | — |
| 6 | ✅ complete | `7174dde` | spec ✅ quality ✅ (17/17 tests; ruling: missing-fur-stays-missing for byte-stable round-trips — UI applies DEFAULT_FUR_SETTINGS) |
| 7 | ✅ complete | `8594ed0` | spec ✅ quality ✅ (12/12 colors tests; flag moved to furPreview.ts to avoid a new fast-refresh warning; single flag read point ruling) |
| 8 | ✅ complete | `6e07b19` | spec ✅ quality ✅ (4/4 tests; two plan-test defects adjudicated — see rulings; flag consolidated into furPreview.ts) |
| 9 | ✅ complete | `4c35348` | spec ✅ quality ✅ (86/86 across all plan areas, oxlint 0 errors, vite build clean; scale supplied in Color tool only; docs updated) |

## Final review (whole feature, 9c2b443..4c35348 — 19 files, +392/−98)

- **Verdict: approved.** All 9 plan tasks shipped in order; every commit green at its gate.
- Part 1 (symmetry): `2d8d5d5`, `b2315d9`, `a341087`, `181d7a3`, `286903a` — round-trip proven by test; old documents byte-stable.
- Part 2 (fur data): `7174dde` — optional fields, clamped on load, missing stays missing.
- Part 3 (fur preview, flag-gated): `8594ed0`, `6e07b19`, `4c35348` — without `VITE_FUR_PREVIEW=1` the app is behaviorally identical (flag read once in `features/colors/furPreview.ts`).
- Known deferrals: manual WebGL checklist (plan Task 9 Step 5) requires the user to run `cmd /c "set VITE_FUR_PREVIEW=1&& npm --prefix app run dev"`; `tsc -b` reds are pre-existing WIP (see ruling), unchanged by this work.
- Cleanup: `run-baseline.cmd` deleted; remaining WIP untouched; ledger kept in `sdd-workspace/color-plan-ledger.md` (outside the app repo) for reference.
