# Fabric Stretch Heatmap â€” RCSS Calibration Design (Deliverable, Phase 5)

Status: design investigation, read-only, no implementation. RCSS is **not defined anywhere in this project** â€” verified absent from `app/src`; it surfaces only in the research spec as a required calibration ("automatic RCSS reference-density calibration", spec Â§7). Per spec Â§7 ("First, establish the exact definition and mathematical meaning of RCSS within the project. Do not assume its meaning from the acronym alone"), this document does not guess it. Structure: (a) what the spec demands, (b) why calibration matters mechanically, (c) candidate interpretations framed as hypotheses, (d) an interpretation-agnostic calibration layer, (e) sourced robust-statistical toolbox, (f) both modes, (g) stability & honesty rules, (h) limitations, (i) decisions/owners/gate.

Scope note: "reference-density calibration" operates on the *measurement field* (channels per face/label from Phase 4 Â§3), not geometry vertices. Constants are calibration parameters, never hard-coded silently.

## 1. What the spec demands (Â§7, verbatim scope)

- Establish the exact definition and mathematical meaning of RCSS within the project â€” **explicitly not assumable from the acronym**.
- Investigate: global reference density; local reference density; adaptive reference density; UV island scale differences; triangle density differences; model-scale differences; robust statistical calibration; outlier handling; calibration stability.
- Distinguish three operations: (1) reference calibration, (2) actual measured distortion, (3) heatmap display normalization. "Calibration must not hide actual distortion."
- Specify how RCSS interacts with both reference modes and identify limitations.

## 2. Why calibration is unavoidable (mechanically)

- Mode A inputs have arbitrary, per-island UV scale/rotation/translation and no physical units [R1][R2]. A raw channel like `Ïƒ1` mixes genuine parameterization distortion with UV-layout freedom unless channels are ratios with calibrated baselines.
- Discrete fields are heteroscedastic: triangle areas/shapes vary with mesh density; per-triangle values on dense regions carry different noise character than sparse. Any field-wide statistic is hostage to sampling density unless density enters explicitly.
- Degenerate/extreme faces (math spec Â§1) and seams (Phase 1) create heavy tails in channel distributions; mean/variance-style baselines are exactly this repo's failed pattern (global-mean CV artifact; `fabric-stretch-heatmap-analysis.md` Â§5).
- Mode B: reference-known scale removes UV scale-freedom, shrinking calibration scope to genuine normalization choices â€” same layer, different inputs.

## 3. Candidate interpretations of "reference density" (HYPOTHESES, not conclusions)

Each is a *family*, not a formula; Phase 5's closing gate needs a decision from the spec owner + data (Phase 7 exercises them):

| Hypothesis | Density notion | Operative statistic (per mode) | Risk it must survive |
|---|---|---|---|
| H-density-A "texel density" | UV-area per 3D-area (or inverse), `1/Ï` family [R1] | local per-face `det`-family ratios; island/face aggregation | conflates packing density with distortion â€” density is designer-chosen, not error |
| H-density-B "sampling density" | triangles per unit area (3D and/or chart) | region triangle-count/area | sampling is authoring artifact, must not read as fabric error |
| H-density-C "UV coverage/separation" | island footprint vs body region; overlap-aware | coverage per island/region statistic | overlap is legitimate [R1]; needs overlap policy first |
| H-density-D "deformation-normalized density" | channel scale at which current measurement is judged | scale-invariant caliper on `C`-deviations | circular if target derives from the field being judged unless anchored externally |

## 4. Calibration layer — interpretation-agnostic design [*proposed*]

```
CalibrationInput  { channels: FaceChannelTable; groups: GroupTable; labels: LabelSet;
                    mode: 'uv'|'flat-pattern'; reference: ReferenceDef; opts }
CalibrationResult { baseline field (per label or region, as chosen);
                    flags: {outliersExcluded, degenerateSkipped, thinData, unstable};
                    diagnostics: {n, coverage, stabilityProbe};
                    provenance: {definitionId, params, version} }
```

- **Data levels of any robust statistic**: label level (piece/island/component/region) — primary, matching the repo's "piece-relative" findings; face level only as predictable per-face deviation *after* calibration, flags included.
- **Robust core** (sourced below): median + MAD-based scale, `k = 1.4826` for ~normal scale, median chosen for breakdown resistance, MAD for tail resistance; degenerate/extreme faces excluded at source (math spec section 1), never silently; outlier exclusions counted and reported.

## 5. Robust-statistical toolbox (sourced [R9])

