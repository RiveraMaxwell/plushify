# Stitchform project formats

## Normal output

- Raw project envelope (`format: "stitchform-project"`): format version **2**, containing only a schema-3 stored document.
- ZIP archive (`format: "stitchform-archive"`): format version **4**, containing `document/schema-3.json`, a manifest with checksums, and external decoration artwork entries.

A schema-3 stored document includes: `sourceMesh`, `cutGraph`, `pieceSet`, `materialPlan`, `decorationLayer`, and `productionProfile`. Decoration anchors use required piece-local `position`; schema-2 aliases such as `model`, `pattern`, `settings`, `sizeCm`, and decoration `uv` are not normal output.

## Version matrix (import-only versions accepted for compatibility)

| Container | Format version | Status | Contents |
|---|---|---|---|
| Raw envelope (`stitchform-project`) | 1 | Import-only | Schema-1/2 project data (`model`, `pattern`, `colors`, `settings`, legacy `markings`). |
| Raw envelope (`stitchform-project`) | 2 | **Normal output** | Schema-3 stored document. |
| Raw document (no envelope) | `schemaVersion` 1 or 2 | Import-only | Bare schema-1/2 document, accepted directly without an envelope wrapper. |
| Raw document (no envelope) | `schemaVersion` 3 | Import-only equivalent | Bare schema-3 document without an envelope; normalized like any other import. |
| ZIP archive (`stitchform-archive`) | 2 | Import-only | Flat legacy JSON manifest, no per-file checksums. |
| ZIP archive (`stitchform-archive`) | 3 | Import-only | Checksummed manifest, pre-schema-3 document layout. |
| ZIP archive (`stitchform-archive`) | 4 | **Normal output** | Checksummed manifest, `document/schema-3.json`, external artwork entries. |

`.plush` files (Plushify) are a distinct, separate legacy format handled entirely by the
one-way `src/compat/plushify/importPlushify.ts` adapter; they carry no `format`/`formatVersion`
field of their own and are only ever imported, never produced.

## Compatibility policy

Every format/schema version below the current normal output (raw envelope v1, archive v2/v3,
bare `schemaVersion` 1/2, and Plushify `.plush` files) is accepted only by migration/import
code in `src/persistence/` and `src/compat/plushify/`. Imported documents are normalized into
schema-3 and receive a new local identity. No normal persistence/export writer emits legacy
fields or writes any of the import-only format/schema versions above.


