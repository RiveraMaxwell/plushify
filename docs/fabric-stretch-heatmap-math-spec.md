# Fabric Stretch Heatmap — Mathematical Specification (Deliverable, Phase 4)

Status: design proposals pending validation, read-only, no implementation.
Basis: research spec §6 (mathematical design) and §6.1–§6.6; Phase 2 report (fundamental research); Phase 3 comparison report (method landscape).
Related: `fabric-stretch-heatmap-architecture.md` (module map), `fabric-stretch-heatmap-spec.md` (adapted requirements).

**Proposal convention used below**: formulas marked *proposed* are design choices put forward for testing, not validated or "the" answer. Spec §6 explicitly frames its directions as research directions, not predetermined formulas. No algorithm was implemented or benchmarked to produce this document.

**Notation per face i** (face-major, non-indexed — verifiable in `types/project.ts`): corners `p0,p1,p2 ∈ R³` (vertex ids `face.vertices[k]`) and `q0,q1,q2 ∈ R²` (UV ids `face.uvs[k]`). Edge matrices `A3 = [p1−p0, p2−p0]` (3×2), `A2 = [q1−q0, q2−q0]` (2×2). Gram matrices `G3 = A3ᵀA3`, `G2 = A2ᵀA2`. `A2` maps UV-plane tangent coords to the chart; `A3` maps the same chart coords to the 3D surface — i.e. the discrete derivative field of `X∘chart⁻¹` per triangle (piecewise-constant approximation of the local mapping; spec §6.1).

## 1. Guards and classification (input layer contracts)

Every face enters a measurement function classified first; classification is a first-class output, not an error path [*proposed*]:

| Class | Condition (thresholds to calibrate; repository EPS convention is 1e-12, `lab/labStretch.ts`) | Consequence |
|---|---|---|
| `degenerate3d` | `‖p1−p0‖, ‖p2−p0‖ ≤ ε` or triangle area ≈ 0 | no 3D metric; excluded from shape channels |
| `singularChart` | `|det A2| ≤ ε` (UV corner collinear/coincident) | no deformation gradient; direction undefined |
| `unmeasurable` | either of the above, or non-finite inputs | face flagged; never poisons aggregates (mirrors lab convention: non-finite → magenta, excluded from score) |
| `extreme` | e.g. `σ2 ≤ εσ` (chart collapses a direction; log-strain unbounded) | channels still computed where safe; log-channel flagged, not forced to −∞ |

Orientation is recorded separately, not classified as distortion: `o = sign(det A2)`; UV mirroring/overlap can flip it, and singular-value channels are orientation-blind by construction [*proposed*]. Spec §6.1 asks for degenerate/singular handling explicitly; this is the contract.

## 2. Local surface mapping (spec §6.1)

*Proposed* core object per measurable face: `J = A3 A2⁻¹` (3×2), computed via the closed-form 2×2 inverse with `det A2` guarded; right Cauchy–Green in the chart:

`C = JᵀJ` — 2×2 symmetric PSD (guard FP negatives in eigenvalues: `λ = ½(tr C ± sqrt(tr²C − 4 det C))`, clamp tiny negatives to 0 with `extreme` flag).

Principal stretches `σ1 ≥ σ2 = √λi` (singular values of `J`, SVD view [R3]); principal directions = eigenvectors, reported as unoriented lines (mod π; sign ambiguity flagged, e.g. for direction-field coloring). Derived identities used throughout:

- area ratio `= σ1σ2 = sqrt(det C)` (singular-value product; `det` is 2×2-only, hence `sqrt(det C)`);
- isotropic scaling check: `σ1 = σ2` ⟺ conformal locally (no shear/angle change);
- pure shear: `σ1 ≠ σ2` with `σ1σ2 = 1` possible — invisible to area-only metrics;
- `det J` sign carries orientation only; do not fold into distortion magnitudes.

Rank-2 orthogonality: `C` lives in the UV chart; no claim about 3D frame rotation — whole-body rotation is not distortion. Per-face *relative* rotation between neighbouring charts is a seam/visualization concern, not a strain channel.

## 3. Measurement channels (spec §6.2–§6.5)

All channels per measurable face; all *dimensionless*; all *defined where guards pass*, else flagged (§1), never silently clamped. Log form where marked — finite under compression, symmetric in magnitude, additive along principal directions [R4].

