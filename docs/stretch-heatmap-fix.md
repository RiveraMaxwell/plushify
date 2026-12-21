# Stretch heatmap — root causes and fix

Status: fixed in code. This note records why Lab 1/2/3 disagreed with each
other and with the UV pane, so the same bugs are not reintroduced by tuning
thresholds.

## What "good" means

A stretch heatmap does not measure how flat a UV map is — every UV map is
flat. It measures how much each 3D triangle changed shape when it was
flattened: edge lengths, angles, and relative area. A uniform scale of a
whole island is not distortion, because the piece can be rescaled as a whole
when printed; it is reported separately as a **scale mismatch** between
pieces.

## The three stacked problems

### 1. Lab 2/3 measured with a transposed Jacobian inverse

For UV edge matrix `Q = [e1 e2]` (columns), the inverse is
`1/det [[e2y, -e2x], [-e1y, e1x]]`. Both labs used the transpose. A perfect
flat square with identical 3D and UV coordinates therefore reported
principal stretches `s1 ~= 1.618, s2 ~= 0.618` instead of `1, 1`, so Lab 3
painted it fully red and Lab 2's shape channels contradicted its area
channel. The tests encoded the wrong values instead of catching them.

Lab 2 additionally had an angle channel that was always exactly 0 (it
subtracted the sums of corner angles, `pi - pi`), a signed shear channel
(negative shear read green), calibration applied only to area, and an area
color range that painted a perfect ratio of 1 yellow. Lab 3 had no scale
calibration at all and autoscaled color to the 90th percentile, which
guarantees a reddest region even on a perfect UV map.

### 2. Lab 1 measured area only, on the wrong model

Area ratio cannot see shear: a 2x stretch with a 0.5x compression preserves
area and read green. Lab 1 also scored the imported UVs regrouped by the
draft cut graph while the UV pane displayed the rebuilt pattern, so a small
seam edit changed group medians and repainted the mesh before any flattening
had happened. Its Layer B painted uniform inter-island scale differences as
distortion, using medians unweighted by face/piece area.

### 3. The rebuilt UVs were genuinely damaged

Production rebuild used a planar axis-drop projector, which collapses curved
silhouette faces to near-zero UV area. LSCM existed but was lab-only — and
its solver, warm-started from zero, did not converge on real-sized pieces:
on the bundled sample plush (27k faces, 42 pieces) 40 of 42 pieces produced
folded maps and fell back to planar. `reprojectAll` also grouped by boundary
edges only, merging a closed mesh into one component.
Preserved islands kept atlas coordinates while re-projected pieces were in
model units, and `pack()` only translated them, so relative piece sizes were
wrong. UV connectivity was keyed by UV index, so duplicated `vt` entries at
identical coordinates split islands and forced destructive re-projection.

## The fix

- `src/geometry/stretch.ts` is the one measurement engine: correct
  deformation gradient, principal stretches `s1/s2`, one area-weighted
  robust scale removed per piece, shape distortion in log units, and scale
  mismatch reported separately. Lab 1, Lab 2, Lab 3, and the import
  diagnostic all use it.
- Color thresholds are fixed physical values (green at 0, red at roughly
  40% worst-direction length error), never autoscaled to the mesh.
- Lab 1 scores the same rebuilt model its UV pane displays.
- `rebuildFromSeams` re-flattens pieces that lose their island with LSCM
  (planar axis-drop is now only a fallback, including when LSCM folds).
  The LSCM solver is warm-started from the authored UVs; on the sample plush
  that takes the re-flattened score from ~1.00 (planar) to ~0.074, close to
  the authored UVs' ~0.062. `reprojectAll` groups by seam edges, not just
  boundary edges.
- Preserved islands are rescaled into model units before packing, so every
  piece shares one coordinate system.
- UV island/seam detection keys on UV coordinates, not indices.

## Regression tests that pin this

- Perfect quad (including rotated/translated/uniformly scaled UVs) scores 0
  in every lab and channel.
- Uniformly scaled island: shape distortion 0, scale mismatch reported.
- Area-preserving anisotropic stretch (2x / 0.5x) is flagged.
- Preserved island at 0.25 atlas scale rebuilds at model-unit size.
- Duplicated `vt` entries at identical coordinates form one island.
- Merging perpendicular cube faces unfolds via LSCM with no degenerate faces.
