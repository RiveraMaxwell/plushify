# Plushify / Riverify — Open Source Readiness Audit

Scope: full repository scan of `d:\source_code\plushify` (repository root + `/app`).
Nothing was modified, deleted, moved, or renamed as part of this audit. All findings below were verified with direct file reads, `git` commands, and `findstr`/grep-based cross-reference searches across `app/src`. Where a claim could not be fully verified, it is flagged explicitly.

**Context discovered during the scan:** the repository already contains two prior commits (`c8874a6` "chore: independence remediation candidate" and `2881bab` "Remove pre-publication audit docs and reference archive") that removed a large `archive/` reference-site capture and several internal audit documents (`INDEPENDENCE_AUDIT.md`, etc.) in preparation for open-sourcing. There are also **uncommitted working-tree edits** to `README.md`, `CONTRIBUTING.md`, and `ASSET_PROVENANCE.md` that strip remaining references to the now-deleted `archive/` directory and clean-room policy. This audit treats the working tree as it currently stands on disk.

The application's product name in-app is **"Riverify"** (see `index.html` title, `README.md`). "Plushify" appears only as the name of a legacy/historical import format the app supports (`.plush` files, `src/compat/plushify/`) — this is a one-way, import-only compatibility adapter, not the product's identity. This distinction is important context for several findings below.

---

# IMPORTANT

Files essential for the application to build, run, or maintain its core correctness guarantees. Never touch these without a specific, reviewed change.