- **Median absolute deviation**: `MAD = median(|Xᵢ − median(X)|)` — robust, outlier-resistant dispersion: the deviations of a small number of outliers are irrelevant (squared-distance statistics like SD/variance lack this property).
- **Scale consistency**: `σ̂ = k · MAD`, `k = 1.4826` for normally distributed data (reciprocal of the standard-normal quantile function at 3/4, `Φ⁻¹(3/4) ≈ 0.67449`).
- **Use here**: label baselines for channel magnitudes and deviation flags; stability diagnostics; outlier triage on the channel field. Not a definition of RCSS — the estimator *inside* whichever interpretation is chosen; channel distributions are not normal, so `k` is tuning, not a law, and must be reported.

Both operations' separation is spec-mandated: (1) reference calibration, (2) measured distortion, (3) display normalization — "calibration must not hide actual distortion" (§7).


## 6. Interaction with both reference modes

| | Mode A (UV-calibrated) | Mode B (flat-pattern) |
|---|---|---|
| What calibration must remove | UV layout freedom: per-island scale/rotation/translation, packing-driven density choices — *if* the chosen interpretation ties density to distortion | Layout freedom is structurally absent (pattern is reference); what remains is convention: units, triangulation sampling, aggregation level |
| What it must **preserve** | genuine non-uniform parameterization distortion — the measurement target | genuine strain — the measurement target |
| Input the estimator sees | label field from UV-chart channels | label field from pattern-referenced channels |
| Likely role of any RCSS statistic | candidate scale/baseline caliper per label/region | candidate normalization of sampling effects only |
| Failure modes | over-calibration hides distortion; under-calibration manufactures it from packing | wrong correspondence/triangulation → fake strain |

Denominators/labels prefer existing structures: pieces/`pieceId` (UV islands), `faceComponents` over cut-graph seams (math spec §8) — no new taxonomy needed for v1.

## 7. Stability and honesty requirements (spec: calibration stability, must not hide distortion)
1. **`unstable` flag**: stability probe per label; drift above threshold => flag, never auto-repair silently.
2. **Thin-data rule**: below min count/coverage per label => `thinData` flag, no baseline.
3. **Non-overwrite**: calibration and display normalization never mutate stored channel values (spec section 7, three-operation firewall).
4. **Reporting**: definition id, parameters, version, exclusion counts, probe result on every calibrated field.
5. **No hidden rescale**: per-dataset/per-model rescaling of final scores is display normalization (operation 3), labeled as such.
6. **Round-trip debuggability**: calibrated vs raw channels both accessible.
## 8. Limitations (identify now, validate in Phase 7)
1. **Circularity risk** (H-density-D and any field-derived target): an externally unanchored target is circular.
2. **Robustness is not correctness**: MAD/median protect against tails, not a biased channel definition (open question O2).
3. **Discrete density is noisy**: triangle-count/area statistics depend on triangulation.
4. **Mode A limits**: if RCSS meaning is unobtainable, relative per-piece/per-region scales still stand; claim no absolute density calibration.
5. **No universal neutral**: the target convention is modeling policy, not mathematics; choices are documented, versioned, reversible.
## 9. Decisions, owners, gate
- D1 RCSS definition (or record: undefined -> relative-only calibration) - spec owner; blocks absolute calibration.
- D2 Channel aggregation policy (weighting/justification) - math plan (Phase 4/7); blocks combined score.
- D3 Label/region taxonomy (piece vs component vs region) - design + repo semantics.
- D4 Robustness tuning (se floors, k, stability threshold, min-count) - Phase 7 data.
- D5 Outlier policy per interpretation (exclude/report/cap) - spec owner + data.
**Gate (Phase 5 -> next)**: D1 decided or parked; sections 4-5 drafted; no estimator tuned on data yet - tuning is Phase 7 by design.

## 10. What this phase deliberately did NOT do
- Did not name/define RCSS (absent from repo; spec forbids assuming).
- Did not pick among H-density-A...D.
- Did not tune any constant on real fixtures (Phase 7 territory; no data touched).
- Did not touch production code, the lab, or any metric implementation.
**Next: implementation scaffolding (Phase 6), or your preferred order.**

[R9] Wikipedia, Median absolute deviation - https://en.wikipedia.org/wiki/Median_absolute_deviation (definition; outlier resistance; k = 1.4826; inverse CDF 3/4 = 0.67449). Accessed Phase 5. Consistent with the repo median-based robustness lineage (features/lab/labStretch.ts).

