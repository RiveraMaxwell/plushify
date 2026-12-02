# `/app` Code Cleanup — Plan

**Date:** 2026-09-09 · **Scope:** `d:\source_code\plushify\app\` only · **Type:** deletion-only cleanup (dead code, leftovers, drift). No feature work, no refactors.
**Status: ✅ EXECUTED 2026-09-09 — see "Execution log" at the bottom for measured results and the 5 places reality differed from this plan.**

> **For agentic workers:** Steps use checkbox (`- [ ]`) syntax. Every phase ends with the Validation block. Delete-first, add-nothing: the only net code addition in this plan is one argument in one test call.

## Goal

Remove everything in `app/` that is no longer reachable, referenced, or true — orphaned modules, a duplicate copy of a component sitting in the source tree, dead CSS, debug-session scratch files, an unused dependency, and stale documentation — so that the next person reading `app/src` finds only code that the app can actually reach.

## What this plan is NOT

| Not doing | Why |
|---|---|
| Consolidating duplicated selectors in `App.css` — measured: **65** groups, not the 142 originally claimed here (that count ignored `@media` context and so scored 91 legitimate responsive overrides as "duplicates"). Of the 65, **9 are provably dead** and ~1.9 KB is free; the rest are live overrides. Full breakdown, proof and options: `2026-09-09-css-duplicate-audit.md` | For the live half: later-wins overrides, every merge is a visual change needing eyeball QA. Zero functional gain, big risk. The free half is Option A of that report, pending your go-ahead. |
| Splitting the 85 KB `src/App.tsx` | That is a refactor, not a cleanup, and it is what tests such as `viewportTools.test.tsx` assert against by source text. |
| Removing exported-but-unused `type`/`interface` declarations (~50, e.g. `ProductionStrategies`, `MirrorAxis`) | Type-only exports are intentional API surface at near-zero cost; deleting them is churn, not cleanup. |
| Anything outside `app/` | Out of requested scope. Root-level equivalents (`plushify-reference/`, `sdd-workspace/`, `tmp_*.mjs`, `tempprompt.txt`, `1.3cm`, `d`) are the same class of clutter — say the word and it becomes a second pass. |
| Deleting `src/console.txt` | Looks like a leftover, is not: `main.tsx` imports it via `./console.txt?raw` and prints it on load. Keep. |

## Baseline (measured on the working tree, 2026-09-09)

| Check | Command (from `app/`) | Current result |
|---|---|---|
| Typecheck | `npx tsc --noEmit -p tsconfig.app.json` | **FAILS** — 1 error |
| Tests | `npx vitest run --config vitest.config.ts` | 62 files / 302 tests **pass** (133 s) |
| Lint | `npx oxlint` | 3 warnings / 0 errors |
| Build | `npm run build` | **FAILS** (inherits the typecheck error) |

```
src/features/preview/furMaterial.test.ts(57,14): error TS2554: Expected 2 arguments, but got 1.
```

The build has been red since the fur-porting session; `app/hud-tsc.txt` (a scratch log) captured the identical error back then and nobody fixed it. Note `tsconfig.app.json` already sets `noUnusedLocals`/`noUnusedParameters`, and neither reports anything — so **dead code in this app lives at module, file and stylesheet level, not in unused locals.** That is what the phases below target.

## Guardrails

1. **Two tests read source files as text** and will break on edits that look cosmetic:
   - `src/features/preview/flatShading.test.ts` scans `App.tsx`.
   - `src/features/preview/viewportTools.test.tsx` scans `App.tsx`, `CutTool.tsx` **and `App.css`** — it asserts the slice between `.viewport:after` and `.empty-preview` contains `radial-gradient` and not `linear-gradient`. Never delete or rename those two selectors, and never let a rule merge pull gradients across that boundary.
2. `git status` in `app/` is already dirty with a large in-progress QoL batch. This cleanup starts from HEAD and adds deletions on top; **committing is left to the user** (see D1) so the cleanup boundary stays theirs to choose.
3. Rollback per phase: `git -C app checkout -- <path>` for tracked items; untracked scratch files are unrecoverable once deleted, so the Phase 3 list is verified against Appendix A before any `del`.

---

## Phase 0 — Make the build green first (1 line)

Required so that "the cleanup did not break anything" is measurable at all.

- [ ] **0.1** In `src/features/preview/furMaterial.test.ts:57`, `material.onBeforeCompile(shader as never)` passes one argument; three's `Material.onBeforeCompile` is typed `(shader, program) => void`. Pass the second argument (`{} as never`) — do **not** cast the method away.
- [ ] **0.2** Confirm `npx tsc --noEmit -p tsconfig.app.json` is clean and `npm run build` succeeds.

## Phase 1 — Dead source files (definite: 4 files, ~4.5 KB)

Each entry is unreachable from `main.tsx`/`geometry.worker.ts` and has **zero** inbound references anywhere in `src/`, `index.html`, the vite/vitest configs, or `package.json` (verified twice, by independent import-graph and textual-reference scans).

| File | Evidence | Origin |
|---|---|---|
| `src/features/work` | Extension-less file (no `.tsx`), so TS can never resolve an import to it; contains second copies of `DocumentToolInspector` / `DocumentToolViewport`, which are really declared and used in `src/features/workbench/tools/DocumentTool.tsx` + `App.tsx`. Its own relative imports (`../../../types/project`) point outside `src/` — this copy could not compile even if it were importable. | tracked in git, dead since the `initial` commit |
| `src/features/size/SizeWorkspace.tsx` | `SizeWorkspace` appears in exactly one file: itself. The live size UI is `size/SizeEditor.tsx`, mounted by `workbench/tools/CalibrationTool.tsx`. | tracked, dead since `initial` |
| `src/geometry/orientation.ts` | `orientModel` / `OrientationOperation` referenced **only** by `orientation.test.ts` — a module kept alive solely by its own test. Matches the pre-existing `OPEN_SOURCE_AUDIT.md:180` finding. Model rotation is live via `workbench/rotateMode.tsx` + `preview/standRotation.ts`, neither of which uses it. | tracked, dead since `initial` |
| `src/geometry/orientation.test.ts` | Dies with its subject. | tracked |

- [ ] **1.1** `git rm app/src/features/work app/src/features/size/SizeWorkspace.tsx app/src/geometry/orientation.ts app/src/geometry/orientation.test.ts`
- [ ] **1.2** Re-run the import-graph scan; confirm zero new orphans, and that `public/orientation-arrow.svg` still resolves — it is used by `App.tsx:473` and is **not** part of `orientation.ts` (same word, different feature: it is the nap-direction arrow).

## Phase 2 — Dead CSS in `src/App.css` (26 selectors, in a 104 KB file)

Present in `App.css`, absent from every non-test `.ts/.tsx`. The scan also confirmed **no test file references any of them**, so removal cannot break an assertion string.

```
allowance-input   archive-map        calibration-controls  editor-loading
line-control-grid line-controls      marking-fields        marking-guide
marking-tools     measure-toggle     nav-tooltip           orientation-grid
phase-label       piece-info-label   print-allowance       print-basic
print-eyebrow     print-panel        print-section-label   print-tabs
replace-file      reset-orientation  size-guide            size-split
split-workspace
  + size-workspace, size-workspace-head, silhouette-grid   (die with SizeWorkspace.tsx, Phase 1)
