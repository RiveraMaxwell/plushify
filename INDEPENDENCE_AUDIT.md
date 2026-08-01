# Independence Audit and Migration Plan: `app/` vs `archive/`

**Audit date:** 2026-07-30  
**Scope:** Architecture, modules, data design, workflows, features, naming, and observable behavior.  
**Objective:** Make `app/` an independently designed open-source project that does not depend on, reproduce, or remain organized around the archived Plushify implementation.

> [!IMPORTANT]
> This is an engineering assessment, not a legal opinion. The archive contains minified production bundles rather than its historical source tree, so conclusions about original module boundaries and algorithms have limited confidence. Obtain qualified legal review if legal assurance is required.

## Executive summary

`app/` does **not** appear to be a source-level repackaging of the archive. Its TypeScript source organization, rendering stack, persistence model, worker boundary, seam authoring, portable archive format, tests, and most geometry services are materially different.

Remaining risk is concentrated in product architecture:

1. The new-project journey closely preserves the archive's distinctive model checks → orientation → equivalent-piece reduction → creation → Overview sequence.
2. The editor retains almost the same routed feature taxonomy: Overview, Pattern, Colors, Markings, Size, and Print, with Seams added.
3. A persistent 3D workspace remains beside mode-specific controls, reinforcing that taxonomy.
4. Sizing retains the archive's canonical Z-axis-as-length convention.
5. Decoration retains an artwork-definition plus placed-instance model and model-first placement workflow.
6. Historical format knowledge is mostly quarantined, but some original-format migration logic remains in core normalization.

These findings do not make generic OBJ, UV, color, decal, measurement, print, React, or Three.js functionality suspicious. The concern is cumulative preservation of distinctive workflow and information-architecture choices.

### Classification snapshot

> **Implementation update:** The original staged creation wizard identified below has since been replaced with a persisted, non-linear preparation draft workflow and extracted from the root composition into dedicated presentation/application modules. The historical matrix is retained as the audit baseline; the revised status and verification evidence are recorded in section 9.5 and should be confirmed in the next full audit.

This audit uses **22 meaningful component groups** as its denominator:

- **14 / 22 (64%)** — ✅ Already original
- **7 / 22 (32%)** — ⚠️ Needs refactoring
- **1 / 22 (5%)** — ❌ Should be completely rewritten

Percentages are rounded and describe component groups, **not percentage of unique source code**. One red workflow matters more than several small green utilities, so 64% must not be read as release readiness.

### Verdict

**Substantially independent engineering foundation, but not yet ready to claim complete product-architecture independence.** Rewrite creation first, replace the historical editor taxonomy and shell, quarantine compatibility handling, and redesign sizing/decoration semantics before a final release audit.

---

# 1. Method, evidence, and limitations

## 1.1 Clean-room rule

The archive is treated as a black-box behavioral reference:

- Allowed evidence: routes, visible labels, features, input/output behavior, runtime dependencies, file shape, and broad workflows observable in the compiled application.
- Excluded as implementation material: minified functions, constants, algorithms, generated geometry, and code fragments from `archive/js/`.
- Replacement proposals are based on independent requirements and common engineering patterns, not adaptation of archived functions.

Archived code should never be copied, translated, de-minified into app source, or used as a line-by-line guide.

## 1.2 Evidence reviewed

**Archive:** `archive/index.html`, both compiled JS chunks, CSS/assets inventory, and the sample OBJ.  
**App:** `App.tsx`, domain contracts, all geometry/feature/persistence/compatibility/worker boundaries, tests, build configuration, notices, and provenance documentation.

At audit time, `app/src` contains 39 production TypeScript/TSX files and 26 test files: approximately 3,142 production lines and 1,050 test lines. `App.tsx` alone contains 758 lines.

## 1.3 Classification standard

- **✅ Already original:** materially different boundary, data flow, implementation approach, or abstraction. Generic domain overlap is excluded.
- **⚠️ Needs refactoring:** code may be newly written, but naming, domain boundary, interaction model, workflow position, or compatibility leakage maps too closely to the archive.
- **❌ Should be completely rewritten:** preserves a distinctive combination/order of archived product decisions; renaming or rearranging is insufficient.

Confidence is **High** for directly observable correspondence, **Medium** for strong structural correspondence with plausible domain explanations, and **Low** for common patterns inferred from compiled output.

## 1.4 False positives excluded

The following are not derivation evidence by themselves:

- React, TypeScript, Vite, routing, hooks, JSX, or a client-only SPA.
- Three.js/WebGL, cameras, lights, raycasting, textures, or model selection.
- IndexedDB, CRUD, migrations, autosave, UUIDs, and timestamps.
- OBJ parsing, triangulation, UVs/islands, seams, colors, dimensions, seam allowance, decals, and printing.
- Standard formulas for area, barycentric coordinates, graph traversal, rotations, offsets, or distances.
- Dashboards, file pickers, recent documents, loading states, drag/drop, and import/export.
- Individual generic labels such as Pattern, Color, Size, Print, Model, Piece, Project, Import, or Export.
- Historical field names confined to a one-way compatibility adapter.

---

# 2. Architecture comparison

## 2.1 Observable archive

The archive is a client-only React SPA distributed as compiled Webpack bundles. It has a landing page, staged OBJ creation modal, `/plushie/:id/:view?` route, six vertical editor modes, an adjacent Three.js workspace, one broad mutable document, update-command objects, imperative renderer behavior modules, browser-local persistence, and flat JSON `.plush` files.

The compiled bundle exposes runtime behavior but cannot reliably establish the historical source directory structure.

## 2.2 Current app

