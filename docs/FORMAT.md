# Riverify project formats

## Normal output

- Raw project envelope (`format: "riverify-project"`): format version **2**, containing only a schema-3 stored document. Scene packages travel inline as data URLs there, so this container is bound by the 25 MB import limit; the ZIP archive below stores them as entries instead.
- ZIP archive (`format: "riverify-archive"`): format version **5**, containing `document/schema-3.json`, a manifest with checksums, external decoration artwork entries, and one `scenes/<id>.zip` entry per scene the project owns.

A schema-3 stored document includes: `sourceMesh`, `cutGraph`, `pieceSet`, `materialPlan`, `decorationLayer`, and `productionProfile`. `materialPlan` additionally carries an optional `symmetricAssignment` (missing/`true` paints a piece's whole template family; `false` paints a single piece). `materialPlan.fabrics[].fur` is an optional `{ pileLengthCm, density, structure, bendDeg, lighting? }` (`lighting` defaults to true; `false` renders the coat flat, without the baked directional shading); fur preview is the default render path (an instanced shell coat drawn wherever the model appears, at a shell quality chosen in the viewport). Scenes the project owns live in the optional `scenes` array, each entry the Blender add-on's `scene.json` + `scene.glb` zip as a `data:application/zip;base64,` URL; `sceneId` names the one the viewport shows, `null` means none, and a missing or stale id resolves to the first scene (empty array when the project has none). Decoration anchors use required piece-local `position`; schema-2 aliases such as `model`, `pattern`, `settings`, `sizeCm`, and decoration `uv` are not normal output.

## Version matrix (import-only versions accepted for compatibility)

| Container | Format version | Status | Contents |
|---|---|---|---|
| Raw envelope (`riverify-project`) | 1 | Import-only | Schema-1/2 project data (`model`, `pattern`, `colors`, `settings`, legacy `markings`). |
| Raw envelope (`riverify-project`) | 2 | **Normal output** | Schema-3 stored document. |
| Raw document (no envelope) | `schemaVersion` 1 or 2 | Import-only | Bare schema-1/2 document, accepted directly without an envelope wrapper. |
| Raw document (no envelope) | `schemaVersion` 3 | Import-only equivalent | Bare schema-3 document without an envelope; normalized like any other import. |
| ZIP archive (`riverify-archive`) | 2 | Import-only | Flat legacy JSON manifest, no per-file checksums. |
| ZIP archive (`riverify-archive`) | 3 | Import-only | Checksummed manifest, pre-schema-3 document layout. |
| ZIP archive (`riverify-archive`) | 4 | Import-only | Checksummed manifest, `document/schema-3.json`, external artwork entries (no scene entries). |
| ZIP archive (`riverify-archive`) | 5 | **Normal output** | Checksummed manifest, `document/schema-3.json`, external artwork entries, `scenes/<id>.zip` scene packages. |

`.plush` files (the legacy Plushify format) are **not** accepted: the import-only adapter was
removed and no `.plush` reader exists anywhere in `src/`. Imports are limited to the Riverify
containers in the matrix above.

## Compatibility policy

Every format/schema version below the current normal output (raw envelope v1, archive v2/v3,
bare `schemaVersion` 1/2) is accepted only by migration/import
code in `src/persistence/`. Imported documents are normalized into
schema-3 and receive a new local identity. No normal persistence/export writer emits legacy
fields or writes any of the import-only format/schema versions above.