| Channel | Definition (*proposed*) | Reads as |
|---|---|---|
| Length | **per-edge** `ℓ_e = ℓ3_e/ℓ2_e` (edge policy O2: all edges reported; summary = mean or max-min spread [*proposed*]); edge `ε_L,e = ℓ_e − 1` [spec §6.2] | stretch/compression along chosen edges |
| Area | `a = σ1σ2`; `ε_a = a − 1`; log form `ln a = ln σ1 + ln σ2` | overall surface magnification |
| Angle | `δθ = θ3 − θ2` per corner (mod π, signed, wrap to [−π/2, π/2]) | local angular distortion |
| Directional | `σ1`, `σ2`, `σ1/σ2` (anisotropy), principal directions | max stretch/decompression, axes |
| Shear | decomposition of C in chart: RMS dev of `C` from its isotropic part, or `s = (σ1−σ2)/(σ1+σ2)` — *both proposed*; pick one in Phase 4 review | separates shear from area change |
| Combined | *deferred by design* — see §5 | — |

*Justification sketches*: length channel keeps the spec's `ε_L` testable per edge while M5 supplies direction-resolved truth; area log form is symmetric and additive; angle channel is the conformal defect; shear formulation choice affects the number but not the analysis (both vanish iff `σ1 = σ2`).

## 4. Calibration — three operations kept separate (design rule, spec §7)

1. **Reference calibration** (Mode A): remove arbitrary UV similarity — target: a calibrated field `C_cal` such that pure UV layout freedom maps to "no distortion". Minimal core per face: `C_sym = C / s_face²` with `s_face = isotropy-preserving scale` — *the actual RCSS statistic lands here and is Phase 5 research; the rule is that calibration operates on shape-invariant ratios, never deletes shape anisotropy.*
2. **Measured distortion**: raw channels after (1).
3. **Display normalization**: monotone mapping to [0,1] for color only; must not alter stored values or statistics.

Invariants to enforce in tests: strictly positive uniform resize of UV island ⟹ calibrated channels unchanged (per-island); non-uniform UV warp ⟹ measurement changes (else calibration is over-removing) [*proposed*; both directions matter: over-calibration hides real distortion, under-calibration manufactures it from layout freedom].

## 5. Combined measurement (spec §6.6) — investigated, deliberately unresolved here

Spec §6.6: combine with scientific justification; **not** an arbitrary average; preserve independent channels; consider normalization, dimensional consistency, weighting, and information loss.

Facts/derivations that frame it:

- Channel dimensions differ: length/area ratios are dimensionless positive reals, symmetric under inversion in log form; angle delta in radians/degrees (wrapped); anisotropy is a ratio; shear formulations differ in scale.
- A scalar loses directionality unless it is a *monotone* function of the channel vector that keeps ordering comparable across models — and monotonicity is exactly what Pareto/vector reporting avoids losing.
- A weighted quadratic energy `E = Σᵢ wᵢ fᵢ(Cᵢ)²` is the standard "shape-distance" device (cf. LSCM's global energy [R6]), with weights `wᵢ` requiring justification — physical (stiffness-like) or statistical (variance-based), not convenience.
- What *cannot* be defended: hidden thresholds, per-dataset rescaling folded into "the score", or averaging raw channels with mismatched units/extremes.

*Proposed* interim contract: **report the channel vector always** (face table + all channels + flags); a scalar summary, if demanded, must be a documented monotone function with weights justified in Phase 7 on synthetic + real data, versioned with the spec. No scalar is designed for prototype output (Phases 6/9) unless this contract is approved.

## 6. Mode separation (spec §3, §7)

```
ReferenceDef {
  kind: 'uv' | 'flat-pattern',
  id: string,                    // provenance: which reference, when, from where
  basis: 'uv-chart' | 'pattern-coords',   // what the chart MEANS in mode B
  calibration: Calibrator,       // 'similarity' (A) | 'none/scale' (B) | 'rcss' (pending P5)
  validity: ValidityConditions,  // when the reference is trustworthy
  physicalScale?: number,        // cm-per-unit, for physical units only (Q4)
}
```

- The measurement engine consumes `ReferenceDef` + face arrays; channel math is identical across modes — only the reference (*what "undistorted" means*) and calibration differ.
- **Mode identity travels with every output**: value records carry `mode` + `reference.id`; displays and exports must show it; comparisons across modes are labeled, never merged silently.
- **Forbidden conversion**: no function maps Mode A output to physical strain, or flat-pattern numbers to UV-scale numbers, without an explicit reference [spec §3, §7; validated finding: import scale ≠ lab scale in repo history].
- Validity conditions per mode: Mode A — mesh non-degenerate, UVs finite, chart definition stated (UV layout as-is; islands by `pieceId`, seams by `cutGraph`, both already available). Mode B — reference mesh + correspondence supplied; correspondence provenance recorded; scale known if physical units claimed.
- Share/don't-share: reference *code* may share; reference *data* never derived from UVs without an explicit, documented assumption (Q3/Phase 7 test: does a defensible UV→pattern reconstruction exist for the fixture set? If yes, revisit; default position: no).

## 7. Numerical stability (design requirements, spec §5.2/§8)

1. **Degenerate/singular**: guards §1; no unguarded division by `det A2`; `J` via open 2×2 inverse with ε-rel.
2. **Eigenvalues**: closed form with `sqrt(tr²C − 4det C)` (2×2); clamp `max(λ, 0)` with flag, not silent; log channels require `σε` floor or `extreme` flag — pick after data review, Phase 7.
3. **FP hygiene**: deterministic accumulation order (tests compare known values with tolerance); no `NaN/Inf` propagation — classification (§1) catches first, aggregators skip flagged faces (lab's area-weighted-RMS convention).
4. **Conditioning**: near-singular `A2` (UV sliver) ⇒ don't trust `J`/directions; lengths/areas remain computable; directional channels flagged [*proposed*].
5. **Orientation/periodicity**: `det A2` sign tracked separately; angle deltas wrapped; direction lines mod π — no sign-based "negative distortion".
6. **Scale hygiene**: every channel dimensionless; physical units only via explicit scale conversion (§6, Mode B, `modelToPhysicalScale` — Q4); calibration and display normalization never mutate stored values.

## 8. Spatial aggregation & interpolation (decisions design leaves open; spec §8.12)

- **Primary granularity: per face** (matches lab's `perFace`).
- **Vertex field (optional)**: average face values over *face-corners* (non-indexed: corners, not shared indices), **without smoothing across seams**; isolated/1-face corners take that face's value; area-weighted where sensible; flags propagate. [*proposed*]
- **Do not** "fill" flagged faces by interpolation in the *data* layer — display smoothing can blur, stored values cannot lie.
- Aggregations (piece/component/mesh) carry **coverage** (count, flagged count, area weight); reuse `faceComponents` grouping so cut-graph reactivity matches lab semantics (§4; Phase 1: cuts re-slice components without rewriting UVs).
- Real-time constraint (lab plan §4): measurement memoizable, updates with the draft graph within the UI budget; cost O(faces) — dominated by large-mesh plumbing, not asymptotics.

## 9. Mode B data requirements (design output of the missing-data analysis)

Minimum viable reference [design, overlaps C/G "must be added"]:

```
FlatPatternReference {
  id: string;
  label: string;
  vertices: Vec2[];            // pattern corner coords (chart units or cm-as-recorded)
  faces: { vertices: [number,number,number] }[];   // pattern triangulation
  correspondence: ArrayLike<number>;  // per (3D face, corner) -> pattern vertex id —
                                      // SHAPE TBD Phase 4/5: per-corner map, per-face map,
                                      // or shared corner table if sewn from same pieces;
                                      // do NOT guess silently
  scaleToUnits: 'uv-chart' | 'cm' | 'unknown',
  source: provenance,  // who/what produced it; versioned
  validity: { from, to, notes }
}
```

- This structure is *the* minimum that makes Mode B's `J = A3 A2⁻¹` meaningful: `A2` comes from the pattern, not from rendered UVs (which may be scaled/rotated/overlapped for packing [R1]).
- Nothing in plushify populates it today (verified Phase 1; no flat-pattern store). **`correspondence` semantics are the highest-risk item; no default is justified by evidence.**

## 10. Research spec §6 residual items

- §6.3 signed log area ratio: `ln a` covers the signed log form; whether signed logs or plain ratios are the *stored* convention is a data-review item (Phase 7).
- §6.4 "local basis comparisons": covered by §2/§3 via chart-basis fields.
- §6.5 principal directions → directional visualization: needs the §8 seam/interpolation convention before rendering.

**Status**: mathematical design complete modulo flagged decisions (edge policy O2, shear formula, Mode A formalism O1, RCSS definition, combined-score contract, `correspondence` semantics). Nothing implemented; nothing numerically validated — Phase 7 is where formulas meet known-answer test cases.

**Requesting approval before Phase 5 (RCSS calibration design).**