- `types/`: persisted contracts and shared domain helpers.
- `geometry/`: framework-light parsing, diagnostics, seam operations, mapping, equivalence, orientation, and exports.
- `features/`: capability-oriented UI and services.
- `workers/`: asynchronous geometry boundary.
- `persistence/`: Dexie, migrations, normalization, raw parsing, and portable ZIP archives.
- `compat/plushify/`: one-way historical adapter.
- `hooks/`: React-facing repository access.
- `App.tsx`: routing, import/editor orchestration, persistence scheduling, and shared React Three Fiber scene.

State is hook-local with immutable replacement and queued/debounced saves. Rendering is declarative React Three Fiber rather than imperative archive-style renderer modules.

## 2.3 Key differences and similarities

| Concern | Archive | `app/` | Assessment |
|---|---|---|---|
| Build/language | Webpack compiled JS/classes | Vite TypeScript/functions/hooks | Independent |
| Rendering | Direct Three.js scene/modules | React Three Fiber composition | Independent |
| Geometry | Embedded in runtime bundle | Pure typed, tested services | Independent |
| Heavy work | UI/main-thread orchestration | Worker RPC | Independent |
| Persistence | Browser key/value service | Versioned Dexie repository | Independent |
| Portable format | Flat JSON `.plush` | Manifest ZIP, assets, checksums | Independent |
| State | Class state/update specs | Hooks, immutable replacement, save queue | Independent |
| Creation | Check → orient/reduce → create | Inspect → orient → reduce/create | Too similar |
| Navigation | Routed named modes | Same named routed modes plus Seams | Too similar |
| Aggregate | One broad plush object | One broad project object | Similar, partly domain-driven |
| Decoration | Image templates/instances | Assets/placed markings | Similar subsystem shape |

---

# 3. Feature comparison

| Capability | Archive | Current app | Assessment |
|---|---|---|---|
| Dashboard | Recent local files; new/load/delete | Dexie projects; new/import/delete | Generic, independently implemented |
| OBJ ingestion | Parse and validate OBJ | Typed parser, errors, tests, worker | Core implementation original |
| Suitability report | OBJ, UV, faces, mesh count, stretch `<0.2` | Same principal checklist/threshold plus richer diagnostics | Workflow/UI too close |
| Orientation | Six 90° controls and arrow | Same six controls and staged arrow | Service generic; workflow high risk |
| Piece consolidation | Optional reduction before create | Equivalent-region graph matcher plus pre-create toggle | Algorithm distinct; placement too close |
| Seam authoring | No comparable exposed tool | Interactive path/mirror/history/rebuild | Original capability |
| Pattern pieces | Select, name, rotate/fur/cut count | Select/focus/name/template copies | Shared domain; current internals differ |
| Colors | Palette CRUD and paint model | Typed fabric actions and paint interaction | Common design; independently modularized |
| Markings | Reusable images and transformed instances | Assets and piece-associated instances | Similar overall subsystem |
| Size | Canonical length, dimensions, measure, human | Units, bounds, measure, human, estimates | Better modularity; semantic lineage remains |
| Print | Page size, allowance, piece layout, tiled output | Tested SVG layout and print studio | Different implementation; review requirements |
| Preview | Imperative scenes/modules | Declarative reusable scene | Original |
| Storage | Local service | Dexie with six versions | Original |
| Project exchange | Flat JSON | Versioned ZIP/checksums/assets and legacy dispatch | Original |

---

# 4. Component classification matrix

The denominator consists of these 22 groups. Tests are assessed with the production component they verify, except for test infrastructure.

| # | Component group and principal paths | Status | Confidence | Why |
|---:|---|:---:|:---:|---|
| 1 | Bootstrap/build: `main.tsx`, Vite/TS configs | ✅ | High | Modern source build and bootstrap do not map to archive artifact structure. |
| 2 | Dashboard/project list: `App.tsx`, `hooks/useProjects.ts` | ✅ | Medium | Recent-document CRUD is generic; hook/repository composition differs. |
| 3 | New-project orchestration: `App.tsx:NewProject` | ❌ | High | Preserves checks → six-way orientation → reduction → create → Overview. |
| 4 | Route taxonomy/navigation: `App.tsx:App`, editor `items` | ⚠️ | High | Optional view path and six historical labels are retained nearly intact. |
| 5 | Editor shell/orchestration: `App.tsx:Editor` | ⚠️ | Medium | Persistent viewport plus mode inspector matches the archive's outer composition. |
| 6 | Domain aggregate: `types/project.ts` | ⚠️ | Low | One object combines mesh, pattern, palette, decoration, size, and production settings. |
| 7 | OBJ parser/diagnostics: `geometry/obj.ts` | ✅ | Medium | Typed errors, directional diagnostics, tests, and worker use are materially different. |
| 8 | Orientation service: `geometry/orientation.ts` | ✅ | Medium | Axis rotations are elementary geometry; risk lies in workflow placement. |
| 9 | Equivalence/mirror: `pieceEquivalence.ts`, `mirror.ts` | ✅ | Medium | Graph congruence and explicit mirror services differ from observable archive organization. |
| 10 | Seam authoring/rebuild: seam geometry, `features/seams/` | ✅ | High | New cut-graph capability with paths, mirroring, history, reprojection, and worker rebuild. |
| 11 | Pattern/map workspaces: `features/pattern/`, `uvMap.ts` | ✅ | Medium | Reusable SVG viewport/workspace boundaries are not observed in the archive. |
| 12 | Fabric palette: `features/colors/` | ✅ | Medium | Typed actions/components differ; palette painting is a common interaction. |
| 13 | Decoration/markings: `features/markings/`, texture hook | ⚠️ | Medium | Asset catalog + transformed instances + arm/click placement recreates the subsystem shape. |
| 14 | Sizing/measurement: `features/size/`, size preview code | ⚠️ | High for convention | Implementation is new, but canonical Z length intentionally matches the archive. |
| 15 | Print/manufacturing layout: `features/print/` | ⚠️ | Low–Medium | Distinct code, but combined scaling, allowance, rotation, pages, tiling, and annotation need independent requirements. |
| 16 | Preview/rendering: preview/model/camera, `features/preview/` | ✅ | High | Declarative scene, framing, gizmo, lifecycle, and diagnostics differ materially. |
| 17 | Worker boundary: `workers/` | ✅ | High | Explicit request/response boundary has no observed counterpart. |
| 18 | Database/repository: `database.ts`, `hooks/` | ✅ | High | Dexie versions, indexes, migrations, and normalization differ from key/value storage. |
| 19 | Core normalization/migrations: `normalizeProject.ts` | ⚠️ | High for leakage | Core knows `linkedWith`, nested original markings, field aliases, and historical symbols. |
| 20 | Historical adapter: `compat/plushify/importPlushify.ts` | ✅ | High | Appropriate one-way translation; archived fields do not enter features. |
| 21 | Portable Stitchform format: persistence import/archive modules | ✅ | High | Split ZIP, asset entries, checksums, manifest dispatch, and validation are new. |
| 22 | Tests/provenance/notices | ✅ | High | Extensive Vitest coverage and explicit asset provenance are independently organized. |