| Path | Type | Reason | Confidence |
|------|------|--------|-----------|
| `app/src/main.tsx` | File | Application entry point, mounts React root and router | 100% |
| `app/src/App.tsx` | File | Root component: routes, dashboard, 3D preview, editor composition | 100% |
| `app/src/App.css` | File | Primary application stylesheet consumed by `App.tsx` | 95% |
| `app/src/index.css` | File | Global base stylesheet loaded by `main.tsx` | 90% |
| `app/index.html` | File | Vite HTML entry, loads `main.tsx`, defines startup loader | 100% |
| `app/src/types/project.ts` | File | Schema-3 document model — the core data contract for the whole app | 100% |
| `app/src/persistence/database.ts` | File | Dexie/IndexedDB schema, all project/import-draft persistence | 100% |
| `app/src/persistence/migrateDocument.ts` | File | Schema migration logic relied on by database, import, archive | 100% |
| `app/src/persistence/projectImport.ts` | File | Raw project import/parsing entry point | 100% |
| `app/src/persistence/riverifyArchive.ts` | File | ZIP archive export/import (checksummed `.riverify` format) | 100% |
| `app/src/persistence/normalizeProject.ts` | File | Normalizes imported/legacy documents into schema-3 | 100% |
| `app/src/compat/plushify/importPlushify.ts` | File | One-way legacy `.plush` import adapter (explicitly import-only per its own doc comment and `docs/FORMAT.md`) | 100% |
| `app/src/geometry/obj.ts` | File | OBJ mesh parsing/processing — core import pipeline | 100% |
| `app/src/geometry/seams.ts` | File | Seam/cut-graph geometry, used by cut & production features | 100% |
| `app/src/geometry/seamPath.ts` | File | Seam path computation, used by App.tsx surface picking | 100% |
| `app/src/geometry/mirror.ts` | File | Mirror-piece detection used by obj import and seams | 100% |
| `app/src/geometry/pieceEquivalence.ts` | File | Piece equivalence grouping used by obj.ts and seams.ts | 100% |
| `app/src/geometry/edgePicking.ts` | File | 3D surface→edge picking, used directly in App.tsx | 100% |
| `app/src/geometry/uvMap.ts` | File | UV mapping used by markings/pattern workspaces and layout | 100% |
| `app/src/geometry/objExport.ts` | File | Current-state OBJ export, used by `SeamEditor.tsx` | 95% |
| `app/src/workers/geometry.worker.ts` | File | Web Worker RPC boundary for heavy geometry processing | 100% |
| `app/src/workers/processModel.ts` | File | Worker-side model processing, invoked by preparation/cut flows | 100% |
| `app/src/hooks/useDocumentSession.ts` | File | Core editor session/document state management hook | 100% |
| `app/src/hooks/useProjects.ts` | File | Dashboard project list hook (wraps persistence) | 100% |
| `app/src/hooks/useImportDrafts.ts` | File | Dashboard import-draft list hook | 100% |
| `app/src/features/workbench/toolRegistry.ts` | File | Registered-tool routing table (ADR-001 architecture) | 100% |
| `app/src/features/workbench/WorkbenchLayout.tsx` | File | Editor shell composing inspector/viewport hosts | 100% |
| `app/src/features/workbench/ToolHosts.tsx` | File | Inspector/viewport host components used by App.tsx | 100% |
| `app/src/features/workbench/tools/*.tsx`, `*.ts` (all 12 non-test files) | Files | Registered task tools (Document, Cut, Pieces, Materials, Decoration, Calibration, Production) and their controller hooks — directly wired in `App.tsx` | 100% |
| `app/src/features/preparation/PreparationWorkspace.tsx` | File | OBJ import/draft workflow, routed from `/new` and `/prepare/:draftId` | 100% |
| `app/src/features/preparation/PreparationPanel.tsx` | File | Panel UI used by PreparationWorkspace | 100% |
| `app/src/features/preparation/importDraftLifecycle.ts` | File | Draft persistence lifecycle logic | 100% |
| `app/src/features/preview/modelFrame.ts` | File | Camera/bounds framing math used throughout App.tsx and size tools | 100% |
| `app/src/features/print/productionCompiler.ts` | File | Production geometry compiler (contours, allowance, nesting, tiling) | 100% |
| `app/src/features/print/clipperOffset.ts` | File | `clipper-lib` seam-allowance adapter — sole production geometry dependency | 100% |
| `app/src/features/print/printLayout.ts` | File | Page-tiling/print layout, used by App.tsx and PrintStudio | 100% |
| `app/src/features/print/PrintStudio.tsx` | File | Print/production UI screen | 95% |
| `app/src/features/size/sizeMath.ts` | File | Dimension math used across App.tsx, print, materials, calibration | 100% |
| `app/src/features/size/sizeUnits.ts` | File | Unit conversion (cm/inch) used directly in App.tsx | 100% |
| `app/src/features/size/comparisonLayout.ts` | File | Human-scale comparison layout used in App.tsx | 100% |
| `app/src/features/size/HumanReference.tsx` | File | Runtime-generated human reference mesh, imported in App.tsx | 100% |
| `app/vite.config.ts` | File | Build tool configuration required for dev/build | 100% |
| `app/vitest.config.ts` | File | Test runner configuration | 90% |
| `app/tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json` | Files | TypeScript project configuration required for build/lint/typecheck | 100% |
| `app/package.json` | File | Dependency manifest and scripts — required for the app to install/build/run | 100% |
| `app/package-lock.json` | File | Locked dependency versions, required for reproducible installs | 95% |

Note on "critical inside `/app`": the remaining feature files not individually listed above (`colors/`, `markings/`, `pattern/`, `seams/`, `layout/Header.tsx`, `loading/LoadingScreen.tsx`) were all confirmed via import search to be actively wired into `App.tsx` or another IMPORTANT file. They are functionally important but are UI-layer components, so — per the task's own rule that "UI components" are the canonical REPLACEABLE example — they are listed under REPLACEABLE below rather than here, even though removing them would break the app. If your intent is "critical path today" rather than "safe to rewrite," treat those REPLACEABLE UI entries as IMPORTANT too.

---

# REPLACEABLE

Actively used, but stylistically/UI-layer code that could be rewritten or restyled without touching core business logic or data contracts.

