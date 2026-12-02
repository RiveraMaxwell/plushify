# Fabric Stretch Heatmap — Existing Algorithm Comparison Report (Phase 3)

Status: research only, read-only. No algorithm implemented. No source modified.
Spec basis: `app/docs/fabric_stretch_heatmap_research_prompt.md` §5.
Prior context: `fabric-stretch-heatmap-fundamental-research.md` (Phase 2).

## 1. Frame

Per-triangle local comparison is the working frame below: for face `i`, the UV plane gives `G2 = A2ᵀA2`; the 3D surface gives `G3 = A3ᵀA3`; the deformation gradient `J = A3 A2⁻¹` (2D chart) has right Cauchy–Green `C = JᵀJ` with principal stretches `σ1 ≥ σ2 = sqrt(λ(C))`. Sources: first fundamental form [R2], SVD [R3], finite-strain [R5] — full citations in the Phase 2 report. All ten methods are evaluated against a shared checklist.

**Checklist**: formula (sketch) · variables · what it measures · advantages · disadvantages · accuracy limits · mesh-resolution sensitivity · triangle-quality sensitivity · seam handling · complexity (per face) · Three.js compatibility · Mode A suitability · Mode B suitability.

**Ring-fenced facts about plushify** (verified in Phase 1): non-indexed face-major `MeshFace[]`; per-corner UVs; `pieceId` = UV islands; seam masks; explicit seam edges in `cutGraph`; optional per-face `modelToPhysicalScale`; measurement inputs are plain arrays → CPU-tractable and worker-offloadable (`workers/` pattern).

## 2. Methods

**M1 — Per-face area ratio (existing lab baseline).** `r_i = A3_i/A2_i`; `A = ½|G edges|` (2D cross/shoelace; 3D cross-product norm). Measures area magnification only = `sqrt(det C)`; matches existing `labStretch.ts`. Blind to shear/angle/direction. Sliver faces distort both areas → noisy ratios (derived from C). Ratio converges under regular refinement; irregular meshes noisy. Per-face → seam-safe. O(1)/face. Native. Mode A strong (with calibration); Mode B needs reference.

**M2 — Edge-length ratio.** `ℓ3/ℓ2` per edge (3 channels or mean/max/min). Intuitive; directly spec `ε_L = (L−L0)/L0`. Edge choice arbitrary w.r.t. principal directions; pure shear can stretch one edge and shrink another — mean hides it; single-edge noise on slivers (derived). Converges under regular refinement; sampling density varies with triangulation. Per-edge → seam-safe. O(1). Native. Mode A good; Mode B physical with reference.

**M3 — Triangle angle distortion.** Interior angles `cos θ = (u·v)/(|u||v|)`, 3D vs UV up to correspondence. Direct angular channel; catches shear-without-area-change. Angles depend on vertex correspondence; near-degenerate triangles → unstable denominator (derived). Worst near slivers. Triangulation-dependent sample set. Per-face. O(1). Native. Mode A good; Mode B reference angles.

**M4 — Conformal distortion (LSCM lineage).** Global patch energy over angle error; LSCM minimizes conformal energy [R6 via repo]. To score *given* UVs, per-face conformality `|σ1 − σ2|/(σ1 + σ2)` or `|C − ½tr(C)I|`. Prong: principled; project already owns `flattenLscm` (`geometry/lscm.ts`). Con: conformal ≠ area-preserving; curvature forces distortion somewhere (Gauss: exact isometry needs K=0); patch solve isn't a per-face constant. Med tri-quality; global energy smooth in resolution. Pins/boundaries matter (repo: two pinned vertices, planar fallback). Native (present). Mode A strong; Mode B via reference flattening.

**M5 — Jacobian/SVD directional distortion.** `JᵀJ` eigen → `σ1`, `σ2`, directions, anisotropy `σ1/σ2`, shear from off-diagonal in orthonormalized UV basis. Maximal information; analytic 2×2; implements spec §6.1/6.5. Needs stable `A2⁻¹` (degenerate → guard); direction field chart-local → discontinuous at seams (expected, label). Ill-conditioned near slivers. Pointwise → converges (smooth), noisy (irregular). O(1)+closed-form eigen. Native. Mode A core candidate; Mode B physical axes with reference.

**M6 — Texel density / UV-area-per-3D-area.** `ρ_i = A2_i/A3_i` (or inverse). Density is parameterization property, not cloth property; conflates packing density with distortion; `ρ = 1/r` (shares M1 machinery). `uvMap.ts` already computes per-face UV areas for labels (lines 64–74). Per-face, cheap, seam-safe. Mode A good; Mode B needs reference density.

**M7 — Strain-tensor / polar decomposition (finite strain).** `F` (3×3 volume, or 3×2 chart), polar `F = RU`, `U = sqrt(C)`, Green `E = ½(C−I)`; log-strain additive [R5]. Standard continuum language; multiple equivalent definitions (Seth–Hill) — choose and document. Assumes a compatible material-point field (discrete triangle centres may not satisfy compatibility); "undeformed" = UV chart, a parameterization → physical only in Mode B. Inherits M5 conditioning. Pointwise. Stitched across seams. O(1). Native. Mode A dimensionless after scaling; Mode B physical.

**M8 — Geodesic / intrinsic distance.** Compare intrinsic (surface geodesic) distances vs UV-chart distances. Intrinsic — no embedding artifacts; conceptually "the" regional stretch. Expensive (all-pairs or graph approximations); graph distances depend on triangulation; island boundaries change geodesics — flag. High cost. Mode A region distortion; Mode B region stretch vs reference.

