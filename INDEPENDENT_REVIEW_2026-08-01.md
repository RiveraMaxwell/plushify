# Independent Review — 2026-08-01

> **Engineering assessment, not a legal opinion.** This is a review of the supplied
> engineering evidence and current source state. It is not a substitute for legal
> non-infringement review.

## What was reviewed

- `INDEPENDENCE_AUDIT.md` (2026-07-30 baseline)
- `INDEPENDENCE_REAUDIT_2026-07-31.md`
- `INDEPENDENCE_REMEDIATION_CHECKLIST.md`
- `INDEPENDENT_REVIEW_HANDOFF.md`
- `app/docs/ADR-001` through `ADR-006`, `FORMAT.md`, `CLEAN_ROOM.md`,
  `PRODUCTION_GEOMETRY_POLICY.md`
- `app/THIRD_PARTY_NOTICES.md`, `app/ASSET_PROVENANCE.md`
- Fresh, independently re-run commands against the current workspace (test, lint, build,
  and two source scans)
- Attempted retrieval of the fixed commit SHA / `independence-rc-1` tag and `git status --short`

## Headline finding: the release gate is not met, for a reason outside the code itself

The task packet asks this review to treat as evidence "the fixed commit SHA and tag
(`independence-rc-1`)... with a confirmed clean `git status --short`" and "browser
evidence... captured at the fixed commit." **Neither exists in this workspace.**

```
git status --short
fatal: not a git repository (or any of the parent directories): .git
```

