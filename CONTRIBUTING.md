# Contributing to Riverify

## Development principles

Implementation work must be based on project requirements, independently authored designs, generic domain knowledge, and documented tests.

## Contribution requirements

- Keep normal application features on schema-3 subdocument contracts and explicit service ports.
- Keep legacy format fields and coordinate conversions inside `src/persistence/` or `src/compat/plushify/` import paths.
- Add focused tests for behavior changes, including invariant and adverse-input tests for geometry.
- Run `npm --prefix app test -- --run`, `npm --prefix app run build`, and `npm --prefix app run lint` before review.
- Record the source, license, and intended use of any new dependency, font, image, model, or other binary asset in the relevant notice/provenance file.

## Review expectations

Reviewers should reject changes that introduce broad document mutation APIs, undocumented persistence changes, or unlicensed assets/dependencies.