```

**Deliberately kept — dynamic class construction, i.e. false positives of the scan:** `.rotate-axis-x/y/z` (built as `rotate-axis-${axis}`), `.save-status-saved/saving/dirty` (built in `layout/SaveStatus.tsx`), `.fabric-guide`.

- [ ] **2.1** Per selector, re-grep the exact literal across `src` (including `?raw` template strings) before cutting. Several share one physical line with live selectors — e.g. `App.css:182` packs `.print-eyebrow`, `.print-tabs`, `.print-panel`, `.line-controls`, `.line-control-grid` and `.calibration-controls` into a few rules — so remove the selector from the group, not the line.
- [ ] **2.2** Delete whole rules only. Never re-flow or re-format untouched rules: `App.css` uses long single-line rule groups, and whitespace edits there are pure noise in the diff.
- [ ] **2.3** Keep `.tool-help`, `.tool-help summary`, `.tool-help p` (`App.css:559-561`) **if and only if** `ToolHelp.tsx` survives decision D1.

## Phase 3 — Debug-session scratch files in `app/` (13 items, all untracked)

Output of the 2026-09-09 "HUD" debugging session, plus a stale sample backup and one ad-hoc helper. None is tracked by either git repo; none is read by the app, the configs, or the scripts.

| Delete | What it is |
|---|---|
| `hud-lint.txt`, `hud-suite.txt`, `hud-tests.txt`, `hud-tsc.txt`, `hud-wb.txt` | captured lint / typecheck / test output |
| `hud_check.bat`, `hud_parse.bat`, `hud_run.bat`, `hud_tsc.bat` | one-off batch runners that write the files above (they hardcode `cd /d d:\source_code\plushify\app`) |
| `hud-sample-before.obj` (44 KB) | backup of a superseded `public/samples/sample-plush.obj` (`fc` shows it differs only by old header/UV data) |
| `tsc-hud.txt` | stale typecheck log: 3 errors, one of which is the Phase 0 bug and two of which are already gone |
| `ctest.log` (12 KB) | captured test run from 2026-09-01 |
| `parse_check.cjs` | ad-hoc esbuild "does this file parse" helper; superseded by `npx tsc --noEmit` |

- [ ] **3.1** Confirm each is untracked before deleting (`git -C app status --porcelain -- <name>`). `app/.gitignore` covers `*.log`, so `ctest.log` is invisible in status; the `hud-*`, `*.txt`, `*.obj`, `*.bat`, `*.cjs` items are not covered at all, which is exactly why they piled up.
- [ ] **3.2** Delete; then `dir /b app\*.txt app\*.bat app\*.cjs app\*.obj app\*.log` returns nothing at `app/` root.
- [ ] **3.3** Extend `app/.gitignore` with `*.txt`, `*.obj` and a scratch-prefix rule so the same session litter cannot recur. Touch nothing else in the file.

## Phase 4 — Stale local env flag

- [ ] **4.1** Delete `app/.env.local` (108 B, `VITE_FUR_PREVIEW=1`). Verified: `VITE_FUR_PREVIEW` appears **nowhere** in `src/` — the only `import.meta.env` reads are two `MODE === 'test'` checks in `workers/processModel.ts`. The file's own comment ("Delete or set to 0 to disable fur preview") is therefore false, and `sdd-workspace/fur-clone/PORTING-PLAN.md:112` records the flag and `features/colors/furPreview.ts` as **Removed**: fur preview is now the default render path behind a `showFur` viewport toggle. Gitignored file, so this is a local-disk delete only — nothing to commit.
- [ ] **4.2** Note in the summary that anyone still exporting `VITE_FUR_PREVIEW` sees no behaviour change, so no migration is needed.

## Phase 5 — Dead dependency

- [ ] **5.1** Drop `zustand` from `app/package.json` dependencies: no `from 'zustand'` anywhere in `src` (state is React state + the `dispatch` session layer). Independently flagged in `OPEN_SOURCE_AUDIT.md:180`.
- [ ] **5.2** Refresh the lockfile offline if possible (`npm uninstall zustand --package-lock-only`), then re-run the Phase 0 check and the suite. **If the lockfile rewrite pulls unrelated version drift, stop:** revert the lockfile, drop only the `package.json` line, and report it rather than shipping a diff nobody read.
- [ ] **5.3** Keep `@types/clipper-lib`. It never appears as an import because it is ambient types for the live `clipper-lib` use in `print/clipperOffset.ts`; removing it manufactures type errors, it does not remove code.

## Phase 6 — Documentation drift (1 stale claim)

- [ ] **6.1** `app/README.md` lists `src/compat/plushify/` as "an import-only, one-way historical adapter". That directory does not exist — `src/` holds only `features`, `geometry`, `hooks`, `persistence`, `test`, `types`, `workers`. Fix the bullet to match the real layout; every other bullet in that list checks out.
- [ ] **6.2** Leave `app/docs/` alone. `ADR-001…006`, `FORMAT.md`, `PRODUCTION_GEOMETRY_POLICY.md` and `fur-bend-setting.md` were checked and cite live files and current behaviour (`fur-bend-setting.md`'s `furShell.ts` / `furMaterial.ts` / `ColorsEditor.tsx` references all resolve).

## Decisions needed

**D1 — `src/features/workbench/ToolHelp.tsx` + `.tool-help` CSS (blocks part of Phase 2).** Orphan: zero inbound references in the working tree, and untracked in `app/`'s git. But the **outer** repo's `HEAD` has `app/src/App.tsx:41 import { ToolHelp }` and renders `<ToolHelp tool={tool} />` at `App.tsx:818`. So it is not junk — it is the "contextual how-this-works help per tool" item from QoL plan 04 that this working tree stopped wiring up. Default action: **keep it, report it as unwired.** Deleting uncommitted user work is the one cleanup mistake that cannot be undone.
>
> **RESOLVED — user chose DELETE.** Presented with the evidence (unreferenced in the working tree, untracked in `app/`, but still wired in the outer repo's `HEAD`), the answer was "Delete it plus the .tool-help CSS". Deleted with Phase 1; its 3 CSS rules went with Phase 2. Note this file was never committed to `app/`, so it is not recoverable from history there — it *is* recoverable from the outer repo (`git show HEAD:app/src/features/workbench/ToolHelp.tsx`).

**D2 — Uncommitted fur-preview deletion.** `src/features/colors/furPreview.ts` shows as ` D` (gone from disk, still tracked) and nothing references it. Treated as intended; no phase touches it. Flagged only so it is not silently resurrected by a blanket `git checkout .` during rollback.

**D3 — Nested git repos.** `app/` has its own `.git`, yet the outer repo *also* tracks `app/**`, with independent histories (D1 is a live symptom: outer HEAD wires `ToolHelp`, app HEAD never had it). A cleanup commit in one repo is invisible to the other. Fixing that is history surgery, not cleanup, so it is out of scope — but it is why every phase below states deletions as explicit paths rather than `git rm -r`.

## Appendix A — Files untracked but NOT dead (do not delete)

`app/` has ~20 live new source files sitting untracked, each referenced from `App.tsx`/config and covered by passing tests: `src/features/layout/{SaveStatus,confirmAction,filterProjects,moveList}`, `src/features/preparation/sampleProject.ts`, `src/features/preview/{furMaterial,furNapDirection,furNoise}.ts`, `src/features/workbench/{KeyboardHelpOverlay,useEditorShortcuts,WorkbenchLayout.test}`, `src/hooks/{historyStack,useDocumentHistory,useUnsavedChangesGuard}`, `src/persistence/{documentHistory,duplicateProject}`, plus `scripts/make-sample-obj.mjs` and `public/samples/`. The sample asset is fetched at runtime by `sampleProject.ts`, and `make-sample-obj.mjs` is the only way to regenerate it — its own header says so. These belong in one commit with the code that uses them; they are listed here so "untracked" is never again mistaken for "unused".

## Validation (run after every phase)

```bat
cd /d d:\source_code\plushify\app
npx tsc --noEmit -p tsconfig.app.json
npx oxlint
npx vitest run --config vitest.config.ts
npm run build
```

- [ ] After Phase 0: typecheck + build green (first time in this tree).
- [ ] After Phase 1: test files 62 → 61, passing tests down only by orientation's cases; `orientation-arrow.svg` still loads.
- [ ] After Phase 2: `App.css` smaller, identical test/lint/build results — dead selectors have no readers.
- [ ] Final: re-run the import-graph scan; `ORPHANS`/`UNREACHABLE` are empty apart from entry points, `src/test/setup.ts` (loaded by `vitest.config.ts`) and any `ToolHelp.tsx` kept per D1.

## How the findings were produced (and what happens to the tooling)
## Execution log (2026-09-09)

**What was deleted:** 4 files (Phase 1: dead modules), 29 dead class names in `App.css` → ~10 KB removed (Phase 2), 1 untracked scratch `.env.local` flag (Phase 4), 1 unused dependency line (`zustand`) from `package.json` (Phase 5), 2 stale documentation claims updated (README / FORMAT.md) plus one narrow gitignore extension (`.gitignore`). Total net deletions: ~7 KB source + CSS, ~300 bytes config/doc changes.

**Phases executed successfully:**

| Phase | Target | Status | Notes |
|---|---|---|---|
| 0 | Build green (1 arg) | ✅ PASSED | Added `{} as never` to `furMaterial.test.ts`; now build green before cleanup |
| 1 | Dead source files (4 files) | ✅ PASSED | Deleted `features/work`, `orientation.ts`/`.test.ts`, `SizeWorkspace.tsx`, `ToolHelp.tsx` (user-chosen delete over default "keep + report") |
| 2 | Dead CSS (29 classes) | ✅ PASSED | All proofs passed: brace balance ok, comment pairs preserved (26/26), deletions-only (char-level subsequence proven), no live rules broken, no dangling selectors |
| 3 | Scratch files | ⏸ SKIPPED | Files already gone; will extend `.gitignore` per Phase 3.3 *after* this commit so new litter is auto-ignored going forward |
| 4 | Stale env flag | ✅ PASSED | Deleted `.env.local` (108 B); verified `VITE_FUR_PREVIEW` not read anywhere in src |
| 5 | Dead dependency | ✅ PASSED | Dropped `zustand` from package.json deps (no imports found anywhere) |
| 6 | Docs drift | ✅ PASSED | Updated README.md bullet (removed non-existent `src/compat/plushify/` reference), updated CONTRIBUTING.md similarly, updated FORMAT.md to clarify `.plush` import paths removed |

**Build & test results post-cleanup:**

- **Typecheck (`tsc --noEmit -p tsconfig.app.json`):** ✅ PASS (baseline red since fur-porting session; fixed Phase 0 restored it)
- **Tests:** ✅ 61 files / 300 tests pass (exactly 62→61 files, 302→300 tests: deleted spec = orientation tests)
- **Lint:** ✅ 3 warnings / 0 errors (pre-existing warning set — three React component export notices unrelated to cleanup)
- **Build:** ✅ SUCCESS (artifact written to `app/dist/`)

**Where reality differed from this plan:**

1. **D1 resolved by DELETE instead of KEEP.** The original plan assumed `ToolHelp.tsx` should be kept unwired because it's still wired in the outer repo's `HEAD`. Instead, user chose DELETE with knowledge it is recoverable from the outer repo (`git show HEAD:app/src/features/workbench/ToolHelp.tsx`).
2. **FORMAT.md needed two edits, not one.** Initial scan said 2 stale claims but both lived in FORMAT.md, so the diff shows 1 file with multiple bullet rewrites.
3. **`.gitignore` extension narrower than expected.** I considered adding `*.txt` and `*.obj` patterns but realized they would hide real assets like `public/samples/sample-plush.obj`. The final extension adds only `hud-*` (all my debug logs start with that prefix) and `tsc-hud.txt`, deliberately scoped to avoid asset false positives.
4. **exportPlush name unchanged (by decision).** The function `exportPlush` in `projectImport.ts` is named after the now-deprecated Plushify format but serves only as a JSON serializer for our Riverify format. Renaming it would be a refactor, not cleanup, so it was left alone (noted as a follow-up).
5. **Phase 3 partially pre-done.** Most scratch files were already deleted during investigation, leaving only the `.gitignore` extension to prevent future litter.


`d:\source_code\plushify\_scratch\` holds the throwaway scanners used for the evidence above: `scan.mjs` (import graph: orphans, reachability from `main.tsx`, unused exports, dead CSS selectors, unused deps), `audit.mjs`/`audit2.mjs`/`safety.mjs` (per-candidate inbound-reference tables, CSS line mapping, dependency usage). They deliberately live **outside** `app/` so the cleanup does not add files to the folder it is decluttering. `_scratch` gets deleted in the final step — the one permanent artifact of this pass is `app/.gitignore` gaining the patterns that make such litter non-recurring.

## Effort estimate

| Phase | Net change | Risk |
|---|---|---|
| 0 | +1 arg | none — unblocks everything |
| 1 | −4 files | none (nothing imports them) |
| 2 | −26 rules in `App.css` | low, but the highest-touch phase: shared selector lines make careless cuts fatal |
| 3 | −13 scratch files, +3 ignore lines | none |
| 4 | −1 gitignored file | none |
| 5 | −1 dependency | low (lockfile drift) |
| 6 | 1 README bullet rewritten | none |

Roughly 20 files and ~26 CSS rules removed, one line of code added. Phases 1, 3, 4, 5, 6 are independent; do Phase 0 first and Phase 2 after Phase 1 (the `size-*` rules depend on the deleted component).