| Path | Type | Reason | Confidence |
|------|------|--------|-----------|
| `app/src/features/layout/Header.tsx` | File | Small presentational header, used by App.tsx/PreparationWorkspace | 95% |
| `app/src/features/loading/LoadingScreen.tsx` | File | Presentational loading screen | 95% |
| `app/src/features/colors/ColorsEditor.tsx` | File | UI for fabric/color editing (logic lives in `fabricActions.ts`, which is IMPORTANT-adjacent business logic) | 85% |
| `app/src/features/colors/fabricActions.ts` | File | Small color-assignment logic module; simple enough to be safely rewritten, but is real business logic, not pure UI | 70% |
| `app/src/features/markings/MarkingsEditor.tsx`, `MarkingsWorkspace.tsx` | Files | Decoration/marking authoring UI | 85% |
| `app/src/features/markings/markingActions.ts` | File | Marking state-transition logic; simple, replaceable, but functional | 70% |
| `app/src/features/pattern/MapViewport.tsx`, `PatternWorkspace.tsx` | Files | 2D pattern-map UI | 85% |
| `app/src/features/seams/SeamEditor.tsx` | File | Seam-selection UI panel (uses IMPORTANT geometry underneath) | 85% |
| `app/src/features/size/SizeEditor.tsx`, `SizeWorkspace.tsx` | Files | Size/measurement UI panels | 85% |
| `app/public/editor-icons/*.svg` (6 files) | Assets | Project-authored tool icons; cosmetic, documented in `ASSET_PROVENANCE.md` | 95% |
| `app/public/favicon.svg` | Asset | Project-authored favicon | 95% |
| `app/public/orientation-arrow.svg` | Asset | Project-authored 3D-scene orientation marker | 95% |
| `app/docs/ADR-001..006-*.md` | Docs | Architecture decision records — valuable developer documentation, but not required for the app to run; could be rewritten/expanded | 90% |
| `app/docs/FORMAT.md` | Doc | File-format reference documentation | 90% |
| `app/docs/PRODUCTION_GEOMETRY_POLICY.md` | Doc | Policy documentation for the production geometry pipeline | 90% |
| `app/README.md` | Doc | Primary onboarding doc; content is good but is documentation, not app code | 90% |
| `app/CONTRIBUTING.md` | Doc | Contribution guidelines | 90% |
| `app/ASSET_PROVENANCE.md` | Doc | Asset provenance notice | 85% |
| `app/THIRD_PARTY_NOTICES.md` | Doc | Third-party license notice | 85% |
| `app/.oxlintrc.json` | Config | Linter configuration; replaceable tooling choice | 85% |

---

# OKAY

Files that belong to the project and, based on directly verified evidence of zero references, could safely be removed — but are being reported conservatively rather than deleted.

| Path | Type | Reason | Confidence |
|------|------|--------|-----------|
| `app/src/geometry/orientation.ts` | File | **Verified dead code.** Exports `orientModel` and `OrientationOperation`. Searched every `.ts`/`.tsx` file in `app/src` for `orientModel`, `OrientationOperation`, and `orientation` (as an import path) — the only matches are the file itself and its own test file `orientation.test.ts`. Not imported by `App.tsx`, any feature, or any tool. | 90% |
| `app/src/geometry/orientation.test.ts` | File | Test file for the above orphan module. Keeping it paired with the source; remove together if `orientation.ts` is removed. | 90% |

Everything else initially suspected as a candidate (`pieceEquivalence.ts`, `uvMap.ts`, `migrateDocument.ts`, `objExport.ts`, `workers/processModel.ts`, `workers/geometry.worker.ts`, `hooks/useProjects.ts`, `hooks/useImportDrafts.ts`) was checked and found to have confirmed importers — they are listed under IMPORTANT above, not here. `app/public/models/` and `app/src/assets/` are empty directories with no files in them (verified via directory listing); an empty directory has no content to classify, but is noted in the Dependency Analysis section below.

I did not find any additional "old experiments," duplicate assets, or sample files anywhere in `app/`. The repository is small and appears to have already been cleaned of such material by the prior "independence remediation" commits.

