# Fabric Stretch Heatmap — Phase 2 Fundamental Research Report

Status: research only, read-only. No algorithm implemented. No source modified.
Source spec: `app/docs/fabric_stretch_heatmap_research_prompt.md` §4.
Adapted spec: `app/docs/fabric-stretch-heatmap-spec.md`.
Previous deliverables: `fabric-stretch-heatmap-analysis.md`, `-mapping.md`, `-gaps.md`, `-architecture.md`, `-roadmap.md`, `-files.md`.

## Scope

Investigate: (1) how 3D geometry relates to UV coordinates, (2) how to measure distortion between a 3D surface and its UV representation, (3) how physical fabric deformation differs from UV distortion, (4) what information is required to compare a 3D garment against an original flat pattern, (5) how fabric direction / anisotropy affect measurements, (6) which mathematical concepts matter most. Facts cited from reputable sources; hypotheses labelled.

## 1. UV mapping fundamentals

**Fact (UV mapping)**: UV mapping assigns 2D texture coordinates to a 3D surface. UVs are optionally applied per face: a shared spatial vertex may have different UV coordinates for each of its triangles, so adjacent triangles can be cut apart and placed at different positions in the 2D map ("UV unwrapping"). Overlapping UVs are deliberately used for symmetric parts (artists overlap opposite triangles to paint both sides at once). [R1]