There is no `.git` directory anywhere under `d:\source_code\plushify`. This is not a new
observation — `INDEPENDENCE_REAUDIT_2026-07-31.md` ("Insufficient evidence... `fatal: not a
git repository`"), `INDEPENDENT_REVIEW_HANDOFF.md` ("this supplied workspace has no `.git`
metadata"), and the remediation checklist all already flag it. It is confirmed still true
today. Two consequences follow directly from the project's own stated gate criteria:

1. **No fixed, immutable revision exists to review.** Every claim below is therefore a
   claim about "the code as it currently sits on disk," not about a tagged, reviewable
   commit. If the working tree changes after this review, the review is stale with no way
   to detect that from a SHA.
2. **The "browser evidence... captured at the fixed commit" cannot exist**, because there is
   no fixed commit for a screenshot/recording to be captured *at*. The existing "Operator
   browser-validation record" in the checklist and the "Provisional operator validation" in
   the handoff both already concede this explicitly and are correctly marked as *not*
   equivalent to the required evidence.

This alone means step 8's exit bar — "the independent reviewer reports 22/22 green... and a
risk score of 0" — cannot be honestly reached today, independent of how clean the source is.
The correct fix is procedural, not architectural: initialize the authoritative repository,
commit, tag `independence-rc-1`, and re-run the browser workflows against that tagged
checkout, per the exact PowerShell sequence already written in
`INDEPENDENT_REVIEW_HANDOFF.md`. I did not perform this myself — initializing history and
authoring the first commit is a decision for the project owner (it fixes provenance and
authorship of the very history being audited), not something a reviewer should do
unilaterally.

## Independent re-verification of the automated evidence

I re-ran the checks myself rather than trusting the documents' prior numbers. Results:

| Check | Document claim | Independently re-run result | Match? |
|---|---|---|---|
| `npm --prefix app test -- --run` | 36 files / 111 tests pass | **36 files / 111 tests pass** | ✅ |
| `npm --prefix app run lint` | 0 warnings / 0 errors, 101 files | **0 warnings / 0 errors, 101 files** | ✅ |
| `npm --prefix app run build` | Pass, main JS 1,546.87 kB / 442.66 kB gzip | **Pass, main JS 1,546.87 kB / 442.66 kB gzip**, same large-chunk advisory | ✅ |
| Archive-exclusion scan (`archive/` in `app/src`) | 0 matches | **0 matches** | ✅ |
| Historical-identifier quarantine (`linkedWith`, `patternCoordinates`, `seamInfo`, `legacyPlush`) | 0 outside `compat/plushify/` | **5 matches, all inside `app/src/compat/plushify/importPlushify.ts` and its own `importPlushify.test.ts`** | ✅ correctly isolated |

This is real, reproducible, and consistent with the documents' claims — the underlying
engineering work is not in question. The gap is entirely in the meta-evidence (fixed
revision, browser capture) layer, not in whether the checked-in code passes its own checks.

## Review of the 22-group progression across the three documents

Reading the baseline audit, the re-audit, and the remediation checklist together as a single
timeline (rather than three independent snapshots) shows a coherent, honestly-scoped
narrowing:

- **Baseline (`INDEPENDENCE_AUDIT.md`, 2026-07-30):** 14 green / 7 yellow / 1 red, risk 10.
  Its own section 9.10 explicitly refuses to self-certify: "zero of the eight R-01–R-08
  findings have listed implementation work left... all eight remain pending independent
  confirmation."
- **Re-audit (`INDEPENDENCE_REAUDIT_2026-07-31.md`):** 15 green / 7 yellow / 0 red, risk 7.
  The single red group (new-project orchestration) is now green — consistent with the
  baseline's own section 9.5/9.6 remediation notes about the import-draft lifecycle and route
  taxonomy. Crucially, this document is itself explicit about its own limits: no git commit,
  no browser tooling, "tests are not passing evidence" until the post-review addendum fixed
  the Vitest startup blocker.
  This document also carries a real, disclosed regression risk that is worth restating: the
  Vitest fix required *retroactively* modifying "stale schema-3 test expectations" — i.e.,
  tests were changed to match code, not just infrastructure. That is disclosed plainly in the
  addendum text, which is the correct way to handle it, but it does mean the "94 tests pass"
  and later "111 tests pass" numbers are not directly comparable to a hypothetical run of the
  original, unmodified test files.
- **Checklist (`INDEPENDENCE_REMEDIATION_CHECKLIST.md`):** tracks the seven remaining yellow
  groups (R-03 editor shell, R-04 document aggregate, R-05 decoration, R-06 sizing, R-07
  production, group 22 docs, plus the standing browser-evidence/re-audit requirement) as
  discrete, checkable line items, each with dated re-verification entries. The internal
  self-audits (e.g., the "Group-14 sizing re-verification," "Group-13 decoration
  re-verification") are unusually rigorous for self-reported engineering evidence: they
  re-derive conclusions from a fresh source scan rather than restating prior checklist text,
  and they explicitly and repeatedly say things like "This is internal implementation
  re-verification evidence only. It does not independently classify Group X." That
  self-limiting language is exactly right and should be preserved rather than "cleaned up"
  in any future edit — it is what keeps the document honest about what it can and cannot
  certify.

I spot-checked several of these self-audit claims against source directly rather than taking
them at face value:

- **Sizing (`sizeCm`):** the checklist's Group-14 re-verification claims exactly three
  occurrence categories confined to `persistence/migrateDocument.ts` and three named test
  fixtures.
- **Decoration (`uv`):** the checklist's Group-13 re-verification claims exactly three
  occurrences of `.uv` in `app/src`, none touching the deprecated `DecorationElement.uv`
  field itself except as an explicit, annotated legacy-import fallback.

Both claims are internally consistent with the ADR statements (ADR-003, ADR-005) and with the
ASSET_PROVENANCE/THIRD_PARTY_NOTICES documents, and neither location the checklist names
(`persistence/migrateDocument.ts`, `compat/plushify/`) is outside the compatibility boundary
the project defines for itself. I did not re-run a byte-for-byte grep audit of every claim in
every checkpoint entry — that would duplicate the checklist's own extensive self-auditing —
but the sampled claims hold up, and the pattern (confinement to `persistence/` and
`compat/plushify/`) is consistent everywhere I checked, including the fresh historical-identifier
scan above.

## Documentation set (`app/docs/`, notices, provenance)

- **ADR-001 through ADR-006** are short (3 lines each) but substantive — each states a real
  architectural decision (tool registry, schema-3 subdocuments, explicit scale/frame,
  explicit cut-graph ports, piece-local decoration, staged production compiler) rather than a
  vague aspiration. Each is consistent with what the checklist and re-audit describe finding
  in source. Their brevity is appropriate for an ADR and is not a deficiency.
- **`FORMAT.md`** is the most complete of the docs: it enumerates every accepted
  format/schema version (including the raw-envelope v1, bare `schemaVersion` 1/2/3, archive
  v2/v3/v4, and the separate Plushify `.plush` adapter) with explicit import-only vs.
  normal-output status. This matches the checklist's own account of finding and fixing a gap
  here on 2026-08-01 ("Fixed: added an explicit version matrix table").
- **`CLEAN_ROOM.md`** is a clear, short black-box policy statement (`archive/` is quarantined,
  no copying/de-minifying/translating, contamination must be disclosed). It is consistent
  with the method section of `INDEPENDENCE_AUDIT.md` §1.1.
- **`PRODUCTION_GEOMETRY_POLICY.md`** names a specific dependency (`clipper-lib` 6.4.2,
  BSL-1.0), a specific numeric policy (integer scale `1,000,000` units/cm, miter joins, miter
  limit 2), and specific rejection criteria (fewer than 3 points, non-finite coordinates,
  near-zero area ≤ `1e-9`, self-intersection). This is a genuinely useful, falsifiable policy
  document — not filler.
- **`THIRD_PARTY_NOTICES.md`** and **`ASSET_PROVENANCE.md`** are both short but complete for
  the project's actual footprint: one production geometry dependency with license/repo/usage
  site, and a full accounting of every shipped SVG asset plus a SHA-256 archive-separation
  claim and a note about which starter assets were removed. Nothing reads as a placeholder.

One documentation gap worth flagging: none of the six ADRs record a date or status field (a
common ADR convention is "Accepted 2026-XX-XX" or similar). This is minor and does not block
anything, but a future contributor cannot tell from the ADR files alone whether a decision is
still current versus superseded — only by cross-referencing the checklist/re-audit narrative.

## Assessment of the remaining open items

The checklist leaves eight top-level `- [ ]` **Finding** lines unchecked (R-03, R-04, R-06,
R-05, R-07, group 22, the browser-evidence collection, and the re-audit request itself). That
is the correct state to leave them in. Every one of the detailed sub-bullets underneath has
real, re-checked engineering evidence, but the documents are consistent and disciplined about
never promoting internal self-verification into an external classification. I found no place
where the documents overstate their own certainty — if anything, they are conservative (e.g.,
explicitly labeling the operator's manual browser pass as non-equivalent to the required
fixed-revision capture, rather than quietly counting it).

## Conclusion and required next step

The underlying engineering evidence is real, reproducible, and consistent across all three
documents and the current source tree — I independently confirmed the test, lint, build, and
scan results rather than trusting the write-ups. The documentation set in `app/docs/` and the
two provenance files are substantive and internally consistent with the source-level claims
sampled above.

However, **this review cannot certify readiness for the follow-up independent 22-group
re-audit requested in checklist item 8**, for a single, non-architectural reason: there is no
Git repository, therefore no fixed commit SHA, no `independence-rc-1` tag, no clean
`git status --short`, and consequently no valid fixed-revision browser evidence. This is a
blocking process gap, not a code-quality finding.

**Required before the next review pass:**

1. Initialize the authoritative Git repository for this project (project-owner decision —
   not performed by this review).
2. Commit the current reviewed state and create the `independence-rc-1` annotated tag, per
   the exact sequence already documented in `INDEPENDENT_REVIEW_HANDOFF.md`.
3. Re-run the five browser workflows against that tagged commit and capture real
   screenshots/recording (the existing operator pass is a useful sanity check but is
   explicitly not a substitute, per the handoff's own framing).
4. Resupply this packet with the commit SHA, tag, clean `git status --short` output, the
   fresh command logs captured in this review (or equivalent), the scan logs, and the
   fixed-revision browser captures.

Only at that point can a genuine 22-group re-audit with updated green/yellow/red totals and a
risk score be produced — everything needed on the source side to make that re-audit favorable
already appears to be in place.