---

# YEETED

Files that are not part of the shipped application and should be removed before publishing, or handled per the recommendation given. Each of these was directly inspected; none are guessed.

| Path | Type | Reason | Confidence |
|------|------|--------|-----------|
| `node_modules/` (repository root, **outside** `app/`) | Directory | A root-level `node_modules` exists alongside `app/node_modules`. The project's only `package.json` is inside `app/`; there is no root-level `package.json`, so this directory should not exist at the repo root at all. Two files inside it are actually **tracked in git**: `node_modules/.package-lock.json` and `node_modules/.vite/vitest/da39a3ee.../results.json` (a stale Vitest results cache). Build artifacts / dependency trees must never be committed. | 98% |
| `.vscode/launch.json` (repository root, tracked in git) | File | Contains `"name": "Launch Plushify Web Clone"`. This is a serious open-source/independence concern: the repo's own prior commits went to great lengths ("independence remediation", "independence audit") to establish this codebase as *not* a clone of the proprietary "Plushify" product, yet a **tracked, committed** VS Code launch config still literally labels the project "Plushify Web Clone." This directly contradicts the independence posture and should not ship. See the Open Source Checklist for the recommendation. | 97% |
| `.vscode/settings.json` (repository root, tracked in git) | File | Contains a `files.readonlyInclude` rule for `**/.c4z/.extsrcs/*.PROTSYM.cbl` / `.PROTSYM.listing` — COBOL mainframe-tooling file patterns (`.c4z` looks like a CA/Broadcom COBOL analysis tool artifact path). This has no relationship to a TypeScript/Vite/React project and appears to be accidentally carried over from an unrelated global or another-project workspace settings file. It reveals nothing sensitive by itself, but it is meaningless/confusing clutter for any future contributor and should not be published as-is. | 90% |

I looked specifically for the classic "YEETED" categories the task calls out — personal notes, local backups, test output, caches, temp files, OS files (`Thumbs.db`, `.DS_Store`), IDE settings beyond the above, old screenshots, log files, secrets, and credential files — and found **none currently present on disk** beyond the three items above. The repository's prior commits already removed `archive/`, `*.log` files, `INDEPENDENCE_*.md`, and other pre-publication artifacts. I did not find any `.env`, `.env.local`, credentials.json, `*.pem`, `*.key`, or similar file anywhere in the repository (root or `app/`).

---

## Dependency analysis

**Orphan files (zero incoming references, confirmed by direct search):**
- `app/src/geometry/orientation.ts` (and its test) — see OKAY section above. This is the only confirmed orphan source file in the entire `app/src` tree. Every other `.ts`/`.tsx` file was traced to at least one importer in `App.tsx`, a feature workspace, `toolRegistry.ts`, or another IMPORTANT module.

**Unused npm packages:**
- `zustand` (in `app/package.json` `dependencies`, version `^5.0.14`) — searched every `.ts`/`.tsx` file under `app/src` for the string `zustand`; the only matches are inside `node_modules` (used internally by transitive dependencies like `tunnel-rat`, a sub-dependency of `@react-three/drei`/fiber tooling), never in first-party source. The app's own state management is done with plain React state/hooks (`useDocumentSession`, `useState`, etc.), not zustand. **Recommendation:** remove `zustand` from `package.json` dependencies, or confirm with the team whether it's intended for near-term use before publishing; unused dependencies increase audit surface and install size for an OSS project.
- All other runtime dependencies (`@react-three/drei`, `@react-three/fiber`, `@types/clipper-lib`, `clipper-lib`, `dexie`, `fflate`, `react`, `react-dom`, `react-router-dom`, `three`) were each confirmed with a direct import in `app/src`.

