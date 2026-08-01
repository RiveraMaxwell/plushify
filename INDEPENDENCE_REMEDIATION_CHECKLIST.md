# Independence Remediation Checklist

**Source:** `INDEPENDENCE_REAUDIT_2026-07-31.md`  
**Purpose:** Track the work required before requesting an independent follow-up audit.  
**Scope:** Engineering architecture independence—not legal clearance.

## Current position

- Independent re-audit baseline: **15 / 22 green**, **7 / 22 yellow**, **0 red**, risk score **7**.
- Automated test blocker: **resolved** — `36` test files / `111` tests pass.
- Build and lint: **pass**.
- Schema-3 persistence and normal project exchange output: **canonicalized**.
- The items below remain open until an **independent reviewer** confirms their final classification.

---

## Required remediation work

### 1. Extract remaining Editor tool state and tool nodes

- [ ] **Finding:** R-03 / group 5 — editor shell remains yellow.
- [x] Move Cut/Pieces feature-specific transient state out of `app/src/App.tsx:Editor` into dedicated controllers.
- [x] Create dedicated Cut, Pieces, Decoration, and Calibration controllers/adapters; the existing Materials, Document, and Production adapters remain in place.
- [x] Replace the root inspector’s long conditional tree with `InspectorHost` tool-keyed nodes, and move Cut/Pieces viewport composition into tool adapters.
- [x] Extract the Document inspector and viewport renderer into `features/workbench/tools/DocumentTool.tsx`, with focused interaction coverage. *(Other tool controllers remain.)*
- [x] Extract tool-specific inspector renderers for Cut, Pieces, Materials, Decoration, Calibration, and Production into `features/workbench/tools/`. *(Decoration selection/document commands live in `useDecorationToolController`; Calibration, Cut, and Pieces transient state/feature viewport composition live in their dedicated controllers/adapters.)*
- [ ] Keep `App.tsx` limited to route loading, session hookup, and workbench composition. *(The Editor is now substantially thinner, but still assembles tool-node props and owns generic document rename/export UI state.)*
- [x] Add registry tests proving an independently supplied tool can be registered and duplicate identities are rejected. *(Root-shell adapter extraction remains.)*

**Done when:** `Editor` no longer contains most tool-specific state, commands, and conditional node construction; `ToolRegistry`/adapters own those concerns.

#### Group-5 extraction checkpoint — 2026-08-01

- [x] Move calibration tool transient state, measurement behavior, and scale command dispatch
  from `App.tsx:Editor` to `features/workbench/tools/useCalibrationToolController.ts`.
- [x] Move calibration 3D preview-node composition to
  `features/workbench/tools/CalibrationTool.tsx:CalibrationToolViewport`.
- [x] Add focused adapter coverage for canonical calibration preview composition.
- [x] Focused calibration tests pass: **1 file / 3 tests**; full suite passes:
  **34 files / 108 tests**; lint is **0 warnings / 0 errors**; build passes.

#### Group-5 continuation checkpoint — 2026-08-01

- [x] Move Pieces selection, focus/expansion behavior, and named `update-piece` commands
  to `features/workbench/tools/usePiecesToolController.ts`.
- [x] Move Cut seam-history, mirror/path interaction, Escape handling, diagnostics, and
  named `replace-cut-result` dispatch to `features/workbench/tools/useCutToolController.ts`.
- [x] Move Cut/Pieces viewport prop composition to `CutToolViewport` and
  `PiecesToolViewport`; isolate UV preview construction in `piecesPatternLayout.ts`.
- [x] Replace `Editor`’s long inspector conditional chain with tool-keyed `InspectorHost`
  nodes, preserving compatibility empty states.
- [x] Add focused Cut/Pieces adapter tests: **2 files / 3 tests**.
- [x] Verification: **36 files / 111 tests**, lint **0 warnings / 0 errors** across
  **101 files**, production build passes (existing large-chunk advisory remains), and scans
  report archive exclusion **0**, historical-identifier quarantine **0**, canonical schema
  markers **13**.

This is strong internal remediation evidence, not an independent classification. Group 5
remains open until an independent reviewer verifies that the remaining generic document
rename/export state and direct tool-node assembly in `Editor` meet the shell-only criterion.

### 2. Complete schema-3 feature and worker migration

