# Nesting and Sparrow archive

Snapshot date: 2026-11-15. This archive preserves the retired nesting lab, standalone nesting experiments, and the temporary `/pre-print` page. Production Print now uses the shared Sparrow layout in `app/src/features/print/printLayout.ts`; the lab and pre-print route are no longer shipped. The index and decisions remain in `app/docs/sparrow-adoption-plan.md`.

## Contents

| directory | files | uncompressed size |
|---|---:|---:|
| `lab/` | 23 | 261341 B (0.25 MiB) |
| `nesting/` | 131 | 8736470 B (8.33 MiB) |
| `print/` | 2 | 15366 B (0.01 MiB) |
| `docs/` | 14 | 246509 B (0.24 MiB) |
| `scratch/` | 152 | 4927265 B (4.70 MiB) |

`lab/` is the current `app/src/features/lab/` source snapshot; the promoted Sparrow implementation is intentionally not copied back into it. `nesting/` contains the standalone bench, lab, and vendored SVGnest. `print/` contains only the retired page and its test; the shared adapter and `contourNest` tier-2 fallback remain in the app (D3, §5.4). `docs/` has the archived nesting/Sparrow plans and pre-print plan/spec. `scratch/` is a selected probe subset, not the whole `_scratch/` directory.

`test_file/*.riverify` remains at the repository root because `nesting/lab/compare.ts` reads it. The wasm build output is not copied: rebuild it with `cd app && npm run wasm:sparrow`. Source pins: Sparrow rev `7f0e10f946f70a86138d3938548a13ee46464f39`, jagua-rs `0.8.3`, recorded in `app/packages/sparrow-wasm/Cargo.toml`.

## Restore

Each payload file has an exact PowerShell inverse-copy command in `MANIFEST.md`. Run the desired row's command from the repository root. It recreates missing destination directories and restores one file without overwriting unrelated paths. To restore an entire archived directory, run all commands for its rows. App routes, Vite config, and CSS were intentionally unwired in Phase F; restore those separately from version control if rolling back the retirement.