**Unused/empty directories:**
- `app/public/models/` — empty, no files. No code references a `/models/...` public asset path (confirmed no such reference in `App.tsx` or elsewhere). Likely a placeholder directory from an earlier iteration (`docs`/README mention no model asset directory). Safe to leave (git doesn't track empty directories anyway — this directory only exists on the local filesystem and will not be committed unless it has a placeholder file).
- `app/src/assets/` — empty, no files. Vite scaffolds this by default; unused here since all visual assets live in `app/public/`. Same as above — nothing to remove from git, harmless if left.

**Duplicate files/assets:** none found. Each icon in `public/editor-icons/` is distinct (`colors`, `markings`, `overview`, `pattern`, `print`, `seams`, `size`) and each maps to a distinct workbench tool.

**Dead code beyond the orphan file:** No other dead exports were identified during this pass. A full unused-export analysis (e.g., with `ts-prune` or `knip`) was not run as part of this audit since it would require installing/executing tooling; if you want that level of certainty, I can run such a tool next as a follow-up (would require your approval to install a dev dependency).

**Unused environment variables:** none found. There is no `.env` file anywhere in the repo, and the only `import.meta.env` usage found is the standard Vite `import.meta.env.MODE` check in `app/src/workers/processModel.ts`, which is legitimate framework usage, not a custom/unused variable.

**Unused configuration files:** none found to be unused — `vite.config.ts`, `vitest.config.ts`, `tsconfig*.json`, and `.oxlintrc.json` are all referenced by `package.json` scripts or by each other (`tsconfig.json` references the app/node project configs).

---

# Open Source Checklist

| Finding | Location | Severity | Recommendation |
|---|---|---|---|
| VS Code launch config names the project "Plushify Web Clone" | `.vscode/launch.json` (repo root, **tracked in git**) | High — contradicts the project's own "independence" positioning and could be read as an admission of cloning a proprietary product | Rewrite the `name` field to something like `"Launch Riverify dev server"` (matching the actual product name used everywhere else), or remove the file from git tracking entirely if per-developer launch configs shouldn't be shared. Do this before making the repo public. |
| Root-level `.vscode/settings.json` contains unrelated COBOL-tooling config | `.vscode/settings.json` (repo root, tracked) | Low/Medium — not sensitive, but confusing, unprofessional-looking clutter for an OSS repo, and hints at what other local/global projects exist on the original author's machine | Remove the stray `files.readonlyInclude` COBOL rule, or delete the file if it isn't needed for this project. Reconsider whether `.vscode/` should be tracked at the repo root at all — `app/.gitignore` already ignores `.vscode/*` inside `app/`, but there is no root-level `.gitignore`, so the root `.vscode/` slipped through untracked-ignore rules and got committed. |
| Root-level `node_modules/` partially tracked in git | `node_modules/.package-lock.json`, `node_modules/.vite/vitest/.../results.json` (repo root, tracked) | High — committed build/dependency artifacts bloat the repo and can go stale/misleading; also indicates there's no root `.gitignore` | Delete these two tracked files from git (`git rm --cached`) and add a root-level `.gitignore` (see below) so this can't recur. Confirm whether a root-level `node_modules` should exist at all — the only `package.json` is in `app/`, so a root install seems accidental. |
| No repository-root `.gitignore` | Repository root | Medium | Add a root `.gitignore` covering at minimum `node_modules/`, OS files (`Thumbs.db`, `.DS_Store`), editor directories, and log/temp patterns — mirroring `app/.gitignore` — so nothing under the repo root (outside `app/`) can be accidentally committed again. |
| `app/.gitignore` has no `.env` pattern | `app/.gitignore` | Low (no `.env` file currently exists, verified) | Proactively add `.env`, `.env.*`, and `!.env.example` patterns, plus `*.tsbuildinfo` and `coverage/`, to `app/.gitignore` as preventive hardening for a public repo, even though nothing is at risk today. |
| No `LICENSE` file found | Repository root and `app/` (checked both, none present) | High for open-sourcing | A public repository needs an explicit `LICENSE` file (MIT, Apache-2.0, etc.) at the repository root. Without one, the default is "all rights reserved," which defeats the purpose of open-sourcing and creates ambiguity for the license statements already made in `ASSET_PROVENANCE.md` ("distributed under the same license as the Riverify source code") and `THIRD_PARTY_NOTICES.md`. Add a `LICENSE` file before publishing. |
| Secrets, API keys, tokens, passwords, connection strings | Searched all of `app/src`, `app/docs`, root docs, `package.json`, `package-lock.json`, config files | None found | No action needed. The only "password"/"token" string matches are legitimate application code (`riverifyArchive.ts` uses Web Crypto PBKDF2/AES-GCM for optional archive encryption; this is a feature, not a leaked secret). |
| `.env` files | Entire repository | None found | No action needed today; see the preventive `.gitignore` recommendation above. |
| Personal information / personal email addresses | All docs and source read in full | None found beyond the git author identity | The only personal identifier anywhere is the git commit author `RiveraMaxwell <65370493+RiveraMaxwell@users.noreply.github.com>` — this is a GitHub-provided **noreply** address tied to a username, which is the standard privacy-safe format GitHub issues for exactly this purpose. No action needed unless you want to squash/rewrite history for other reasons (that would be a separate, higher-risk decision). |
| Internal company references / competitor product names | All docs read in full | Handled deliberately in prose (`docs/FORMAT.md`, `README.md` reference "Plushify" only as a supported **legacy import format name**, which is necessary, factual, and already scoped carefully); the one problematic reference is the `.vscode/launch.json` "Web Clone" wording flagged above | No changes needed to the documentation prose — it already threads this carefully. Only the launch.json needs fixing. |
| Local filesystem paths | Searched all source/config/docs | None found | `README.md`'s dev commands use relative `npm --prefix app` invocations, not absolute paths. No developer-machine paths (e.g., `C:\Users\...`, `/Users/...`) appear anywhere in tracked/working-tree content. |
| Developer-only scripts | `package.json` scripts | None found to be a concern | All scripts (`dev`, `build`, `lint`, `test`, `test:watch`, `preview`) are standard, non-sensitive, and appropriate to ship. |
| Proprietary assets | `app/public/*.svg` | None found | `ASSET_PROVENANCE.md` documents all shipped SVGs as project-authored; no fonts are bundled; the human-size reference is procedurally generated, not a binary asset. This file is accurate based on direct inspection. |
| License issues (dependencies) | `app/package.json`, `THIRD_PARTY_NOTICES.md` | None found | `clipper-lib` (BSL-1.0) is the only special-cased runtime dependency and is already documented with license and usage location. All `package-lock.json` `resolved` URLs point to the public `registry.npmjs.org` (verified: zero non-npmjs resolved URLs). |
| Unused dependency (`zustand`) | `app/package.json` | Low/Medium, OSS hygiene | See Dependency Analysis above — remove or justify before publishing. |
| Dead code (`geometry/orientation.ts`) | `app/src/geometry/orientation.ts` | Low, OSS hygiene | See OKAY section — safe to remove once you approve, or keep if it's intended for near-future use (e.g., a planned re-orientation tool feature). |

---

## Summary of recommended next actions (pending your approval — nothing has been changed)

1. Fix or remove `.vscode/launch.json`'s "Plushify Web Clone" naming — highest-priority item given the project's own independence-audit history.
2. Remove the stray COBOL-tooling rule from `.vscode/settings.json`, or drop the file.
3. `git rm --cached` the two tracked files under the root `node_modules/`, and decide whether a root-level `node_modules`/`.vscode` should exist/be tracked at all going forward.
4. Add a root-level `.gitignore`.
5. Add a `LICENSE` file at the repository root.
6. Optionally remove the unused `zustand` dependency and the dead `geometry/orientation.ts` module.
7. Optionally harden `app/.gitignore` with `.env*`, `*.tsbuildinfo`, `coverage/` patterns.

No files were modified, deleted, moved, or renamed while producing this report.