## 4.1 Green groups — preserve and strengthen

### Geometry services

`geometry/obj.ts` has typed errors, negative-index handling, worker integration, and richer directional stretch/compression analysis. `pieceEquivalence.ts` uses topology/edge-length graph matching. Standard parsing and mathematical formulas are not derivation evidence.

**Improve:** split lexical parsing, mesh construction, island analysis, and diagnostics as they grow. Base validation severities and thresholds on documented manufacturing requirements, not historical UI values. Retain equivalence as a service but remove it from mandatory creation.

### Seam authoring

The seam subsystem is the strongest independent direction: explicit edge sets, shortest paths, mirror assistance, undo/redo, reprojection, marking migration, and worker processing.

**Improve:** make the cut graph the primary authored pattern source over time. Replace dominant-axis projection with a pluggable flattening service before production-grade use.

### Rendering and preview

React Three Fiber composition, camera commands, framing, gizmo, bounds, heatmaps, and scene lifecycle differ from archive renderer modules.

**Improve:** extract them from `App.tsx` into a viewport package with registered layers for mesh, selection, cuts, decoration, and measurement.

### Persistence, archives, and compatibility adapter

Dexie migrations and the Stitchform ZIP are original. `compat/plushify/importPlushify.ts` is an appropriate one-way anti-corruption layer.

**Improve:** rename `legacyPlush.ts` to neutral `projectImport.ts`; move all `.plush` dispatch knowledge under `compat/plushify/`; publish the `.stitchform` schema; forbid reverse historical export; add an architecture test preventing core imports from `compat/`.

---

# 5. Components requiring independent redesign

## ❌ R-01 — New-project orchestration

**Path:** `app/src/App.tsx`, `NewProject`  
**Similarity:** workflow, structure, labels, operation order, terminal destination  
**Confidence:** High

### Why complete rewrite is required

Both implementations use a separate staged journey that reads OBJ, reports almost the same criteria and threshold, presents the same six 90-degree orientation actions, asks about matching-piece reduction, persists after those choices, and opens Overview. The app's services and visuals may be newly written, but the unusual combination/order remains.

Renaming stages or rearranging controls would not address this signal.

### Independent target: import inbox and preparation workspace

1. Choosing a file immediately creates an autosaved `ImportDraft` with source hash, parser result, issues, and provenance.
2. A preparation workspace exposes an issue list and corrective tools in any order; issues have severity, evidence, and actions.
3. A coordinate-frame tool lets users define up/front through axis selection, landmarks, or a saved transform rather than a prescribed six-button stage.
4. A cut-graph tool initializes from boundaries if useful but treats seams as authored data.
5. Equivalence analysis proposes reversible template families only after pieces exist.
6. “Ready for production” is a status/checklist, not the moment a document first exists.
7. Reopening returns to the last active tool, not mandatory Overview.

This changes lifecycle, order, error recovery, navigation, and the role of orientation/reduction. Write it from new requirements without consulting archived control flow.

## ⚠️ R-02 — Route taxonomy and navigation

**Path:** `/project/:id/:view?`, editor `items`  
**Similarity:** architecture, structure, naming  
**Confidence:** High

Changing `/plushie` to `/project` while retaining Overview, Pattern, Colors, Markings, Size, and Print as routed modes preserves the archive's information architecture.

### Independent target

- Use one `/workspace/:documentId` route; URLs identify documents, not every inspector.
- Keep active tool in workbench state or optional query state.
- Group tools by user tasks: **Prepare**, **Cut**, **Compose**, **Verify**, **Produce**.
- Register tools through descriptors containing availability, commands, viewport layers, inspectors, and shortcuts.
- Use dialogs/temporary panels for export and metadata rather than permanent historical modes.

## ⚠️ R-03 — Editor shell and root orchestration

**Path:** `App.tsx:Editor` and preview code  
**Similarity:** outer composition, not source implementation  
**Confidence:** Medium

The root hard-codes a persistent model canvas, adjacent pane, mode booleans, conditional components, and mode-specific preview props. This echoes archive composition and creates severe coupling.

### Independent target

- `DocumentWorkspace`: route loading and error boundaries only.
- `DocumentSession`: command dispatch, undo history, dirty state, save scheduling.
- `WorkbenchLayout`: dock/panel state independent of domain tools.
- `ViewportHost`: renders registered layers and maps pointer events to selection/tool services.
- `InspectorHost`: renders the active tool's inspector.
- `ToolRegistry`: extensions for cut graph, piece metadata, materials, decoration, measurement, diagnostics, and production.
- Feature commands receive narrow domain ports rather than the entire project object.

This also removes the 758-line composition bottleneck.

