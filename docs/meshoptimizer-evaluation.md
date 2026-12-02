# meshoptimizer in Riverify — feasibility deep dive

Status: evaluation; the decode-only step from §5 is implemented (scene loader wiring + dependency + notices)
Date: 2026-10-17
Question: can `meshoptimizer` (and the GLB/gltfpack pipeline around it) be added to `/app` without breaking the document, import/export, edge data, or scene IO?

Short answer: **the plush mesh is the document, not an asset.** Every meshoptimizer operation that changes faces, vertices, or their order invalidates data that schema-3 persists by *position*. Measured on the shipped sample, simplification destroys 52% of the cut graph **silently**. For scenes the answer inverted: meshopt *decoding* is wired up (foreign compressed GLBs now load), but compressing our own scenes is a loss — deflate already beats it 2.6× on the shipped asset.

---

## 1. What /app actually is

Riverify is a local-first pattern workbench. An OBJ source mesh becomes a cut graph, printable pieces, materials, piece-local decoration and production output (`app/README.md:3`). The document is one aggregate of six subdocuments (`app/docs/ADR-002-document-model.md`):

`sourceMesh` · `cutGraph` · `pieceSet` · `materialPlan` · `decorationLayer` · `productionProfile`

### 1.1 Identity is positional, not stable

This is the property that decides everything below.

| Thing | How it is identified | Where |
|---|---|---|
| Face | array position in `model.faces` | `app/src/types/project.ts:4` |
| Piece membership | `piece.faceIds: number[]` (positions) | `app/src/types/project.ts:21` |
| Piece template family | `piece.templateId` = another piece's **id** | `app/src/types/project.ts:13` |
| Seam / cut | `"min:max"` **vertex-index** string | `app/src/types/project.ts:284` |
| Cut graph | sorted list of those strings | `app/src/types/project.ts:288` |
| Knife-spliced geometry | appended vertices/faces, append-only | `app/src/geometry/knifeCut.ts:19` |
| Rendered pixels → document | `model.faces[Math.floor(event.faceIndex)]` | `app/src/App.tsx:191` |

There is no face id, no vertex id, no topology generation counter anywhere in schema-3. Reordering or removing a face does not *break* a reference — it silently *repoints* it.

### 1.2 The importer derives everything from UVs

`processObj` (`app/src/geometry/obj.ts:45`) is a hand-written OBJ reader — **three's `OBJLoader` is never used**, and no OBJ exporter is used either (`OBJExporter` appears nowhere). It:

1. normalizes vertices to a max-extent of 1 (`obj.ts:184`);
2. groups faces into pieces by **UV-index islands** (`obj.ts:210`);
3. marks seam edges per face by "this UV edge is used by exactly one face" (`obj.ts:241`);
4. classifies congruent pieces by topology + edge lengths (`pieceEquivalence.ts:17`).

So a "seam" in this app is a *UV* concept, and the cut graph is the vertex-edge-key translation of it. The sample mesh is already vertex-welded (40,870 edges, only **8** boundary edges) — the seams live entirely in UV space.

### 1.3 The renderer is a triangle soup on purpose

`App.tsx:121` builds `model.faces.flatMap(face => face.vertices…)` — a **non-indexed** position buffer (27,244 faces → 81,732 corners), flat per-face colours, `meshBasicMaterial`, unlit (`App.tsx:196`). Picking, knife cuts, seam paths and decoration placement all read `event.faceIndex` as a direct index into `model.faces`.

### 1.4 Precision is a first-class requirement

- `modelToPhysicalScale` is the **sole** model→cm scale (`app/docs/ADR-003-coordinate-scale.md`).
- Production allowance is 6 mm (`productionCompiler.ts:29`); nesting must hold a **0.5 cm** audited gap (`app/docs/nesting-lab-plan.md:56`).
- Clipper runs at **1,000,000 integer units per cm** (`app/docs/PRODUCTION_GEOMETRY_POLICY.md:9`).
- Piece equivalence uses a tolerance of **bbox diagonal × 1e-6** (`pieceEquivalence.ts:18`) and bins edge lengths with `Math.round(length / tolerance)` (`pieceEquivalence.ts:82`).

### 1.5 Where GLB already exists (and where it does not)

GLB is **not** the plush format and there is no plush exporter:

