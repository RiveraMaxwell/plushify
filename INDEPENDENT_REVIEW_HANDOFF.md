# Independent re-audit handoff

## Repository status

This supplied workspace has no `.git` metadata, so it cannot provide the required immutable commit/tag or clean-working-tree proof. Place the project in its authoritative Git repository, commit the reviewed changes, and provide the resulting commit SHA/tag before asking for re-audit.

## Automated evidence refreshed on 2026-08-01

- Dashboard project-card summaries now count representative pieces from the canonical
  `project.pieceSet.pieces` subdocument; they do not read the legacy `pattern` alias.
- `npm --prefix app test -- --run`: pass — **36 test files, 111 tests**.
- `npm --prefix app run build`: pass — Vite 8.1.5 completes; the existing large-bundle
  warning remains (main JS 1,548.26 kB / 443.00 kB gzip).
- `npm --prefix app run lint`: pass — **0 warnings, 0 errors** across 101 files.
- Archive-exclusion scan: 0 `archive/` references in `app/src` and `app/dist`.
- Historical-identifier quarantine scan: 0 `linkedWith`, `patternCoordinates`,
  `seamInfo`, or `legacyPlush` references outside `compat/plushify/`.
- Canonical schema-output scan: 13 persistence implementation references to
  `toStoredDocument`, raw format v2, or archive `document/schema-3.json`.

Re-run all commands after any further source change and attach their complete logs.

## Current internal limitations to review

- The workbench has dedicated render modules for all seven tools. Calibration, Pieces, and
  Cut transient state now live in dedicated controllers; their feature viewport composition
  lives in dedicated tool adapters. `App.tsx:Editor` now uses tool-keyed host nodes instead
  of the former long conditional tree, but still directly assembles adapter props and owns
  generic document rename/export UI state. Review this against the shell-only requirement.
- Broad `PlushProject` compatibility projections remain throughout feature code. The only
  remaining `settings.sizeCm` reads are the legacy migration adapter and the documented
  schema-2 fallback in `features/print/printLayout.ts`; do not classify this as a fully
  complete schema-3 or sizing migration.
- Production allowance now uses `clipper-lib` 6.4.2 (BSL-1.0), documented in
  `THIRD_PARTY_NOTICES.md` and `docs/PRODUCTION_GEOMETRY_POLICY.md`.

## Required browser evidence (independent operator)

At the fixed commit, capture screenshots or a recording showing:

1. Draft creation before analysis, non-linear preparation, retry/resume, and conversion to Cut.
2. Task-oriented navigation plus old-route redirect behavior.
3. 2D decoration placement/editing and derived 3D preview.
4. Coordinate-frame/scale calibration affecting measurements and production output.
5. Invalid production-contour reporting.

### Provisional operator validation — 2026-08-01

The local operator reported all five workflows above as passing against the development
server. No screenshots, recording, fixed revision, or independent observer evidence was
provided in this workspace. Treat this as a confirmation that the flows were exercised,
not as a final independent-evidence substitute; collect the captures above before re-audit.

## Fixed-revision operator procedure

After placing this directory in its authoritative Git repository, run:

```powershell
git status --short
npm --prefix app test -- --run
npm --prefix app run lint
npm --prefix app run build
git add -A
git commit -m "chore: independence remediation candidate"
git tag -a independence-rc-1 -m "Independent re-audit candidate"
git status --short
git rev-parse HEAD
```

Only proceed if both `git status --short` calls are empty after the commit/tag.
Start the candidate with `npm --prefix app run dev -- --host 127.0.0.1`, capture
the browser evidence above against the returned local URL, and include the
commit SHA, tag, captures, and complete command logs in the reviewer packet.

## Reviewer request

Provide `INDEPENDENCE_REMEDIATION_CHECKLIST.md`, `INDEPENDENCE_REAUDIT_2026-07-31.md`, this handoff, the `app/docs/` records, scan logs, and browser evidence. Require a new source-and-behavior review of **all 22 groups**, with updated green/yellow/red totals, risk score, and release recommendation. Do not present this handoff as an independent classification.