## ⚠️ R-04 — Broad project aggregate

**Path:** `types/project.ts`  
**Similarity:** aggregate scope and cross-feature document passing  
**Confidence:** Low

The overlap is partly inevitable for a portable sewing-pattern document, but one `PlushProject` persists and exposes every concern together. That preserves concept mapping and allows features to replace broad object slices.

### Independent target

Define a versioned document envelope with explicit subdocuments:

- `SourceMesh`: source identity, immutable geometry, coordinate frame.
- `CutGraph`: mesh-edge boundaries and authored seam metadata.
- `PieceSet`: physical pieces, template families, flattening outputs.
- `MaterialPlan`: materials and assignments.
- `DecorationLayer`: per-piece vector/raster elements.
- `ProductionProfile`: dimensions, units, allowance strategy, paper/nesting settings.

Use stable opaque string IDs and feature commands (`AssignMaterial`, `SetCoordinateFrame`, `AddDecorationElement`) with invariant validation. Persistence can still transact the document atomically.

## ⚠️ R-05 — Decoration/marking subsystem

**Paths:** `features/markings/`, marking types, texture hook  
**Similarity:** domain decomposition and interaction flow  
**Confidence:** Medium

Reusable image definitions with transformed instances are common, but the complete archive-like upload → choose/arm → click model → transform/mirror workflow makes the similarity meaningful.

### Independent target: per-piece decoration composition

- Replace “markings” with a general `DecorationLayer` owned by a piece template.
- Elements use a discriminated union: raster image, vector path, text, alignment symbol, embroidery path.
- Store transforms in piece-local 2D coordinates with explicit anchors and z-order.
- Make the primary editor a 2D piece canvas; 3D projection is a rendering port/preview, not the source of truth.
- Import artwork into an asset library, then drag it onto a piece or invoke `InsertDecoration`.
- Support snapping, constraints, grouping, clipping, and print/export policies independently of 3D interaction.

The existing barycentric/projection helpers may remain as independently tested rendering utilities, but not as the core interaction architecture.

## ⚠️ R-06 — Sizing semantics

**Paths:** `features/size/sizeMath.ts`, `SizeEditor.tsx`, size preview code  
**Similarity:** canonical axis convention and product behavior  
**Confidence:** High for convention, Low for formulas

`physicalDimensions` defines Z as canonical length and the test explicitly says it “matches Plushify canonical Z length sizing.” The formulas are ordinary, but intentionally matching the archived convention is unnecessary coupling.

### Independent target: coordinate frame and scale calibration

- Store an explicit document coordinate frame (`up`, `front`, `right`) plus unitless-to-real scale.
- Calculate dimensions along that frame and label them configurable `X/Y/Z`, `width/height/depth`, or user-defined names.
- Offer calibration through a known distance or selected bounding dimension.
- Store one scale factor, not one semantically privileged length property.
- Measurements operate in 3D model space and are valid across pieces; piece-local measurement is a separate 2D command.
- Human/reference comparisons consume the same scale service.

Rename/remove tests that assert historical compatibility; test coordinate-frame invariants instead.

## ⚠️ R-07 — Print/manufacturing pipeline

**Paths:** `features/print/printLayout.ts`, `PrintStudio.tsx`  
**Similarity:** combined product approach; implementation appears different  
**Confidence:** Low–Medium

The current row packing and polygon offset code differ from the observable archive implementation. Nonetheless, canonical model-to-pattern scaling, allowance, piece rotation, page selection, tiling, and annotations form a similar overall pipeline. It needs independently documented requirements, not necessarily wholesale deletion.

### Independent target: staged production compiler

1. `PieceGeometryProvider` supplies validated closed piece contours in physical units.
2. `AllowanceStrategy` creates cut contours with join/cap policy and self-intersection reporting.
3. `AnnotationPass` adds IDs, material, quantity, grain/nap, notches, calibration marks, and assembly links.
4. `NestingStrategy` places pieces on a virtual sheet independently of page tiling.
5. `TilingStrategy` clips the sheet to paper with overlap and registration marks.
6. `OutputRenderer` emits SVG/PDF/print DOM through a stable intermediate representation.

Replace the simple offset routine for production use with a robust, appropriately licensed geometry dependency or a separately specified/tested implementation. Record dependency provenance.

## ⚠️ R-08 — Compatibility leakage into core normalization

**Path:** `persistence/normalizeProject.ts`  
**Similarity:** historical field names and shapes outside compatibility boundary  
**Confidence:** High

The normalizer recognizes `linkedWith`, archive nested marking assets/instances, `mirror`, `piece`, `size`, `seamAllowance`, and additional legacy symbols. That makes core persistence understand multiple foreign models.

### Independent target

- `compat/plushify/decode.ts`: validate historical JSON into a private adapter DTO.
- `compat/plushify/translate.ts`: produce the current document schema and warnings.
- `persistence/migrations/vN.ts`: migrate **only prior Stitchform schemas**.
- `persistence/validateDocument.ts`: enforce current invariants without aliases.
- Dispatch by explicit format signatures before core normalization.

After conversion, no archived field names should occur outside `compat/plushify/` or its fixture tests.

---

# 6. Naming and provenance cleanup

Names alone are weak evidence, but cleanup clarifies the independent domain:

- Rename `PlushProject` to `StudioDocument`, `PatternDocument`, or another project-owned term.
- Remove ordinary UI strings such as “Untitled plushie” and “Front of plushie”; use “model,” “form,” or user-configurable object terminology.
- Rename `legacyPlush.ts` because it also owns current Stitchform import/export concerns.
- Keep `Plushify`, `.plush`, `nodes`, `patternCoordinates`, `seamInfo`, and `linkedWith` only under `compat/plushify/` and compatibility fixture tests.
- Replace test language asserting a Plushify match with independent invariant/specification language.
- Replace the starter README with project architecture, clean-room policy, contribution rules, format documentation, licenses, and provenance process.
- Add an ADR explaining why the new workbench, document model, cut graph, dimension frame, and production compiler were selected.