- Backdrop scenes: `scene.glb` + `scene.json` inside a zip (`scenePackage.ts:67`), stored as a base64 data URL (`projectScenes.ts:12`), or as a `scenes/<id>.zip` archive entry (`riverifyArchive.ts:36`).
- Human reference: `public/models/human.glb` via drei's `useGLTF` (`HumanReference.tsx:8`).
- Scene loading uses the **raw** three loader with a meshopt decoder set: `useLoader(GLTFLoader, url, configureSceneLoader)` (`SceneModel.tsx:24`, §5).
- Test fixtures use `GLTFExporter` (`SceneModel.test.ts:16`) — tests only.

### 1.6 Geometry runs in a synchronous worker

`processModel.ts:7` posts `{type:'obj'|'seams'}` to a module worker whose handler is fully synchronous (`geometry.worker.ts`), with a test-mode path that calls the pure functions directly (`processModel.ts:8`). Any async WASM init changes that contract.

---

## 2. What meshoptimizer actually is, here and now

| Fact | Evidence |
|---|---|
| `meshoptimizer@1.1.1` (MIT, Arseny Kapoulkine) is in `app/node_modules` | `app/package-lock.json` |
| It reached `node_modules` first as a **devDependency** pull of `@types/three`, which still wants `~1.1.1` | `app/node_modules/@types/three/package.json` |
| It is **declared** in `app/package.json` now that the scene loader imports its decoder | `app/package.json` |
| Exports: `encoder`, `decoder`, `simplifier`, `clusterizer` | `app/node_modules/meshoptimizer/package.json` |
| WASM is embedded as a custom-encoded string inside the JS — **no separate `.wasm` fetch**, but init is async (`ready` promise) | `meshopt_encoder.js`, `meshopt_simplifier.js` |
| three 0.185's GLTFLoader **does** support `EXT_meshopt_compression` + `setMeshoptDecoder` | `node_modules/three/examples/jsm/loaders/GLTFLoader.js` |
| drei's `useGLTF` already wires `MeshoptDecoder` by default | `node_modules/@react-three/drei/core/Gltf.js:21` |
| three-stdlib vendors **its own** `MeshoptDecoder.js` copy | `node_modules/three-stdlib/libs/MeshoptDecoder.js` |

Two consequences:

1. **"meshoptimizer is GLB-based" is half true.** The library itself is format-agnostic — it works on raw typed arrays and knows nothing about OBJ *or* GLB. Only the *glTF extension path* (`EXT_meshopt_compression`, `KHR_mesh_quantization`) is file-format-bound. So there is no bridge to build for the plush; you would call the encoder manually on the document's arrays, which is exactly where the breakage starts.
2. **The place the app consumes a meshopt-compressed file is the scene GLB** — which is now wired (§5). The inconsistency to know about: scenes go through the raw three loader while `HumanReference.tsx` goes through drei's `useGLTF`, which wires its own `MeshoptDecoder` copy. Both can read a compressed file today, but they are two loaders and two decoders for two kinds of GLB.

---

## 3. Measurements

Probe: `_scratch/meshopt-probe.mjs` (`node _scratch/meshopt-probe.mjs`). It reimplements the app's rules (UV islands, UV-derived seam masks, `meshEdgeKey`, boundary-as-seam) and **reproduces the app parser's own numbers exactly**, so the numbers below describe the real document:

| App parser (`processObj`) | Probe |
|---|---|
| 13,627 vertices, 15,246 UVs, 27,244 faces, 42 islands, 40,870 edges, 8 boundary edges, 1,588 cut-graph edges, 3,072 faces with a seam mask | identical |

### 3.1 Vertex cache / vertex fetch optimization — a measured no-op

`MeshoptEncoder.reorderMesh` on the buffer the app renders:

- indices: 81,732
- indices changed: **0**

Because each index appears exactly once in a triangle soup, there is no reuse to optimise. Vertex-cache optimization requires an indexed mesh; the app's render path is deliberately not one, and 27k unlit triangles need no help anyway.

### 3.2 Welding (`generatePositionRemap`)

- 13,627 vertices → 13,627 (0 merged)
- boundary edges 8 → 8

This sample is already welded, so welding is harmless *here*. It is still a latent hazard in general: `rebuildFromSeams` treats one-use edges as seams (`seams.ts:32`), so on a Blender export with split vertices, a position weld would close a boundary and delete a seam. Mesh-dependent, so it cannot be blanket-approved.

### 3.3 Simplification to 60% — the dangerous one

`MeshoptSimplifier.simplify(..., ['LockBorder'])`:

| Metric | Value |
|---|---|
| triangles | 27,244 → 16,346 |
| reported error | 3.11e-4 |
| cut-graph edges resolvable after | 765 / 1,588 |
| **cut-graph edges silently dropped** | **823 (52%)** |

The document's rebuild path does not defend itself:

```ts
// app/src/geometry/seams.ts:31
const seams = new Set([...requested].filter((key) => edgeUses.has(key)))
```

Unresolvable edges are filtered out and the rebuild returns success. No error, no diagnostic, no warning — the user gets a different pattern with no indication that half their cuts were discarded. `validateProject` (`projectImport.ts:74`) only range-checks indices; it cannot detect a *repointed* reference. That is the "break the app completely" case, and it is silent rather than loud.

Simplification also cannot carry UVs (`simplify` takes positions only; `simplifyWithAttributes` can weight UVs but is still lossy), and pieces are defined *by* UV islands — so `pieceSet` and the cut graph both become meaningless at the same moment.

### 3.4 Quantization — harmless to millimetres, fatal to the app's own tolerance

16-bit quantization at a 50 cm plush scale (26.47 cm per model unit, UV→model scale 2.538):

| Metric | Value |
|---|---|
| position max error | 0.00382 mm |
| UV max error | 0.00513 mm |
| production allowance for comparison | 6 mm |
| nesting gap for comparison | 5 mm |

So quantization is ~1,500× finer than the production tolerances — **it would not hurt measurements**. But it destroys the topology comparison:

| Metric | Value |
|---|---|
| equivalence tolerance (bbox diagonal × 1e-6) | 2.2926e-6 |
| 16-bit quantization step | 1.5259e-5 (**6.7× the tolerance**) |
| vertex signatures changed by a Float32 round trip (control) | 0 / 13,627 |
| **vertex signatures changed by 16-bit quantization** | **13,627 / 13,627** |

`findEquivalentPieces` bins edge lengths by that tolerance (`pieceEquivalence.ts:81`). Every vertex's binning signature changes after quantization, so `templateId` families and `mirrored` flags become unreliable — again silently, and it changes `pieceCopyPlan`, pattern sheet counts and yard estimates.

---

## 4. Breakage catalogue

| # | What breaks | Mechanism | Loud or silent |
|---|---|---|---|
| B1 | All picking (knife, seam path, decoration placement, piece selection) | `event.faceIndex` indexes `model.faces` directly (`App.tsx:191`) | Silent mispick |
| B2 | `cutGraph` | vertex-index edge keys; 52% dropped after simplify | **Silent** (`seams.ts:31`) |
| B3 | `pieceSet` | faceIds are positions; pieces derive from UV islands that simplification deletes | Silent |
| B4 | `decorationLayer` | anchors are piece-local 2D + re-bound by searching faces (`seams.ts:187`); works only while pieces and UVs keep meaning | Silent drift |
| B5 | Piece families / mirrored flags / copy counts | tolerance 6.7× finer than a quantization step | Silent |
| B6 | Persistence | schema-3 has no topology identity; every import version in the matrix would need a new row (`docs/FORMAT.md:12`) | Structural |
| B7 | Determinism guarantees | face order feeds OBJ export (`objExport.ts:9`), SVG page order, and the nesting lab's determinism gate (`nesting-lab-plan.md:60`) | Silent diff noise |
| B8 | Seam definition on split-vertex meshes | boundary edges become seams (`seams.ts:32`); a weld closes them | Silent, mesh-dependent |
| B9 | Worker + test contract | WASM init is async; the worker RPC is synchronous (`processModel.ts:11`, `geometry.worker.ts`) | Loud (breaks) |
| B10 | Contribution rules | new dependency must be declared + recorded (`CONTRIBUTING.md:13`, `THIRD_PARTY_NOTICES.md`) | Process |

---

## 5. Scene GLB path — measured, then decided

Probe: `_scratch/scene-compression-probe.mjs` (encodes the real `bed.zip` geometry with the npm encoder and compares it against the zip path the app already has).

| bed.zip, as shipped | Bytes |
|---|---|
| `scene.glb` raw | 971,276 |
| `scene.glb` deflated (`zlib`) | 227,277 |
| the zip entry itself | **221,990** (4.37× on the GLB) |
| geometry only, raw | 946,454 (positions 323,688 · normals 323,688 · UVs 215,792 · indices 83,286) |
| geometry only, meshopt | 537,175 (**1.76×**) |
| GLB if its geometry were meshopt-compressed | ~580,895 (**1.67×**, and meshopt output does not deflate again) |
| one scene in a `.riverify` today, base64 of the zip | ~296 KB |
| same scene as a meshopt GLB, base64 | ~775 KB |

Per attribute: positions 1.96×, UVs 3.17×, indices 1.59×, **normals 1.29×** — normals are why the aggregate is poor, and a real export-time optimizer would quantize them, which is its own quality decision.