- [ ] **Finding:** R-04 / group 6 — document aggregate remains yellow.
- [x] Persist only strict `StoredStudioDocument` schema-3 fields in IndexedDB.
- [x] Export raw project format v2 and archive v4 using canonical schema-3 output.
- [x] Replace feature-facing `PlushProject` / top-level alias usage with narrow subdocument inputs or explicit ports. *(The alias is removed; session commands use narrow canonical payload types and seam rebuilding uses an explicit geometry/piece/decoration input port.)*
- [x] Migrate the calibration sizing editor to explicit source-mesh, piece-set, material-plan, and production-profile inputs; guard incomplete compatibility documents and cover both paths with focused tests. *(Other feature migrations remain.)*
- [x] Migrate decoration workspace/controller and material-plan composition to explicit schema-3 source mesh, piece-set, material-plan, and decoration-layer inputs; retain guarded compatibility states and focused workspace coverage. *(Cut, pieces, production, and root preview composition remain.)*
- [x] Migrate Cut/Pieces workspace, seam inspector, and root previews to explicit source-mesh, piece-set, material-plan, and cut-graph inputs; seam history now reads canonical cut-graph edges and focused workspace/editor tests use schema-3 fixtures. *(Production, document overview, and compatibility-only pathways remain.)*
- [x] Migrate production layout, compiler strategies, print studio, and workbench adapter to a required schema-3 `ProductionDocument` port; update deterministic production/layout fixtures to the same port. *(Document overview and compatibility-only pathways remain.)*
- [x] Update seam-worker messages to accept explicit source mesh, cut graph, pieces, materials, and decoration inputs rather than a broad document. *(Feature/service migration remains.)*
- [x] Remove broad `DocumentUpdate` / `commit` compatibility APIs after all callers use named commands.
- [x] Confine schema-1/2 compatibility DTOs and projection code to `persistence/` migration/import code. *(The remaining schema-2 DTO is `persistence/migrateDocument.ts:Schema2Document`; Plushify conversion remains a one-way compatibility adapter.)*
- [x] Retire the in-memory schema-2 compatibility projection once no production feature consumes it. *(`StudioDocument` is now the strict schema-3 stored shape and no longer carries top-level aliases.)*

**Done when:** normal application code does not read/write top-level `model`, `pattern`, `colors`, `markingAssets`, `markings`, `settings`, or `seamEdges` as document state.

### 3. Finish sizing semantics migration

- [ ] **Finding:** R-06 / group 14 — sizing remains yellow, high confidence.
- [x] Make `SourceMesh.modelToPhysicalScale` the sole normal physical-scale source. *(Calibration, size workspace, fabric estimates, and production layout now consume the explicit scale; migration/projection compatibility remains.)*
- [x] Remove normal UI and feature reads/writes of `settings.sizeCm`. *(The remaining reference is the persistence compatibility projection for migration.)*
- [x] Move the calibration viewport’s comparison and dimension overlays to `SourceMesh.modelToPhysicalScale`; the human comparison now derives directly from that scale rather than the model Z range, and `settings.sizeCm` is no longer read by `App.tsx` normal UI.
- [x] Remove every Z-derived scale/length fallback from normal code paths. *(Scale-only sizing APIs replaced the prior Z-derived helpers; migration/import compatibility is retained.)*
- [x] Pass coordinate-frame-aware scale/dimensions into preview, measurement, estimates, and production output. *(Calibration editor/3D overlay, document overview, scale workspace, imported frame conversion, fabric estimates, and production cover/layout consume the explicit semantic frame and scale.)*
- [x] Keep any `sizeCm` conversion only inside schema-1/2 import migration code. *(Re-verified 2026-08-01: `sizeCm` occurs only in `persistence/migrateDocument.ts`'s `Schema2Document` type and its single consuming line, `compat/plushify/importPlushify.ts`'s distinct legacy `value.size` field, and test fixtures feeding those two functions. `toStoredDocument()` is a literal no-op passthrough — there is no runtime helper that projects `sizeCm` back onto a document/state object; the "temporary persistence compatibility projection" language describes the `Schema2Document` DTO/type-narrowing itself, which is the expected, permanent shape of the one-way migration boundary.)*
- [x] Add scale/frame invariance tests that do not assert any canonical axis. *(Semantic right/up/front extent coverage added alongside axis-permutation coverage.)*
- [x] Add axis-permutation invariance coverage for physical dimensions and scaled 3D distance.