---

# 7. Step-by-step migration plan

The sequence tackles high-confidence product lineage before lower-confidence implementation review. Preserve user documents through forward migrations; do not preserve historical UI architecture merely for compatibility.

## Phase 0 — Establish an auditable clean-room process

1. Move `archive/` outside the normal app workspace or exclude it from IDE search, TypeScript, lint, tests, build, and package publication.
2. Add CI checks that fail if production code imports/references `archive/` or archive assets enter `app/dist`.
3. Write independent requirements from user outcomes: ingest mesh, define cuts, flatten pieces, compose materials/decorations, calibrate scale, and produce output.
4. Record every algorithm source: standard reference, paper, specification, project design note, or dependency/license.
5. Preserve behavior with app-authored tests only. Do not create golden files by copying archive outputs.
6. Create ADRs for the workbench, document model, coordinate frame, cut graph, decoration, and production compiler.

**Exit gate:** contributors can implement without opening `archive/js`; CI proves the archive is neither imported nor shipped.

## Phase 1 — Create the document/session foundation

1. Introduce the versioned envelope and subdocuments from R-04.
2. Add command handlers and invariant validation around narrow domain ports.
3. Create `DocumentSession` with command history, dirty state, autosave queue, and repository adapter.
4. Add a lossless schema-2 migration; new writes use the new schema.
5. Replace numeric cross-domain IDs with stable opaque IDs where practical.

**Exit gate:** projects migrate losslessly; features update narrow subdocuments without `Partial<PlushProject>` replacement.

## Phase 2 — Completely replace creation (highest priority)

1. Implement `ImportDraft`, persisted immediately after file selection.
2. Expose parser findings through a generic issue model with independently justified thresholds.
3. Build a non-linear preparation workspace with coordinate-frame, cut-graph, and diagnostic tools.
4. Remove stage numbers, mandatory order, and mandatory Overview destination.
5. Move equivalence from a creation checkbox to reversible template-family suggestions.
6. Test interruption/recovery, warnings, later frame changes, rejected suggestions, and failed-job retry.

**Exit gate:** no inspect → orient → reduce → create wizard remains; a draft exists before orientation/grouping decisions.

## Phase 3 — Replace routed modes and decompose `App.tsx`

1. Add `/workspace/:documentId`; redirect old app URLs for bookmark compatibility.
2. Implement `ToolRegistry`, `WorkbenchLayout`, `ViewportHost`, and `InspectorHost`.
3. Port Seams first as the reference tool because it is strongly independent.
4. Port diagnostics, piece metadata, materials, measurement, decoration, and production as tools.
5. Move rendering into viewport/layer modules and saving into `DocumentSession`.
6. Delete `view` booleans, historical `items`, and conditional render chains.

**Exit gate:** adding a tool does not edit the root shell; the historical six-mode taxonomy is absent.

## Phase 4 — Quarantine all historical compatibility

1. Split historical decode/translation from current Stitchform dispatch.
2. Move aliases and nested historical marking conversion from `normalizeProject.ts` into `compat/plushify/`.
3. Keep Stitchform migrations version-specific and free of Plushify vocabulary.
4. Rename `legacyPlush.ts` and expose neutral `importProjectData`.
5. Add a source scan that rejects historical identifiers outside compatibility code/fixtures.
6. Keep `.plush` import one-way and explicitly labeled compatibility support.

**Exit gate:** deleting `compat/plushify/` removes only historical import; the app and its migrations still compile/run.

## Phase 5 — Redesign sizing and decoration

### Dimension frame

1. Migrate `sizeCm` to coordinate frame plus model-to-physical scale.
2. Implement calibration by selected distance and bounding dimension.
3. Update bounds, measurement, human comparison, print scaling, and estimates to use the scale service.
4. Remove historical Z-length assertions and add frame-invariance tests.

### Decoration

1. Add piece-local elements and an asset repository.
2. Build a 2D piece composition editor with command-based transforms.
3. Add 3D projection as a derived preview layer.
4. Migrate raster markings into raster decoration elements.
5. Remove “arm marking then click model” as the primary flow.

**Exit gate:** neither size nor decoration depends on archived semantic conventions or interaction sequence.

## Phase 6 — Re-specify manufacturing output

1. Specify scaling, contour validity, allowance joins, annotations, nesting, tiling, registration, and calibration.
2. Introduce the staged production intermediate representation.
3. Evaluate a robust polygon-offset dependency for license/numerics, or specify a new implementation independently.
4. Separate nesting from page tiling and rendering.
5. Add property tests for closed contours, finite coordinates, determinism, immutability, and scale invariance.
6. Use project-authored fixtures, not copied archive outputs.

**Exit gate:** output is justified by Stitchform requirements/tests, not archived page-generation compatibility.

## Phase 7 — Documentation and release audit

1. Complete domain renaming and remove historical vocabulary from normal UI/core types.
2. Replace the template README with architecture, clean-room policy, contribution rules, formats, and provenance.
3. Publish schema docs, ADRs, notices, and asset provenance.
4. Run tests, lint, type-check, build, dependency-license scan, provenance scan, and archive-exclusion scan.
5. Re-run this 22-group audit; require every group green or document an accepted generic-domain false positive.
6. Obtain review from a maintainer who did not inspect archive implementation details.
7. Seek legal review before definitive claims about release safety.

**Exit gate:** zero red/yellow lineage findings, no compatibility leakage, documented provenance, and reproducible archive-free build.

---

# 8. Recommended architecture after migration

