# Stitchform

Stitchform is a local-first pattern-preparation workbench. It converts an OBJ source mesh into a cut graph, printable pieces, material assignments, piece-local decoration, calibrated measurements, and production output.

## Local development

From the repository root:

```sh
npm --prefix app ci
npm --prefix app run dev
npm --prefix app test -- --run
npm --prefix app run build
npm --prefix app run lint
```

The app stores documents in the browser's IndexedDB database. Use a private browser profile when testing migration behavior.

## Architecture

- `src/features/preparation/` owns resumable OBJ import drafts and conversion to a document.
- `src/features/workbench/` owns the task-oriented workspace and registered tools.
- `src/types/project.ts` defines the schema-3 document subdocuments: source mesh, cut graph, piece set, material plan, decoration layer, and production profile.
- `src/geometry/` and `src/workers/` provide typed geometry operations and module-worker RPC.
- `src/persistence/` owns IndexedDB, migration, raw exchange, and checksummed Stitchform archives.
- `src/compat/plushify/` is an import-only, one-way historical adapter. Normal feature code must not depend on it.

## Terminology

**Source mesh** is the imported model and its coordinate frame. **Cut graph** is the selected set of mesh edges. **Pieces** are printable pattern regions. **Decoration** is artwork positioned in a piece-local 2D coordinate system. **Production** compiles pieces into allowance, nesting, and page-tiling output.

## Data and compatibility

Normal persistence and exchange use schema-3 only. Raw `.stitchform` exchange is format v2; ZIP `.stitchform` archives are format v4 and contain `document/schema-3.json` plus external artwork entries. Earlier schema and archive versions are import-only compatibility formats. See [`docs/FORMAT.md`](docs/FORMAT.md).

## Clean-room boundary

Do not inspect, copy, translate, de-minify, or use files under the repository-level `archive/` directory to implement features. It is retained only for controlled black-box audit evidence. Follow [`docs/CLEAN_ROOM.md`](docs/CLEAN_ROOM.md) and [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Asset and third-party notices

Shipped asset provenance is recorded in `ASSET_PROVENANCE.md`; package and other notices are in `THIRD_PARTY_NOTICES.md`.
