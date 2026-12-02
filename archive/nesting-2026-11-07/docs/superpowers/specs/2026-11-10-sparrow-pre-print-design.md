# Sparrow Pre-Print Design

Status: approved direction; awaiting spec review

## Goal

Add a temporary `/pre-print` workspace for validating Sparrow-based print layouts before changing
production Print. The route was test-only; **the "not archived" boundary below was superseded 2026-11-15** —
`/pre-print` is now retired into `archive/nesting-2026-11-07/` after its Sparrow layout lands in
workspace Print (see `sparrow-adoption-plan.md` §5.2–5.3, §5.7, decision D6).

## Source selection

Reuse the document-source behavior from `/lab2`: in development, list each `.riverify` fixture served
from `test_file/`; also list saved browser projects. Select one document at a time. Saved projects
offer an **Open project** link. Do not add an all-fixtures batch mode to `/pre-print`; `/lab2` keeps
that comparison workflow.

Only sources with a complete production document can be previewed. Show a useful empty/error state
when a selected fixture or saved project has no usable pattern or production settings.

## Print behavior

Reuse the existing Print workspace's preview and rendering UI where practical. `/pre-print` must
produce its page layouts using Sparrow, not the production shelf-pack path. Preserve the existing
production route and behavior unchanged.

Expose temporary controls for:

- paper size;
- pattern seam allowance;
- page margin;
- overlap between tiles.

These values are local to the current `/pre-print` session. Do not call the project's profile-save
callback or persist the overrides into the selected project. Defaults may initialize from the
project's saved print settings, but changing a control only changes the pre-print layout.

## Boundaries

- Keep app-specific project loading, test controls, and route integration in app source.
- Keep WASM bindings, binary, worker, and Rust bridge in `app/packages/sparrow-wasm`.
- Do not archive `/pre-print` or its implementation.
- Do not modify the production Print route, project persistence schema, or normal print settings.

## Verification

- Route tests cover `/pre-print` rendering, fixture/saved-project selection, invalid source handling,
  and navigation back to the app.
- Print-layout tests prove the four overrides affect only the test layout and do not mutate the
  source project's `productionProfile`.
- A Sparrow integration test proves the pre-print page path invokes Sparrow and reports solver
  failures without silently presenting an unrelated production layout.
- Run focused tests, lint, TypeScript check, and production build where the environment permits.

## Open implementation detail

Prefer extracting shared print UI/layout pieces only where necessary. Avoid forking the full
`PrintStudio` implementation if a small configuration seam can serve both production and pre-print
without changing production behavior.