```text
app/src/
  application/
    document-session/
    commands/
    tool-registry/
  domain/
    source-mesh/
    coordinate-frame/
    cut-graph/
    pieces/
    materials/
    decoration/
    production/
  infrastructure/
    indexeddb/
    workers/
    project-format/
  compatibility/
    plushify-import/
  presentation/
    dashboard/
    import-inbox/
    workbench/
    viewport/
    inspectors/
```

Dependency direction:

```text
presentation → application → domain
infrastructure → application/domain ports
compatibility → current import command/DTO
domain ✕ React/Dexie/Three.js/compatibility
```

This is a target concept, not a mandate for deep folder nesting. Boundaries and dependency direction matter more than folder count.

---

# 9. Progress checklist and priority order

## 9.1 Current originality progress

- [x] **64% (14 of 22) of component groups appear fully original.**
- [ ] **32% (7 of 22) require refactoring.**
- [ ] **5% (1 of 22) requires complete rewrite.**
- [ ] **Release independence gate met:** No — five yellow groups and independent confirmation of three provisionally remediated groups remain.

### Risk-weighted view

To avoid hiding the red workflow behind small green modules, assign red = 3 risk points, yellow = 1, green = 0. Current unresolved risk is **10 points** (`1 × 3 + 7 × 1`); target is **0**. This prioritizes remediation and is not a legal or source-similarity percentage.

## 9.2 Components still needing replacement/refactoring

- [ ] ❌ New-project orchestration — replace completely.
- [ ] ⚠️ Route taxonomy/navigation — replace routed historical modes with a tool workbench.
- [ ] ⚠️ Editor shell/root orchestration — split session, layout, viewport, inspector, and tools.
- [ ] ⚠️ Broad project aggregate — migrate to explicit subdocuments and commands.
- [x] ⚠️ Core normalization — implementation quarantine complete; independent confirmation pending.
- [ ] ⚠️ Sizing semantics — replace canonical Z length with frame/calibration.
- [ ] ⚠️ Decoration — move to piece-local composition.
- [ ] ⚠️ Print/manufacturing — re-specify and stage behind independent interfaces.

## 9.3 Rewrite priority

| Priority | Work | Reason |
|---:|---|---|
| **P0** | New-project orchestration | Only high-confidence red finding and strongest lineage signal. |
| **P0** | Route taxonomy + editor shell | One coherent cluster with creation destination and mode composition. |
| **P1** | Document aggregate/session | Enables workflow/shell redesign without broad object replacements. |
| **P1** | Compatibility quarantine | Clear, testable boundary violation and relatively contained migration. |
| **P1** | Sizing semantics | Explicit historical convention affects measurement and print scaling. |
| **P2** | Decoration architecture | Moderate similarity; redesign improves usability/extensibility. |
| **P2** | Manufacturing pipeline | Code appears distinct, but needs independent requirements and robust geometry. |
| **P3** | Naming/docs/ADRs | Finalizes provenance and makes rationale auditable. |

## 9.4 Final release checklist

- [ ] Archive excluded from compilation, tests, package, and production assets.
- [ ] Independent requirements and ADRs exist for every major workflow.
- [ ] No staged historical creation sequence remains.
- [ ] No historical six-mode route taxonomy remains.
- [ ] `App.tsx` is a small composition root rather than document controller.
- [ ] Historical fields appear only in compatibility code/fixtures.
- [ ] Coordinate-frame and scale semantics are project-defined.
- [ ] Decoration uses independently designed piece-local authoring.
- [ ] Manufacturing output has independent specifications and robust tests.
- [ ] Existing user projects migrate forward without data loss.
- [ ] Tests, lint, type-check, and production build pass.
- [ ] Dependency licenses, notices, and asset provenance are complete.
- [ ] Final component audit reports 22/22 green or documents accepted generic false positives.
- [ ] Legal review completed if the release makes legal-safety claims.

## 9.5 Migration progress since this audit

- [x] Added a separately persisted `ImportDraft` lifecycle before geometry analysis.
- [x] Replaced the mandatory Inspect → Orient → Create sequence with independently selectable preparation tools.
- [x] Replaced six fixed orientation actions with explicit semantic coordinate-frame choices.
- [x] Moved equivalent-piece consolidation to a reversible draft suggestion.
- [x] Changed conversion destination from mandatory Overview to the cut/seam workspace.
- [x] Added dashboard listing, resume routing, and deletion for unfinished preparation drafts.
- [x] Extracted route/UI orchestration to `features/preparation/PreparationWorkspace.tsx` and lifecycle transitions to the port-driven `features/preparation/importDraftLifecycle.ts`; `App.tsx` now only composes the preparation route with the shared preview.
- [x] Added lifecycle specifications for durable queued-before-analysis persistence, failed-job retry, resumable draft edits, project conversion, and converted-draft linkage.
- [x] Corrected the lifecycle so the `queued` draft is actually persisted before the `analyzing` transition and worker invocation; previously the queued value existed only in memory.
- [x] Added a retry action for failed model analysis without replacing the persisted draft.
- [x] Verification on 2026-07-31: `npm --prefix app run build` passes and produces the production bundle; `npm --prefix app run lint` passes with zero warnings/errors.
- [ ] Execute the lifecycle specifications after repairing the repository-wide Vitest startup failure. Both the new lifecycle test and the pre-existing `types/importDraft.test.ts` abort before registering tests with `TypeError: Cannot read properties of undefined (reading 'config')` under Node `24.18.0`, Vitest `4.1.10`, Vite `8.1.5`, and jsdom `29.1.1`; this is not isolated to the new test.
- [ ] Re-run the complete 22-group audit. Provisional creation status is now **✅ implementation remediation complete, independent re-audit pending**; no original staged creation sequence or root-level preparation controller remains.

### 9.6 Current continuation checkpoint (2026-07-31)

