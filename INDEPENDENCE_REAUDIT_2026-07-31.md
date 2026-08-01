# Software Independence Re-Audit — 2026-07-31

> **Engineering assessment, not a legal opinion.** This technical review does not establish legal non-infringement.

## Scope, method, and limitations

Reviewed all project-authored application source/config/docs, root audit material, and archive public surface. `node_modules` is excluded as vendor content except package metadata. The archive was used strictly as a black-box: `archive/index.html`, asset inventory, supplied OBJ, and documented observable behavior. No archive bundle was copied, translated, de-minified, or used to reconstruct implementation.

- **Git commit hash: Insufficient evidence.** `git rev-parse HEAD` returned `fatal: not a git repository`; no `.git` metadata is supplied.
- Browser-driving and screenshot tools are unavailable. HTTP reachability was verified, but real UI interaction is not independently observed.
- `app/README.md` is mainly Vite template documentation.

## Architecture reviewed

- `types/project.ts`: schema-3 `StudioDocument` subdocuments: `SourceMesh`, `CutGraph`, `PieceSet`, `MaterialPlan`, `DecorationLayer`, `ProductionProfile`.
- `features/preparation/`: persisted import draft lifecycle.
- `features/workbench/`: task-oriented tool registry, layout, inspector/viewport hosts.
- `geometry/`, `workers/`: typed geometry services and module-worker RPC.
- `persistence/`: Dexie, migration/normalization, format dispatch, checksummed Stitchform ZIP.
- `compat/plushify/`: isolated one-way historical importer.

## Build, lint, test, and source checks

| Check | Result | Evidence |
|---|---|---|
| `npm ci --prefix app` | Pass with warnings | 181 packages installed; npm reports 2 high-severity audit vulnerabilities. |
| `npm --prefix app run build` | Pass with warning | 623 modules. Main JS 1,441.54 kB / 415.72 kB gzip; Vite warns it exceeds 500 kB. |
| `npm --prefix app run lint` | Pass | 0 warnings/errors across 82 files. |
| `npm --prefix app test -- --run` | **Blocked/fail** | 31 suites fail, 0 tests register. All report `TypeError: Cannot read properties of undefined (reading 'config')`, e.g. `src/geometry/edgePicking.test.ts:6:1`. This is a blocker. |
| Development launch | Reachable | Vite HTTP 200 on local ports 4173 and 4174. |
| Production `archive/` import | Pass | Detailed scan found none; initial matches were `stitchformArchive` false positives. |
| Archive content in `app/dist` | Pass | 0 matches for archive paths/hashes/fixture/font prefix. |
| Historical fields outside compatibility | Pass | 0 production references to `linkedWith`, `patternCoordinates`, `seamInfo`, `legacyPlush` outside `compat/plushify/`. |
| Compatibility isolation | Pass | `compat/plushify/importPlushify.ts` owns historical DTO conversion; `persistence/projectImport.ts` only dispatches to it. |
| Command boundary | Yellow evidence | `useDocumentSession.ts` owns editor persistence; `App.tsx:457` directly saves imported project. |

The clean install, build, and lint are reproducible without archived implementation. Tests are not passing evidence.

## Behavioral evidence and limitations

Source evidence: import persists `queued` before analysis (`importDraftLifecycle.ts:25-27`); failure/retry persists on the same draft (`:30-38`); preparation active tools are non-linear; optional piece families are applied only at conversion (`:45-52`); conversion opens Cut (`PreparationWorkspace.tsx:66-70`); decoration is composed in 2D SVG (`MarkingsWorkspace.tsx:21-30`) and 3D is derived preview (`App.tsx:667`); physical scale is `modelToPhysicalScale`; production compiler reports missing/invalid contours (`productionCompiler.ts:25-43`).

Manual import, interruption/reload persistence, reversible suggestions, actual production output, terminology checks, and screenshots: **Insufficient evidence** because browser interaction/capture was unavailable.

## Generic-domain exclusions

React/Vite/TypeScript, Three.js, OBJ/UV processing, standard geometry, CRUD, browser persistence, generic pattern/material/measurement/printing concepts, and ordinary import/export are not derivation evidence by themselves.

## Complete 22-group matrix