**M9 — Parameterization-distortion bounds (theory).** Area-vs-angle distortion bounds for maps; theoretical scale to judge measured values. Not an estimator; idealized domains/smooth maps; mesh discreteness weakens applicability. Context/whitespace only.

**M10 — Archive lineage (repo history = actual baseline).** v1 SVD modes (whole-model normalization); v2 per-piece area balance (uniformly-bad self-cancels); CV port (all-red artifact); lab `twolayer` (validated on fixtures, per-piece-normalized, explicitly not on the legacy `<0.2` scale [repo docs]). Mode A state-of-art in-repo; Mode B: none shipped.

## 3. Comparison matrix

| Method | Core quantity | Shear? | Direction? | Seam-friendly? | Mesh-res. | Tri-quality | Cost/face | Mode A | Mode B | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|
| M1 area ratio | det C | no | no | yes | med | low (slivers) | ~0 | strong | needs ref | shipped baseline |
| M2 edge ratio | length | partial (max/min) | weak | yes | med | low | ~0 | good | needs ref | spec ε_L, needs edge policy |
| M3 angles | angle delta | yes | no | yes | med | **worst (slivers)** | ~0 | good | needs ref | triang. dependent |
| M4 conformal | angle energy | yes | no | yes | good | med | solve | strong | via flattening | owns LSCM already |
| M5 Jacobian/SVD | full C | **yes** | **yes** | label-local | good | med (ill-cond.) | low | **core** | **core** | best single family |
| M6 texel density | det ratio inv. | no | no | yes | med | low | ~0 | good | needs ref density | parameterization-centric |
| M7 strain tensor | C polar | **yes** | **yes** | stitched | good | med | low | after scaling | **physical** | continuum reframing |
| M8 geodesic | intrinsic dist | yes | yes | flag | good (approx) | med | **high** | region | region | robust, costly |
| M9 bounds | theory | — | — | — | — | — | — | context | — | not an estimator |
| M10 archive | mixed | varied | v1 yes | varied | varied | varied | varied | varied | none | validate successor |

**Caveat**: "mesh-res./tri-quality" ratings are derived rankings from the formulas (sample spread, conditioning), not empirical measurements — a systematic test grid is Phase 7.

## 4. Seams, islands, overlap, density — cross-cutting

- Enumerated facts (Phase 1/2): per-corner UVs make seams discontinuities; `pieceId` islands; `cutGraph` seam edges; no overlap detection.
- Per-face methods (M1–M6) are seam-agnostic **by construction**; vertex-interpolated fields must average corners without smoothing across seams (duplicated corners mean averaging is over face-corners, not shared indices — Phase 2 §1).
- Overlap (legitimate [R1], e.g. mirrored copies sharing representative UVs) breaks any *sheet-level* density reading (M6 as global) but not per-face ratios.
- Density differences from packing are exactly the similarity-freedom Mode A must calibrate away; a piece whose UVs were uniformly scaled is ratio-identical to unscaled — by design, calibration handles it; non-uniform scaling is genuine parameterization distortion.
- Cut graph changes (`cut.draft.edges`) re-slice face components (`faceComponents`, `seams.ts`) without rewriting UVs — measurement grouping must follow piece/component structure to stay consistent with the existing lab's reactivity invariant.

## 5. Existing algorithm inventory (Phase 1, one line each)

| Existing | What it is | Limit that matters here |
|---|---|---|
| `obj.ts` `calculateStretch` | legacy global-mean CV, diagnostic number | artifact class; superseded |
| `lab/labStretch.ts` | M1 + per-piece median / two-layer severity | area-only; no shear/direction; `mode: 'cv'` reproduces artifact on demand |
| `lab/labColor.ts` | shared gradient | fine; thresholds arbitrary → later deliverable |
| `geometry/lscm.ts` `flattenLscm` | LSCM flattener (conformal energy) | a *layout* method, not yet a *distortion-of-given-UVs* meter (M4 variant needed) |
| `geometry/unfold.ts` | area-scaled flatten preview | display-only scaling, not a meter |
| `geometry/uvMap.ts` | 2D layout/labels | layout/labels only |

## 6. Reusable vs missing

**Reusable as machinery**: area/edge/angle primitives duplicated across `obj.ts`/`seams.ts`/`unfold.ts`/`labStretch.ts`; `faceComponents` for grouping; `lscm.ts` for conformal reference; `labColor.ts` for channel display; worker offload; `Lab2` shell.
**Must be developed**: M5/M7 core (with degeneracies), stability helpers, channel combination that is *not* an arbitrary average (spec §6.6), RCSS calibration layer (Phase 5), seam-aware interpolation convention, validation grid (Phase 7).
**Must not**: re-ship global-mean CV as headline metric; average channels without dimensional analysis; mix UV-scale and stretch without calibration.

## 7. Open questions carried forward

- O1: Is "C in UV chart vs C ~ s²·I" the right Mode A formalism, or is a metric-tensor-difference formulation preferred? (Phase 4.)
- O2: Edge-based channels (M2) need a stated edge policy (all 3 / longest / per-principal-direction) — Phase 4.
- O3: RCSS scope (island/face/mesh density) unresolved — Phase 5, definition from spec owner.
- O4: Absolute physical units need `modelToPhysicalScale` verification post-cut-rebuild — Phase 6.
- O5: Texture-density (M6) is a *parameterization* report; keep out of the distortion headline unless explicitly labeled.

**No method chosen yet** — selection belongs to Phase 4 math design after this matrix; aggregating channels into a combined score is explicitly deferred (spec §6.6: no arbitrary average).

**Requesting approval before Phase 4 (mathematical design).**