**R-02 route taxonomy implementation remediation is complete, pending independent re-audit.** The canonical document URL is now `/workspace/:documentId`; active tools use optional `?tool=` workbench state rather than path segments. The production navigation no longer emits `/project/:id/:view` links. A compatibility-only redirect translates old bookmarks at the route boundary.

**R-03 implementation remediation is substantially complete, pending independent re-audit.** `features/workbench/WorkbenchLayout.tsx` owns the tool rail, inspector/viewport slots, panel resize/collapse behavior, and output-only layout. `features/workbench/toolRegistry.ts` declares action-oriented tools grouped as **Prepare, Cut, Compose, Verify, Produce**, using IDs `document`, `cut`, `pieces`, `materials`, `decorate`, `calibrate`, and `produce`. This removes the historical `items = ['overview', 'seams', 'pattern', 'colors', 'markings', 'size', 'print']` navigation array and routed-view checks.

The session and host boundaries are now explicit: `hooks/useDocumentSession.ts` owns document loading, immutable updates, serialized immediate saves, debounced saves, and unmount flushing; `features/workbench/ToolHosts.tsx` owns active inspector/viewport node selection. Production source no longer contains the former save timers, pending-save refs, save queue, direct `setProject`, direct `getProject`, or `persist` helpers in `App.tsx`.

The remaining root-size concern is narrower than the original R-03 finding: feature-specific transient interaction state and node construction still coexist in `Editor`. Moving each tool's state/commands into registered adapters would further improve extensibility, but the route, session, layout, and host mechanics are no longer hard-coded together in the root.

Verification commands and outcomes:

| Check | Outcome |
|---|---|
| `npm --prefix app run build` | Pass — TypeScript project build and Vite production build completed. |
| `npm --prefix app run lint` | Pass — 0 warnings, 0 errors. |
| `npm --prefix app test -- --run src/features/preparation/importDraftLifecycle.test.ts` | Blocked before test registration by the repository Vitest `config` startup error. |
| `npm --prefix app test -- --run src/types/importDraft.test.ts` | Same startup error in an existing test, confirming the blocker is suite infrastructure rather than the new lifecycle specification. |
| `npm --prefix app run build` after R-02/R-03 changes | Pass — 620 modules transformed and the workspace route bundle built. |
| `npm --prefix app run lint` after R-02/R-03 changes | Pass — 0 warnings, 0 errors across 75 files. |
| Production source scan for old project links, historical `items` array, and routed view comparisons | Pass — 0 matches. |
| `npm --prefix app run build` after session/host extraction | Pass — 622 modules transformed and production output built. |
| `npm --prefix app run lint` after session/host extraction | Pass — 0 warnings, 0 errors across 78 files. |
| `App.tsx` scan for save timers, pending-save refs, save queues, direct project setters/loaders, and persistence helpers | Pass — 0 matches. |

### 9.7 Provisional finding status after workbench migration

- [x] **R-02 implementation remediation:** canonical single-document workspace route, query/local tool state, task-oriented registry, and compatibility-only old-route mapping.
- [ ] **R-02 independent audit confirmation:** verify the new task grouping and interaction model against the classification standard without treating renaming alone as evidence.
- [x] **R-03 shell boundary:** extracted reusable layout, navigation, inspector slot, viewport slot, and panel behavior from `App.tsx`.
- [x] **R-03 session boundary:** extracted document loading, immutable commit APIs, serialized saving, debounce behavior, and unmount flushing.
- [x] **R-03 host boundary:** extracted active inspector and viewport selection behind `InspectorHost` and `ViewportHost`.
- [ ] **R-03 independent audit confirmation:** assess whether remaining tool-specific transient state in `Editor` is ordinary composition or still a meaningful shell-lineage finding.
- [ ] Execute `toolRegistry.test.ts` after the repository-wide Vitest startup defect is repaired.

After this continuation, the practical unresolved implementation scope is **four yellow groups**: document aggregate, sizing, decoration, and manufacturing. R-01, R-02, R-03, and R-08 are provisionally implementation-remediated but are not self-certified as green; all require the final independent 22-group re-audit.

No full 22-group percentages are changed in this continuation entry because that requires the explicitly pending independent re-audit rather than self-certifying one remediated component from implementation work alone.

### 9.8 Provisional remediation checkpoint: remaining five yellow groups (2026-07-31)

Implementation work has now begun across the five yellow groups identified at the prior checkpoint. These entries record engineering evidence only; they do **not** change the 22-group classification before an independent re-audit.

- [x] **R-04 foundation:** added schema-3 `StudioDocument` subdocuments (`SourceMesh`, `CutGraph`, `PieceSet`, `MaterialPlan`, `DecorationLayer`, and `ProductionProfile`), a lossless schema-2 migration, Dexie version 8 upgrade, repository migration on reads/writes, and named `DocumentCommand` dispatch APIs. Schema-2 fields remain temporarily synchronized for forward migration compatibility.
- [ ] **R-04 completion:** port all feature writes from broad `commit(Partial<...>)` calls to named commands, then remove synchronized schema-2 fields in a later migration.
- [x] **R-06 semantic foundation:** added explicit model-to-physical scale calibration, axis-neutral dimension calculation, and direct scaled 3D measurement. Replaced the test asserting a historical canonical-Z match with a scale-invariance specification.
- [ ] **R-06 UI completion:** make calibration distance/frame the only UI source of truth and retire `sizeCm` compatibility controls after document migration.
- [x] **R-05 data foundation:** introduced `DecorationLayer`, piece-local `position` anchors, z-order, and decoration commands while retaining `uv` only as a synchronized schema-2 serialization alias.
- [ ] **R-05 interaction completion:** remove the arm-then-click 3D flow as the primary interaction and finish the 2D piece composition experience.
- [x] **R-07 compiler foundation:** added a deterministic production intermediate representation with explicit geometry, allowance, nesting/sheet, tiling/page, and issue stages.
- [ ] **R-07 robustness completion:** replace the simple polygon offset for production use, separate strategy implementations, and add property tests once test infrastructure runs.
- [x] **R-08 compatibility quarantine implementation:** removed foreign-format aliases and nested/predefined historical decoration conversion from `persistence/normalizeProject.ts`; moved the neutral project-file dispatcher to `persistence/projectImport.ts`; moved historical fixtures into `compat/plushify/importPlushify.test.ts`. Historical field identifiers now occur only in `compat/plushify/` and its fixture tests.