**Implication for plushify (verified in code)**:
- `ProjectModel` stores UVs per face-corner (`MeshFace.uvs[3]`), so a single 3D vertex can appear with different UV coordinates on different faces — exactly the per-face UV case described in [R1]. UV discontinuities are explicit, not inferred.
- `findUvIslands` (`geometry/obj.ts`) groups faces by *shared UV coordinate indices* — a UV island is a connected set of faces in UV space. This matches "unwrapping the mesh at seams, laying triangles on a flat page" [R1].
- `findSeamMasks` marks UV edges used by one face only = island boundary.
- UV overlap exists in general [R1]; plushify has no overlap detection. Its UV islands may be laid out with overlap (e.g. mirrored copies via `applyRepresentativeUvs` sharing the representative's UVs — `obj.ts` lines 132–145). Overlap does not invalidate a *per-triangle* metric comparison; it invalidates any global "UV sheet area" interpretation.

**Scale/normalization caveat**: UV coordinates carry no physical units. A UV island may be scaled, rotated, or translated arbitrarily without changing the texture it samples. [R1] Therefore any UV-vs-3D distortion metric must be *invariant to similarity transforms of the UV layout* (or explicitly calibrate them). The existing lab metric `3Darea/UVarea` with a per-piece median baseline (`labStretch.ts`) is invariant to a uniform scale per piece (ratio scales by a constant; log-ratio cancels it) — but not to a per-triangle scale change (which is genuine distortion).

**Indexed vs non-indexed / UV topology vs mesh topology**: same 3D vertex may be represented by several UV corners (seam); same UV coordinate may be used by faces from different mesh components (overlap). [R1] plushify's non-indexed face-major layout makes this explicit; there is no shared vertex buffer to accidentally smooth UV discontinuities.

## 2. Distortion fundamentals

### 2.1 Metric-tensor view (first fundamental form)

**Fact**: The first fundamental form of a parametric surface `X(u,v)` is the inner product on the tangent space induced by the Euclidean dot product: `I(w,w') = E a c + F(ad+bc) + G b d` for tangent vectors `a X_u + b X_v`, `c X_u + d X_v`, with `E = <X_u,X_u>`, `F = <X_u,X_v>`, `G = <X_v,X_v>`. It is the metric tensor `g_ij`. Lengths: `ds² = E du² + 2F du dv + G dv²`. Area: `dA = sqrt(EG - F²) du dv`. [R2]

**Applied to a triangle** (discrete analogue of [R2]): For a face with corners `p0,p1,p2` in 3D and `q0,q1,q2` in UV, let `A3 = [x1-x0, x2-x0]` (3×2 3D edges) and `A2 = [q1-q0, q2-q0]` (2×2 UV edges). The 3D metric in the reference (UV) chart is:

```
G3 = A3ᵀ A3 = [[E, F], [F, G]]     (3D metric expressed in UV parameter space)
G2 = A2ᵀ A2 = [[e, f], [f, g]]     (UV-plane metric, same chart)
```

If `A2` is invertible, the deformation gradient UV→3D is `J = A3 A2⁻¹` (3×2), and `G3 ≈ Jᵀ J` is the right Cauchy–Green tensor `C` in 2D coordinates. If UV scale is arbitrary (Mode A), compare `C` to a scalar multiple of `G2` (calibration); if UV coordinates *are* the physical flat pattern (Mode B, only with reference), compare `C` directly — `C = I` means no stretch/shear. This is the discrete version of `C = FᵀF`. [R5]

**Key distinction**: `G3` measures lengths/angles/area **on the 3D surface** as felt by a UV-coordinate patch; `G2` measures them **in the UV plane**. Their ratio/difference is the distortion. `3Darea/UVarea` (lab metric) equals `sqrt(det G3 / det G2)` — only the determinant, discarding all directional information.

### 2.2 Singular values and principal stretches

**Fact**: SVD decomposes `M = U Σ V*`, with `U`, `V` orthonormal rotations/reflections and `Σ` containing singular values. Geometrically, `M` maps the unit circle to an ellipse whose semi-axis lengths are the singular values; `U`, `V` give the principal directions. [R3] For `J` above, `C = Jᵀ J` is 2×2 symmetric positive semidefinite; eigenvalues `λ1 ≥ λ2 ≥ 0` are squared singular values, so principal stretches `σi = sqrt(λi)`, with directions from eigenvectors of `C` in UV coordinates.

**Interpretation**:
- `σ1 = σ2 = 1` → no distortion (isometry in the chart).
- `σ1 = σ2 = s` → uniform isotropic scaling by `s`; area ratio `s²`, no shear.
- `σ1 > σ2` → anisotropic stretch: max `σ1`, min `σ2`, compression if `σ2 < 1`.
- `log σ1`, `log σ2` are Hencky (logarithmic) strains along principal directions; additive for successive deformations; finite for σ > 0, unbounded as a principal stretch → 0 ([R4] strain regimes; [R5] spectral representation). [R5]

### 2.3 Strain measures

**Fact**: Engineering strain `ε = (L-L0)/L0`; stretch ratio `λ = L/L0`; logarithmic strain `ε_log = ln λ`; Green (Lagrange) strain `E = ½(C - I)`; all dimensionless. Small-strain tensor `ε ≈ ½(∇u + ∇uᵀ)` is only valid for small deformations; finite strains require `C`/`E`. [R4][R5]

**Applied to plushify**: spec's `ε_L = (L-L0)/L0` and `ε_A = (A-A0)/A0` are dimensionless engineering strains. Area strain can be written `log(A/A0) = log σ1 + log σ2`, stable for expansion and compression (`log` symmetric in magnitude). The lab metric's `|log(ratio)|` is consistent with logarithmic-strain practice. [R4]

### 2.4 Distortion types and how they coexist

- **Length distortion**: `σi ≠ 1` along a direction — expansion (`σ>1`) or compression (`σ<1`).
- **Area distortion**: area ratio = `σ1 σ2`; can be zero even when shear exists (pure shear preserves area).
- **Angular distortion**: change in angle between directions; absent iff map is conformal (`σ1 = σ2` locally). LSCM (`geometry/lscm.ts`) minimizes this globally over a patch [R6].
- **Shear**: change in angle between initially orthogonal directions; present iff `C` is not a multiple of the identity in the chosen metric. Pure shear has `det = 1` but `σ1 ≠ σ2` — so area-only metrics cannot see it.
- **Directional / anisotropic stretch**: `σ1`, `σ2` and their directions; captures stretch and compression simultaneously.

**Coexistence**: an isometry (no distortion) requires `C = I` (all σ=1, no shear, no area change). Isotropic scaling `C = s² I` has area distortion but no angular/shear distortion. Pure shear `det C = 1, C ≠ I` has angular distortion but no area distortion. Only the full `C` (or `J`) separates them; any single scalar cannot.

## 3. Fabric behavior — geometric vs physical

**Fact**: Woven cloth has two thread families: **warp** (longitudinal, held taut on loom) and **weft** (transverse, inserted through warp). [R7] **Grain** = orientation of weft/warp threads; straight grain (parallel warp) typically stretches less than cross grain (parallel weft) because warp is under higher tension in weaving; **bias** = any grain between straight and cross, "true bias" at 45°; woven fabric is more elastic and more fluid on bias. Garment drape/fit depends on chosen grain. [R8]

**Implication**: Fabric is **anisotropic** by construction. A geometric scalar "stretch" cannot tell whether it measures warp stretch, weft stretch, or bias shear without grain direction relative to the measurement basis. Even then, a geometric metric measures **shape change**, not material response: the same geometric strain could arise from different weave densities or elastic properties. The spec's rule "a geometric algorithm cannot automatically determine material properties" matches continuum mechanics: `C` describes deformation, not stress or constitutive law. [R5]

**Plushify data**: `PatternPiece.direction` gives two UV points defining grain per piece; `directionType` (`stretch`/`nap`) marks arrow style. This gives an input direction vector in UV space, sufficient to project principal stretches onto fabric axes **if the UV chart is the fabric's flat reference** (Mode B with reference data). In Mode A (arbitrary UV layout) the grain arrow is a marking in UV space, not necessarily physical warp direction.

## 4. Required information per reference mode

### Mode A (UV-calibrated)
Available: positions, UVs, topology, piece/seam groups — everything needed to build `A3`, `A2` and `C` per face. Can measure: dimensionless UV-parameterization distortion (length ratio, area ratio, angular/shear anisotropy, principal stretches) after similarity-invariant calibration. Cannot measure: absolute fabric strain, warp/weft strain (UV basis not guaranteed physical), or original pattern dimensions.

### Mode B (flat-pattern reference)
Needs, beyond current data:
1. Reference flat-pattern geometry (2D coordinates of pattern corners, or a reference 3D configuration known to be flat).
2. Correspondence from each 3D face-corner to its reference coordinate — UVs can serve **only if** known to be the pattern coordinates, which they are not guaranteed to be.
3. Physical scale (`modelToPhysicalScale`) to express results in cm if desired.

With this data, the same per-triangle `J` is formed between reference and current configurations; `C = JᵀJ` is a physically meaningful strain tensor (Green–Lagrange `E = ½(C - I)`), and `log σi` are physical Hencky strains. Without it, Mode B must report "not measurable" rather than reinterpret Mode A output.

**Why UVs cannot be assumed to be the flat pattern** (fact + reasoning): UV mapping serves texture assignment [R1]; artists may scale/rotate/overlap islands for packing, not pattern cutting. A UV layout is a *parameterization*, not a manufactured pattern. Reconstructing the pre-sewn flat sheet from UVs requires knowing each island equals one pattern piece and that island coordinates were never non-uniformly scaled — an unverifiable assumption in general.

## 5. Most important mathematical concepts (ranking for this project)

1. **First fundamental form / metric tensor** [R2] — unifies length, angle, area in one object; natural language for "distortion between surfaces".
2. **Deformation gradient + right Cauchy–Green / Green strain** [R5] — physically meaningful strain in Mode B; matches spec's strain-tensor direction.
3. **2×2 SVD / principal stretches** [R3] — separates directional stretch, compression, anisotropy and shear; analytic 2×2 formulas exist (no dependency needed).
4. **Engineering vs logarithmic strain** [R4] — dimensionless, symmetric under expansion/compression; justifies existing log-ratio approach.
5. **Conformal maps / LSCM** [R6] — angle-preserving flattening; already in `geometry/lscm.ts`; relevant to RCSS calibration and to explaining the planar axis-drop artifact.
6. **Discrete area (`sqrt(EG−F²)`)** [R2] — reproduces existing area ratio; validates against current lab metric.

## 6. Diagram — two charts, one triangle

```
        UV plane (reference chart for Mode A)     3D surface (current)
        q2 ●                                         p2 ●
          / \                                         / \
      q0 ●---● q1                                p0 ●-----● p1
        A2 = [q1-q0, q2-q0]                     A3 = [x1-x0, x2-x0]

        G2 = A2ᵀA2                             G3 = A3ᵀA3
        (UV metric)   -- J = A3 A2⁻¹ -->       (3D metric in UV chart)

        Mode A: compare C = JᵀJ to s² G2 (calibrate similarity s) → UV distortion
        Mode B: reference coords replace q → compare C to I → physical strain
```

## 7. Facts, hypotheses, unresolved questions

**Established facts**: §§1–5 with citations [R1]–[R8]; §2 formulas are standard differential geometry from [R2][R3][R4][R5].

**Hypotheses (to test, not asserted)**:
- H1: A `C`-based metric with per-piece median calibration will reproduce the lab's localization property while adding shear/directional channels. Needs Phase 3/7 validation.
- H2: `PatternPiece.direction` can be used as fabric grain in Mode B only after the reference pattern is supplied. Needs Mode B data.
- H3: RCSS (undefined term) will turn out to be a local texel-density statistic derived from `det G2` per face/area; definition deferred to Phase 5, not assumed here.

**Unresolved questions**:
- Q1: Exact intended definition of RCSS — must be established from the spec owner before Phase 5.
- Q2: Whether `modelToPhysicalScale` remains valid after cut-rebuild (UVs change, vertices mostly unchanged) — verify in Phase 6.
- Q3: How to handle overlapping UV islands in calibration — per-island or per-face? (overlap is legitimate [R1]).
- Q4: Which combined score is defensible (not arbitrary average) — Phase 4.
- Q5: Whether real fixtures contain usable grain metadata (`direction`) — check in Phase 8.

## 8. References (verified accessible)

- [R1] Wikipedia, *UV mapping* — https://en.wikipedia.org/wiki/UV_mapping (per-face UVs, unwrapping at seams, deliberate overlap, arbitrary layout). Accessed Phase 2.
- [R2] Wikipedia, *First fundamental form* — https://en.wikipedia.org/wiki/First_fundamental_form (E,F,G; `ds² = E du² + 2F du dv + G dv²`; `dA = sqrt(EG−F²) du dv`).
- [R3] Wikipedia, *Singular value decomposition* — https://en.wikipedia.org/wiki/Singular_value_decomposition (unit circle → ellipse; singular values as semi-axes; analytic 2×2 case).
- [R4] Wikipedia, *Strain (mechanics)* — https://en.wikipedia.org/wiki/Strain_(mechanics) (engineering strain, stretch ratio, logarithmic strain, Green strain, small-strain limitations).
- [R5] Wikipedia, *Finite strain theory* — https://en.wikipedia.org/wiki/Finite_strain_theory (deformation gradient, polar decomposition, right Cauchy–Green tensor, spectral representation).
- [R6] Lévy, Petitjean, Ray, Maillot (2002), *Least Squares Conformal Maps for Automatic Texture Atlas Generation* — cited in `app/src/geometry/lscm.ts` header and `docs/stretch-heatmap-lab-plan.md` §8; this project already implements the algorithm. (Direct PDF fetch blocked 403; cited via in-repo citation and Wikipedia *UV mapping* see-also.)
- [R7] Wikipedia, *Warp and weft* — https://en.wikipedia.org/wiki/Warp_and_weft.
- [R8] Wikipedia, *Grain (textile)* — https://en.wikipedia.org/wiki/Grain_(textile) (straight/cross grain, bias, stretch/drape implications).

Note: two candidate PDF sources (Floater & Hormann survey; LSCM paper PDF) were not retrievable here (404/403). Claims from them are not used; [R6] is cited only via the project's own implementation notes.

## 9. Summary

- UVs are a **parameterization for texture**, not a physical flat pattern [R1]. plushify's per-corner UV storage makes seams explicit but does not confer physical meaning.
- The **metric tensor / first fundamental form** [R2] is the right mathematical object: it yields length, angle, and area in one 2×2 matrix; the existing area-only metric is its determinant.
- **SVD / principal stretches** [R3] and **finite-strain tensors** [R5] separate expansion, compression, shear, and direction — the missing channels in the spec.
- **Fabric anisotropy** [R7][R8] requires grain direction to interpret directional channels; plushify stores a grain arrow but its physical meaning depends on the reference mode.
- **Mode B is blocked** by missing flat-pattern reference data; Mode A is fully supported by existing `ProjectModel`.
- Most important next: Phase 3 (compare existing algorithms — texel density, area, angle, conformal, Jacobian, SVD, strain — on applicability to both modes), then Phase 4 math spec.

**Requesting approval before Phase 3.**