| # | Component group / evidence | Classification and follow-up |
|---:|---|---|
| 1 | Bootstrap/build: `main.tsx`, Vite/TS configs. Archive compiled Webpack; current typed Vite/module-worker output. | ✅ Green — High. Maintain build scan. |
| 2 | Dashboard: `App.tsx:445-463`, project/draft hooks. Both support local documents; current adds resumable drafts/hooks. | ✅ Green — Medium. Run UI tests after repair. |
| 3 | New project: `features/preparation/*`. Archive baseline staged creation; current saves queued draft, retry/non-linear tools, Cut destination. | ✅ Green — High. Execute lifecycle tests and manual interruption test. |
| 4 | Navigation: `App.tsx:679`, `toolRegistry.ts`. One workspace URL/query task tools; old labels only redirect. | ✅ Green — High. Retire old bookmark mapping eventually. |
| 5 | Editor shell: `App.tsx:465-671`, workbench/session. Extracted layout/hosts/session, but root holds much tool state/nodes. | ⚠️ Yellow — Medium. Move tool adapters/state out of root. |
| 6 | Aggregate: `types/project.ts`, migration/session. Six subdocuments/commands but schema-2 aliases and `PlushProject` compatibility remain. | ⚠️ Yellow — Medium. Remove aliases and broad commit API. |
| 7 | OBJ diagnostics: `geometry/obj.ts`, worker. Typed service/worker differs; parsing/validation is generic. | ✅ Green — Medium. Tests blocked. |
| 8 | Orientation: `geometry/orientation.ts`, preparation. Current semantic frame replaces fixed mandatory stage. | ✅ Green — Medium. Manually verify UI. |
| 9 | Equivalence/mirror: `pieceEquivalence.ts`, `mirror.ts`. Current optional/reversible families and separate services. | ✅ Green — Medium. Tests blocked. |
| 10 | Seams/rebuild: seam feature/geometry/worker. Current path/mirror/history/rebuild; no comparable exposed archive tool evidenced. | ✅ Green — High. Manually exercise. |
| 11 | Pattern/map: `features/pattern/*`, `uvMap.ts`. Reusable SVG workspace; UV map is generic domain. | ✅ Green — Medium. Tests blocked. |
| 12 | Materials: `features/colors/*`. Typed actions/editor; palette assignment generic. | ✅ Green — Medium. Tests blocked. |
| 13 | Decoration: markings feature/2D map. Current 2D composition and derived 3D preview, but UV/schema-2 alias remains. | ⚠️ Yellow — Medium. Finish alias removal and manual validation. |
| 14 | Scale/measurement: size feature, `SourceMesh`. Scale is explicit, but `sizeCm` still projects from Z in `useDocumentSession.ts:27`, `App.tsx:366`. | ⚠️ Yellow — High. Remove Z-derived normal UI/data path. |
| 15 | Production: `print/*`, compiler. Explicit contour/allowance/nesting/tiling IR and invalid contour reporting; robust offset/tests unverified. | ⚠️ Yellow — Medium. Adopt robust strategy and restore test proof. |
| 16 | Preview/rendering: App preview/model frame. Declarative React Three Fiber rather than observed imperative archive renderer. | ✅ Green — High. Split root preview for maintainability. |
| 17 | Worker boundary: `workers/*`. Explicit typed module-worker RPC; no observed archive counterpart. | ✅ Green — High. Tests blocked. |
| 18 | Database/repository: `database.ts`, hooks. Dexie versions/migrations/indexes; persistence itself generic. | ✅ Green — High. Repair tests. |
| 19 | Normalization/migrations: `normalizeProject.ts`. Schema-3-only repair; foreign aliases absent, current schema-2 migration remains. | ✅ Green — High. Retire temporary migration path later. |
| 20 | Historical adapter: `compat/plushify/importPlushify.ts`. One-way conversion owns `nodes`, `patternCoordinates`, `linkedWith`, marking instances. | ✅ Green — High. Keep one-way; run tests after repair. |
| 21 | Stitchform format: `stitchformArchive.ts`, `projectImport.ts`. ZIP v3 split entries/assets/checksums differs from flat historical JSON. | ✅ Green — High. Tests blocked. |
| 22 | Tests/provenance/notices: test files, provenance/notices. Authored material exists, but all tests blocked and README incomplete. | ⚠️ Yellow — High. Repair Vitest and complete docs. |