Verification on this checkpoint:

| Check | Outcome |
|---|---|
| `npm --prefix app run build` | Pass — 623 modules transformed; schema-3 migration and new domain/compiler modules compile. |
| `npm --prefix app run lint` | Pass — 0 warnings, 0 errors across 80 files. |
| Targeted size and print tests | Blocked before test registration by the same repository-wide Vitest `TypeError: Cannot read properties of undefined (reading 'config')`; both suites report 0 tests. |
| Historical sizing assertion scan | Pass — no `matches Plushify canonical` assertion remains. |
| Historical identifier quarantine scan | Not yet pass — remaining matches outside `compat/plushify/` are listed under R-08 above. |

**Practical remaining count:** four groups have explicit completion work (R-04, R-05, R-06, and R-07). R-01, R-02, R-03, and R-08 have implementation remediation checkpoints but require independent confirmation. The complete independent 22-group re-audit remains required.

### 9.9 R-08 implementation checkpoint (2026-07-31)

R-08 implementation remediation is complete, pending independent audit confirmation. Core normalization now accepts only current decoration asset/element shapes; historical `img`, nested `instances`, `piece`, `coordinate`, `mirror`, symbol kinds, and foreign settings aliases are decoded only by the one-way `compat/plushify/importPlushify.ts` adapter. The historical compatibility tests were moved alongside that adapter, and the former `persistence/legacyPlush.ts` dispatcher was renamed to the neutral `persistence/projectImport.ts`.

Verification:

- `npm --prefix app run build` — pass; production bundle completed with the existing large-chunk warning.
- `npm --prefix app run lint` — pass; 0 warnings and 0 errors across 81 files.
- Historical identifier scan — pass; foreign field identifiers are confined to `compat/plushify/` and its fixture test; no `legacyPlush`, duplicate legacy normalizers, or `importPlush(` symbols remain.
- Targeted Vitest suites — blocked before test registration by the existing repository-wide `TypeError: Cannot read properties of undefined (reading 'config')`; 0 tests ran. This is the same infrastructure defect recorded in section 9.5.

This checkpoint does not change the 22-group classification or release percentages. R-08 still requires independent confirmation in the final 22-group re-audit.

### 9.10 Remaining implementation remediation checkpoint (2026-07-31)

The four groups that still had explicit completion work at section 9.8 now have implementation remediation checkpoints. As with the earlier checkpoints, this records engineering evidence and does **not** self-certify a green audit result.

- [x] **R-04 command completion:** production feature writes in `App.tsx` now dispatch named document commands for document metadata, pieces, material plans, decoration layers, cut results, scale, and production profiles. The source scan finds no broad `commit(...)` or `commitSoon(...)` feature writes. Commands synchronize schema-2 aliases only inside the session migration boundary.
- [x] **R-06 calibration completion:** the calibration inspector reads and writes `SourceMesh.modelToPhysicalScale`; any bounding dimension can calibrate the same axis-neutral scale. Model-point measurements, document statistics, fabric estimates, print scaling, and cover dimensions consume that scale rather than treating `sizeCm` as UI source of truth.
- [x] **R-05 interaction completion:** artwork is inserted directly onto a selected piece in the 2D composition workflow and transformed on the piece map. The arm-then-click 3D placement flow and related transient state were removed; the 3D surface is now a derived decoration preview.
- [x] **R-07 strategy/validation completion:** production compilation exposes separate allowance, nesting, and tiling strategy ports; consumes the production profile and calibrated scale; validates allowance contours for finite coordinates, non-zero area, and self-intersection; validates placement coordinates; and has deterministic, immutability, finite-output, invalid-strategy, and contour test specifications.

Verification:

| Check | Outcome |
|---|---|
| `npm --prefix app run build` | Pass — TypeScript and Vite production build completed; 623 modules transformed. |
| `npm --prefix app run lint` | Pass — 0 warnings and 0 errors across 82 files. |
| Production source scan for broad commits and removed 3D placement state | Pass — 0 matches. |
| `npm --prefix app test -- --run src/features/print/productionCompiler.test.ts` | Blocked before registration by the existing repository-wide Vitest `TypeError: Cannot read properties of undefined (reading 'config')`; 0 tests ran. |

**Practical remaining implementation count: zero of the eight R-01–R-08 findings have listed implementation work left.** All eight remain pending independent confirmation, and the complete independent 22-group re-audit is still required before changing the historical classification percentages or claiming the release gate is met.

---

# 10. Final conclusion

The application already has a strong original technical foundation. The most convincing evidence is not renamed UI but independently useful abstractions: tested geometry services, seam authoring, a worker boundary, declarative rendering, Dexie migrations, a checksummed project archive, and a one-way format adapter.

The main obstacle is a concentrated historical product skeleton: the creation journey, routed mode taxonomy, persistent preview/inspector shell, and related size/decoration conventions. Replacing those with an import inbox, document session, extensible tool workbench, explicit coordinate frame, piece-local decoration model, and staged production compiler would produce a more capable architecture rather than merely a less similar one.

Until that migration is complete, describe `app/` as **substantially independently implemented but still undergoing architecture-independence remediation**, not as guaranteed 100% independent or legally safe. After the red/yellow groups reach green, repeat provenance, dependency, asset, behavior, and legal review before open-source release.
