**Done when:** changing the document coordinate frame cannot change the meaning of physical scale, and `sizeCm` does not occur outside legacy migration fixtures/adapters.

#### Group-14 sizing re-verification — 2026-08-01

This entry is an independent internal re-audit of the sizing sub-bullets against current
source, not a restatement of the checklist text.

- [x] Full case-sensitive scan of `app/src` for `sizeCm` found exactly three categories of
  occurrence: (1) `persistence/migrateDocument.ts` line 4 — the `Schema2Document.settings`
  DTO field definition; (2) `persistence/migrateDocument.ts` line 10 — the single consuming
  read (`positive(value.settings?.sizeCm) ?? 50`), used once to divide into
  `modelToPhysicalScale` at line 12 and then discarded; (3) three test fixture files
  (`stitchformArchive.test.ts`, `projectImport.test.ts`, `printLayout.test.ts`) constructing
  legacy `Schema2Document`/local fixtures. No occurrence exists in any normal feature, UI,
  or persistence code outside `migrateDocument.ts`.
- [x] `toStoredDocument()` (`persistence/migrateDocument.ts` line 18) is confirmed to be a
  literal no-op passthrough (`return value`). Its docstring ("Removes schema-2 projections
  before a schema-3 document is persisted") describes the function's type signature
  (accepting the strict `CurrentStudioDocument`, which structurally excludes schema-2
  fields), not a runtime write-back step. No function anywhere writes `sizeCm` onto a
  document or session state object — there is no removable "projection" beyond the
  `Schema2Document` type itself.
- [x] `compat/plushify/importPlushify.ts` (the separate legacy `.plush` one-way adapter) uses
  its own distinct field, `value.size` (not `sizeCm`), read once at line 32 and consumed only
  to compute `project.sourceMesh.modelToPhysicalScale` at line 33 — matching the same
  read-once-and-discard pattern, confirmed to be a legitimate one-way adapter consistent with
  Group 6's prior findings.
- [x] `seamAllowanceMm` (the sibling legacy settings field) follows an identical pattern:
  defined only in `Schema2Document.settings`, consumed once in `migrateDocument.ts` into
  `productionProfile.allowanceMm`, and otherwise confined to the same three test fixtures.
- [x] `features/size/sizeMath.ts` re-read in full: every scale-producing function
  (`dimensionsFromFrameScale`, `scaleForDimension`, `calibrateScale`,
  `patternScaleFromCalibration`, `scaledModelDistance`, `fabricEstimatesFromScale`) takes an
  explicit `ScaleCalibration { modelToPhysicalScale }` and, where relevant, a `CoordinateFrame`
  — no `sizeCm` reference and no Z-axis-specific fallback. The one legacy-order helper,
  `dimensionsFromScale` (storage-axis `[width, height, depth]` order, no frame parameter), is
  called only from `sizeMath.test.ts` (axis-order-equivalence coverage) — it is dead in
  production code paths, not a normal-code fallback.
- [x] `features/workbench/tools/CalibrationTool.tsx` re-read in full: both exported components
  read only `project.sourceMesh.modelToPhysicalScale` / `project.sourceMesh.coordinateFrame` /
  `project.productionProfile.allowanceMm` — zero `sizeCm` references.
- [x] `App.tsx` re-scanned for `sizeCm` and `modelToPhysicalScale`: zero `sizeCm` matches;
  every dimension/comparison overlay (`ModelBounds`, the document-overview
  `overviewDimensions`) is computed via `dimensionsFromFrameScale` fed by
  `sourceMesh.modelToPhysicalScale` and `sourceMesh.coordinateFrame`, confirming the existing
  checklist claim under fresh inspection rather than by trusting the prior text.
- [x] `features/size/sizeUnits.ts` (cm/inch display conversion) and
  `features/size/comparisonLayout.ts` (human-comparison layout) re-read: neither reads
  `sizeCm`; `comparisonLayout.ts` takes an already-computed `modelSize: Vec3` parameter from
  its caller, not a raw settings field.
- [x] `persistence/database.ts` re-read: contains no sizing logic; its only `size` match is
  an unrelated `Set.size` property check during IndexedDB key iteration.
- [x] Verification: full suite **36 files / 111 tests** pass (no code changed, so no new
  tests were required for this investigation-only group); lint **0 warnings / 0 errors**
  across 101 files; production build passes with the existing large-chunk advisory only.

This is internal implementation re-verification evidence only. It does **not** independently
classify Group 14 or close the separate reviewer, browser-evidence, or fixed-revision
requirements — the top-level **Finding** line above remains unchecked pending an independent
reviewer's confirmation.


### 4. Finish decoration schema and interaction migration

- [ ] **Finding:** R-05 / group 13 — decoration remains yellow.
- [x] Make 2D piece composition the primary interaction and 3D a derived preview.
- [x] Make `DecorationElement.position` required and authoritative.
- [x] Remove `DecorationElement.uv` from normal schema-3 types, UI, and rendering paths.
- [x] Update seam migration/reprojection to operate on explicit piece-local decoration coordinates or a dedicated projection adapter.
- [x] Keep UV conversion only at legacy import/migration boundaries.
- [x] Add tests proving schema-3 exports do not contain the `uv` decoration alias.

**Done when:** piece-local decoration coordinates are the only normal persisted/editor representation.

#### Group-13 decoration re-verification — 2026-08-01

The sub-bullets above were already checked in a prior pass. This entry is an independent
internal re-audit of those specific claims against the current source, not a restatement of
the checklist text.

- [x] `DecorationElement.position: Vec2` is required and non-optional in
  `app/src/types/project.ts`; `uv?: Vec2` is present only as an explicitly
  `@deprecated` optional field annotated "Schema-1/2 import alias. Never emitted by
  schema-3 writers."
- [x] A repository-wide scan for `.uv` in `app/src` found exactly three occurrences, none of
  which read/write the `DecorationElement.uv` field: (1) `App.tsx` reads `event.uv` from
  React-Three-Fiber pointer-intersection events (mesh picking, unrelated type), (2)
  `geometry/obj.ts` reads `corner.uv` while parsing OBJ mesh texture coordinates (unrelated
  type), (3) `persistence/normalizeProject.ts` reads `item.uv` as a fallback only when
  normalizing untyped/legacy import data into `position` — the sole legitimate legacy
  boundary read.
- [x] `geometry/seams.ts` (`markingAnchor`, `migrateMarking`) confirmed to read and write only
  `marking.position`; the function's internal `face.uvs`/`model.uvs` values are the mesh's
  own UV-space unwrap coordinates used for barycentric anchoring, not the deprecated
  `DecorationElement.uv` field. No leakage into the seam-rebuild command flow.
  `SeamRebuildInput` already takes explicit `{ model, pattern, markings }`.
  `features/workbench/tools/useDecorationToolController.ts` and
  `features/markings/markingActions.ts` construct/update elements using only `position`.
- [x] `compat/plushify/importPlushify.ts` (legacy one-way adapter) confirmed to produce
  `DecorationElement.position` only; it never emits a `uv` field.
- [x] `features/markings/MarkingsWorkspace.tsx` confirmed as the primary 2D interaction
  surface (UV-map SVG piece composition with drag/transform pointer handling), writing only
  `position` changes. `App.tsx:useMarkingTexture` (the 3D preview) confirmed to read only
  `marking.position` when compositing the derived canvas texture — no read of `.uv`.
- [x] Added `stitchformArchive.test.ts` case `'never emits the legacy uv alias when a source
  document only supplies uv coordinates'`, which feeds a schema-2 fixture whose only marking
  field is `uv` (no `position`) through `migrateDocument` → `createProjectArchive` and asserts
  the resulting schema-3 `document/schema-3.json` element has no `uv` property and the correct
  `position`. This closes the gap between the existing unit-level `normalizeProject.test.ts`
  coverage and a full export-pipeline assertion for the `uv`-sourced case.
- [x] Verification: focused set **4 files / 15 tests** pass; full suite **36 files / 111
  tests** pass (one new test added); lint **0 warnings / 0 errors** across 101 files;
  production build passes with the existing large-chunk advisory only.

This is internal implementation re-verification evidence only. It does **not** independently
classify Group 13 or close the separate reviewer, browser-evidence, or fixed-revision
requirements — the top-level **Finding** line above remains unchecked pending an independent
reviewer's confirmation.

### 5. Harden the production allowance strategy


- [ ] **Finding:** R-07 / group 15 — manufacturing remains yellow.
- [x] Separate geometry, allowance, nesting, and tiling strategy ports.
- [x] Add finite-area/self-intersection validation and deterministic tests.
- [x] Select and integrate `clipper-lib` 6.4.2 integer polygon offsetting (BSL-1.0), with deterministic adapter and adverse compiler coverage.
- [x] Document join/cap/self-intersection policy and numerical limits.
- [x] Add deterministic pseudo-random/adverse tests for closed contours, finite output, determinism, immutability, scale invariance, concave contours, holes, and narrow geometry.
- [x] Record dependency/license provenance in `app/THIRD_PARTY_NOTICES.md` and `app/docs/PRODUCTION_GEOMETRY_POLICY.md`.

**Done when:** the allowance operation has a documented robust policy and automated evidence covers adverse geometry—not only simple fixtures.

### 6. Complete required project documentation

- [ ] **Finding:** group 22 remains yellow.
- [x] Replace `app/README.md` Vite-template content with product overview, architecture, local setup, test/build commands, and project terminology.
- [x] Add clean-room development policy and archive-access restrictions.
- [x] Add contribution guidance and provenance requirements.
- [x] Publish schema-3 raw/ZIP format documentation, including v1/v2/v3/v4 compatibility policy.
- [x] Add ADRs for workbench, document model, coordinate frame/scale, cut graph, decoration, and production compiler.
- [x] Ensure `THIRD_PARTY_NOTICES.md` and `ASSET_PROVENANCE.md` remain complete.

**Done when:** a new contributor can understand the architecture, format, boundaries, and clean-room rules without reading historical audit notes.

#### Group-22 documentation/test/provenance re-verification — 2026-08-01

The re-audit's original Group 22 concern (`INDEPENDENCE_REAUDIT_2026-07-31.md` line 74) was
"Authored material exists, but all tests blocked and README incomplete" — narrower than the
checklist's six-bullet paraphrase. This entry independently re-checks both the original
concern and every sub-bullet above against current source, not the checklist text.

- [x] **Original "tests blocked" concern:** re-ran `npm --prefix app test -- --run` from a
  clean invocation: **36 test files / 111 tests pass**, matching the checklist's "resolved"
  claim in the Current Position section. The Vitest/Vite config split described in the
  re-audit's post-review addendum (separate `vite.config.ts` / `vitest.config.ts`) is
  confirmed still in place — the test command runs without the original
  `TypeError: Cannot read properties of undefined (reading 'config')` startup failure.
- [x] **Original "README incomplete" concern:** re-read `app/README.md` in full (42 lines).
  Confirmed it is not Vite-template content — it contains a product overview, a local
  development command list matching the actual `package.json` scripts, an architecture
  section naming real source directories (`features/preparation/`, `features/workbench/`,
  `types/project.ts`, `geometry/`/`workers/`, `persistence/`, `compat/plushify/`), a
  terminology section, a data/compatibility summary linking to `docs/FORMAT.md`, a clean-room
  boundary section linking to `docs/CLEAN_ROOM.md`/`CONTRIBUTING.md`, and a provenance section
  linking to `ASSET_PROVENANCE.md`/`THIRD_PARTY_NOTICES.md`.
- [x] Re-read `app/CONTRIBUTING.md` (19 lines) in full: contains a clean-room development
  policy naming `archive/` as a non-reference directory, contribution requirements (schema-3
  contracts, legacy fields confined to `persistence/`/`compat/plushify/`, required
  test/build/lint commands, dependency/asset provenance recording), and review expectations.
  Matches the checklist's claim.
- [x] Re-read `app/docs/CLEAN_ROOM.md` (7 lines) in full: defines `archive/` as quarantined
  audit material, lists permitted/prohibited audit activity, and requires disclosure of any
  potentially contaminated observation. Consistent with `README.md`'s and `CONTRIBUTING.md`'s
  references to it.
- [x] Re-read all six ADRs (`app/docs/ADR-001` through `ADR-006`) in full. Each is a short,
  substantive statement, and each technical claim was cross-checked against source already
  independently verified in other groups rather than trusted at face value:
  - ADR-001 (workbench): tool-registry-based editor — consistent with `toolRegistry.ts` and
    the Group-5 controller/adapter extraction evidence.
  - ADR-002 (document model): six schema-3 subdocuments, schema-1/2 projections confined to
    import/migration — consistent with `types/project.ts` and the Group-6 evidence.
  - ADR-003 (coordinate frame/scale): `modelToPhysicalScale` as sole scale source, no
    canonical-axis inference — matches the Group-14 sizing re-verification findings exactly.
  - ADR-004 (cut graph): explicit source-mesh/cut-graph/pieces/decoration ports rather than a
    broad document payload — consistent with `SeamRebuildInput`'s explicit port shape.
  - ADR-005 (decoration): `DecorationElement.position` required/authoritative, UV restricted
    to legacy adapters — matches the Group-13 decoration re-verification findings exactly.
  - ADR-006 (production compiler): staged geometry/allowance/nesting/tiling ports with
    invalid-contour rejection — consistent with `productionCompiler.ts`'s reported behavior
    in the original re-audit's behavioral-evidence section.
- [x] Re-read `app/docs/FORMAT.md` and cross-checked its version claims against actual source
  (`persistence/projectImport.ts`, `persistence/stitchformArchive.ts`). Found a genuine gap:
  the file described only the current normal-output versions (raw envelope v2, archive v4)
  and a vague "archive v2/v3" compatibility sentence, without enumerating that the raw
  envelope also has its own import-only v1, that bare (envelope-less) `schemaVersion` 1/2/3
  documents are accepted directly, or that Plushify `.plush` files are a distinct adapter with
  no `format`/`formatVersion` field of their own. This fell short of the "Done when" bar for
  section 6 ("a new contributor can understand the... format... without reading historical
  audit notes"). **Fixed**: added an explicit version matrix table and clarified the
  compatibility-policy paragraph to name every accepted format/schema version and its
  handling code path, sourced directly from `projectImport.ts` and `stitchformArchive.ts`.
- [x] Re-read `app/THIRD_PARTY_NOTICES.md` (15 lines): lists `clipper-lib` 6.4.2 (BSL-1.0) and
  its type-declaration package with repository/license/usage-site detail, consistent with the
  Group-15 production-allowance evidence. States no other standalone third-party visual assets
  ship, and defers npm runtime/dev dependency licensing to `package.json`/`package-lock.json`.
- [x] Re-read `app/ASSET_PROVENANCE.md` (40 lines): lists every project-authored SVG asset by
  path, documents the runtime-generated (no binary asset) human size reference, records which
  unresolved starter/unused assets were removed, states no fonts/web fonts are shipped, and
  documents the archive-separation SHA-256 comparison. No placeholder or TODO content found.
- [x] Verification: full suite **36 files / 111 tests** pass (unchanged baseline); lint **0
  warnings / 0 errors** across **101 files**; production build passes (main JS 1,546.87 kB /
  442.66 kB gzip, pre-existing large-chunk advisory only). Only `app/docs/FORMAT.md` was
  modified; no application source changed.

This is internal implementation/documentation re-verification evidence only. It does **not**
independently classify Group 22 or close the separate reviewer, browser-evidence, or
fixed-revision requirements — the top-level **Finding** line above remains unchecked pending
an independent reviewer's confirmation.

### 7. Collect independent behavioral evidence


- [ ] **Finding:** reviewer limitation, required for final confirmation.
- [ ] Run the app in a browser at a fixed release candidate/commit.
- [ ] Capture screenshots or recording of draft creation before analysis, non-linear preparation, retry/resume, and conversion into Cut.
- [ ] Capture task-oriented workspace navigation and old-route redirect behavior.
- [ ] Capture 2D decoration insertion/editing and derived 3D preview.
- [ ] Capture coordinate-frame/scale calibration affecting measurement and production output.
- [ ] Capture invalid production-contour reporting.
- [ ] Supply the evidence and all command results to the independent reviewer.

#### Operator browser-validation record — 2026-08-01

The operator reported that all five requested browser workflows passed against the local
development server. This is useful behavioral confirmation, but is **not** a replacement
for the independent, fixed-revision screenshots/recording required above.

- [x] Draft creation before analysis; non-linear preparation; retry/resume; conversion to Cut.
- [x] Task-oriented workspace navigation and old-route redirect behavior.
- [x] 2D decoration insertion/editing with the derived 3D preview.
- [x] Coordinate-frame/scale calibration affecting measurement and production output.
- [x] Invalid production-contour reporting.

**Done when:** the reviewer can verify the relevant workflows empirically, rather than from source-only evidence.

### 8. Request the follow-up independent re-audit

- [ ] Give the reviewer a fixed commit/tag and a clean working tree.
- [ ] Provide this checklist, the updated re-audit evidence, architecture docs, and browser evidence.
- [ ] Require a fresh review of all 22 groups—not just the previously yellow groups.
- [ ] Require updated green/yellow/red counts, risk score, and release recommendation.

**Done when:** the independent reviewer reports **22/22 green** (or explicitly accepted generic-domain false positives) and a risk score of **0**.

---

## Required verification before re-audit

- [x] `npm --prefix app test -- --run`
- [x] `npm --prefix app run build`
- [x] `npm --prefix app run lint`
- [x] Archive-exclusion source and build-artifact scan
- [x] Historical-identifier quarantine scan
- [x] Schema-3 output scan: normal persistence and exports omit schema-2 projection fields

### Verification refresh — 2026-08-01

- [x] Dashboard project-card summaries read `project.pieceSet.pieces` (the canonical
  schema-3 `PieceSet`) rather than the legacy `pattern` alias.
- [x] `npm --prefix app test -- --run` — pass: **36 test files / 111 tests** after the
  calibration, Pieces, and Cut controller/adapter extractions.
- [x] `npm --prefix app run build` — pass: Vite 8.1.5 production build completed.
  The pre-existing large-chunk warning remains (main JS: 1,548.26 kB / 443.00 kB gzip).
- [x] `npm --prefix app run lint` — pass: **0 warnings / 0 errors** across 101 files.
- [x] Archive-exclusion scan — 0 `archive/` references in `app/src` and `app/dist`.
- [x] Historical-identifier quarantine scan — 0 `linkedWith`, `patternCoordinates`,
  `seamInfo`, or `legacyPlush` references outside `compat/plushify/`.
- [x] Canonical schema-output scan — 13 persistence implementation references to
  `toStoredDocument`, raw format v2, or archive `document/schema-3.json` were found.

This is internal automated evidence only. It does **not** complete the browser-evidence
or independent re-audit work in sections 7 and 8. The supplied workspace has no Git
metadata, so it also cannot establish the required immutable revision or clean-tree proof.

### Group-6 projection-boundary refresh — 2026-08-01

- [x] Replaced the broad `PlushProject` alias with strict schema-3 `StudioDocument` usage;
  `createProject`, session state, project hooks, feature lifecycle ports, archive summaries,
  and import/export APIs now use canonical subdocuments.
- [x] Removed top-level schema-2 projection fields from the in-memory document model and
  `useDocumentSession` command reducer. Named commands now use `PatternPiece`,
  `FabricColor`, `DecorationAsset`, `DecorationElement`, `ProjectModel`, and
  `ProductionProfile` payloads.
- [x] Moved legacy seam rebuilding onto the explicit `SeamRebuildInput` port and restricted
  schema-2 document conversion to persistence migration/import paths.
- [x] Added/updated compatibility and canonical regression coverage: focused migration set
  passes **6 files / 20 tests**; full suite passes **36 files / 110 tests**; lint is
  **0 warnings / 0 errors** across **101 files**; production build passes with the existing
  large-chunk advisory.
- [x] Source scan finds **0** `PlushProject` references. The remaining legacy-named
  properties occur only in `persistence/` migration code or explicit narrow seam ports—not
  as top-level document state.

This is internal implementation evidence only. It does **not** independently classify
Group 6 or close the separate reviewer, browser-evidence, or fixed-revision requirements.

---

## Not required for the engineering independence gate

These are recommended release/maintenance tasks, but they do not by themselves close a yellow independence finding:

- [ ] Code-split the large production bundle.
- [ ] Remove the old bookmark redirect immediately.
- [ ] Remove historical import support entirely.
- [ ] Resolve all `npm audit` vulnerabilities.
- [ ] Obtain legal review.

Legal review is required only for legal-safety or non-infringement claims; the re-audit remains an engineering assessment.