## Totals, risk, remediation, recommendation

- **Green: 15 / 22**; **Yellow: 7 / 22**; **Red: 0 / 22**.
- **Risk score: 7** (`Yellow = 1`, `Red = 3`), an engineering prioritization metric only.

1. **P0:** repair Vitest configuration/runtime failure; rerun all tests, then use results as evidence.
2. **P1:** move `Editor` feature-specific transient state and node construction into registered tool adapters; keep persistence through document session commands.
3. **P1:** complete schema-3 migration and remove legacy aliases, especially Z-derived `sizeCm` behavior.
4. **P1:** replace/validate allowance offset strategy and run production contour tests.
5. **P2:** complete project architecture, clean-room, contribution, and format documentation.
6. **P2:** rerun behavioral audit with a browser and capture screenshots of required workflows.

**Final engineering recommendation:** do not claim release-readiness or complete independence until the test blocker is repaired and manual behavioral evidence is collected. Subject to those blockers, the prior high-risk creation/navigation structure has materially changed, compatibility is isolated, and the source/build artifact scans support a substantially independent engineering foundation.

---

## Post-review verification addendum — 2026-07-31

The Vitest startup blocker was repaired after this report by pinning Vitest to `3.2.4`, retaining the production Vite 8 / React-plugin 6 stack, and separating their configuration:

- `vite.config.ts` now contains only production Vite configuration.
- `vitest.config.ts` contains the jsdom test environment and test setup.
- Test scripts explicitly use `--config vitest.config.ts`.
- `@testing-library/dom` is explicitly installed so TypeScript resolves Testing Library query exports during the production type-check.

The change avoids the prior Vitest 4 / Vite 8 runtime failure under Node 24.18.0 while avoiding a production-build regression caused by downgrading Vite. The now-running suite exposed stale schema-3 test expectations and schema-2 print-fixture fallback gaps; these were corrected without changing the archive compatibility boundary.

| Check | Outcome |
|---|---|
| `npm --prefix app test -- --run` | **Pass — 31 test files, 94 tests.** |
| `npm --prefix app run build` | **Pass — TypeScript project build and Vite 8 production build completed.** Existing large-chunk warning remains. |
| `npm --prefix app run lint` | **Pass — 0 warnings, 0 errors across 83 files.** |

This resolves the report’s automated-test blocker. It does not itself change the 22-group classifications: the remaining manual behavioral evidence and the yellow-group architecture/documentation remediation still require independent review.

### Schema-3 persistence checkpoint — 2026-07-31

Schema-3 persistence is now stored through the strict `StoredStudioDocument` contract: `SourceMesh`, `CutGraph`, `PieceSet`, `MaterialPlan`, `DecorationLayer`, and `ProductionProfile` are the only project payload fields written to IndexedDB. The schema-2 top-level projections remain an in-memory migration view while features and external compatibility adapters are migrated; they are not emitted by repository writes. Dexie version 9 upgrades existing persisted documents through the same lossless projection-removal path.

This is an implementation checkpoint, not an independent reclassification: feature modules, worker DTOs, and archive serialization still consume the temporary compatibility view and remain in scope for the schema-3 migration finding.

### Schema-3 exchange checkpoint — 2026-07-31

Normal project exchange now writes canonical schema-3 documents:

- Raw `.stitchform` JSON envelopes use format version 2 and contain only the `StoredStudioDocument` subdocuments.
- ZIP archives use format version 4 and store one checksummed `document/schema-3.json`; raster/SVG decoration artwork remains external asset entries, while document decoration assets contain metadata only.
- Schema-1/2 raw documents and archive v2/v3 readers remain import-only compatibility paths.
- Imported archives receive a fresh document identity before entering the repository.

Verification after this change: full Vitest suite passes (**31 files, 94 tests**); production build passes; lint passes with zero warnings/errors. This removes normal persistence and exchange writes of `settings`, `sizeCm`, `model`, `pattern`, `colors`, `markingAssets`, `markings`, and `seamEdges`; these names remain only in the temporary in-memory migration view and legacy readers.