**Decision: do not compress our own scenes.** The deflate/zip path the archive and the data URL already use beats meshopt on this asset by 2.6×, and meshopt data does not compress again on top.

**Implemented: decode only.** `configureSceneLoader` in `SceneModel.tsx` sets the official decoder on the scene loader, so a package whose `scene.glb` carries `EXT_meshopt_compression` loads instead of failing inside three. That is the whole change — no encoder, no build step, no add-on change, nothing in the document touched, and the dependency is declared and recorded in `THIRD_PARTY_NOTICES.md`.

**Proven with a real compressed file.** `app/src/features/preview/fixtures/meshopt-box.glb` (2 KB) is a box exported through three's exporter and then run through `npx gltf-transform meshopt`, so every `bufferView` carries `EXT_meshopt_compression` and the file lists it, plus `KHR_mesh_quantization`, as *required*. Two tests in `SceneModel.test.ts` use it: the configured loader parses it and yields the box's 24 vertices with the authored marker name intact, and the same bytes through an unconfigured loader fail with `setMeshoptDecoder must be called before loading compressed files`. The second one is what keeps the first honest — it fails if the fixture ever stops being compressed. Regenerate with:

```bash
# the source box GLB comes from three's GLTFExporter (binary: true) — 2 KB, plain glTF
npx gltf-transform meshopt meshopt-source.glb app/src/features/preview/fixtures/meshopt-box.glb
```

### 5.1 The rest, unchanged

**A. A future GLB export of the model (a feature that does not exist yet).** The honest long-term fit: an exported GLB is a *copy*, not the document, so quantization, simplification and compression are all legitimate there — and that is where an encoder would finally be exercised for real. Build it when the feature exists.

**B. Indexed/deduped render geometry.** Technically fine (build an index buffer + a face-order map and change picking to map through it), but it costs an indirection to save memory where there is no measured problem: 27k unlit triangles.

**C. Not the `.riverify` payload.** The raw envelope is JSON; the archive is a ZIP built with `fflate` (`riverifyArchive.ts:1`). meshoptimizer compresses mesh buffers, not JSON — deflate already does this job, and the 25 MB cap (`projectImport.ts:7`) is not being hit.

**D. Not `clusterize` / meshlets.** No LOD, no culling problem, no ray tracing.

---

## 6. If it were done anyway, the only survivable shape

1. **Never mutate the document.** Build a derived, non-persisted artifact: `displayMesh` plus `renderFaceOrder: Int32Array` (render triangle → document face) and a vertex map. Change picking to `renderFaceOrder[event.faceIndex]`, and add one test asserting the mapping survives optimisation. This makes *reordering* safe and changes nothing about the schema.
2. **Document-level ops (simplify / quantize / weld) need schema-4**: persistent face ids and vertex ids written alongside the arrays, a topology-generation check on import, and an explicit "topology changed → rebuild" flow that reports what it dropped instead of filtering quietly (`seams.ts:31`).
3. **Route it through the existing diagnostics channel.** The importer already returns `ImportDiagnostics` (`obj.ts:28`) and turns findings into `issueIds` (`importDraftLifecycle.ts:12`) — that is where "your cuts were dropped" belongs.

Cost of that shape: a schema version, a migration, persistent identity arrays, a picking indirection, and a re-derivation of pieces/cut graph/decoration on every change. Benefit today: none measured.

---

## 7. Recommendation

| Use case | Verdict |
|---|---|
| Optimize the plush mesh (reorder / weld / simplify / quantize) | **No** — no measured win, silent document corruption |
| Compress the plush for storage or transfer | **No** — JSON + ZIP already cover it; meshopt cannot compress JSON |
| Decode meshopt-compressed scene GLBs | **Done** — `configureSceneLoader` in `SceneModel.tsx`; other tooling can now hand us a compressed scene |
| Compress our own scene GLBs | **No** — deflate/zip beats meshopt 2.6× on the shipped scene (§5) |
| GLB export of the model (future feature) | **Yes** — the right home for quantization + compression |

Re-evaluate when one of these becomes true: a plush mesh exceeds roughly 200k triangles, scene packages approach the 25 MB raw limit, or a GLB export becomes a product requirement.

---

## 8. Reproduce

```sh
node _scratch/meshopt-probe.mjs                  # app's rules + meshoptimizer, against public/samples/sample-plush.obj
npm --prefix app test -- --run src/geometry/obj.test.ts src/geometry/objExport.test.ts   # baseline: 17 tests pass
```

The probe prints every number in §3 and changes nothing in the app — it is a measuring instrument, not a change.


