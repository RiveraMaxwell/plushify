# Report: How the old Plushify computes the "low-stretch UV map" import criterion

> Source analyzed: `plushify.net-old_archived/_beautified_main.js`
> (de-minified from the webpack bundle `js/js-main.f9627012.chunk.js`)

---

## 1. What this criterion is

During **import** (the "Create a new Plushie" modal), the app shows a list of
requirements the uploaded `.obj` file must meet. One of them is:

> **Should have a low-stretch UV map** — *Recommended: < 0.2*

The user's own value is shown next to it, and there is a toggle button
**"Show areas with high stretch in red"** that paints a per-face heatmap onto the
preview mesh.

The value the UI displays is a single number produced by the import pipeline and
stored as `model.stretch.singleNumber`.

---

## 2. Where the data comes from (the import pipeline)

The whole import lives in one function (`handleFile` → `FileReader` → parse).
It runs entirely **client-side**; there is no server round-trip.

1. **File read** (`_beautified_main.js` ~1381–1646)
   - A `<input type="file" accept=".obj">` is triggered on drop/click.
   - `FileReader.readAsText(file)` reads the OBJ as text.
   - Processing is wrapped in a `setTimeout(..., 50)` so the UI can repaint.

2. **Text → tokens**
   - The text is split on newlines, each line trimmed, split on spaces, and empty
     tokens removed.

3. **Criterion pre-checks** (~1403–1463) — each produces a `true`/`false`/`"warning"`:
   - `obj` — has at least one `v` line (≥ 4 fields) **and** one `f` line (≥ 4 fields).
   - `map` — every `f` corner references **both** a vertex index and a UV index
     (i.e. `v/vt` pairs, no missing `vt`). This is the "Must have a UV map" check.
   - `tris` — no face has more than 4 corners (tris + quads only).
   - `single` — at most one `o` (object) and one `g` (group) directive, otherwise `"warning"`.

4. **Actual parse** (~1464–1529) — builds three arrays:
   - `t` = vertices (`v` lines → `[x, y, z]` via helper `pe`)
   - `r` = `patternCoordinates` (`vt` lines → `[u, v]`)
   - `n` = faces (`f` lines → `{ nodes: [3 vertex indices], patternCoordinateIdx: [3 UV indices] }`).
     Quads (`f a b c d`) are split into two triangles (`a b c` + `a c d`).
   - Negative OBJ indices are resolved to positive (`t.length + idx + 1`).

5. **UV islands / seams** (~1530–1586)
   - A flood-fill groups faces into connected components by shared
     `patternCoordinateIdx` (UV islands).
   - Each face gets a `seamInfo` bitmask: `1*i + 2*s + 4*o` where each bit means
     "that triangle edge is a boundary/seam" (the edge is referenced by exactly
     one face).

6. **Normalize + build the model** (~1587–1597)
   - `je(t)` scales/translates all vertices into a unit `[0,1]` cube
     (bounding-box normalization, rounded to 6 decimals).
   - The parsed data becomes the `plushie` model: `{ nodes, faces, pattern,
     patternCoordinates, ... }`.

7. **Compute the stretch metric** (~1598–1632) — see §3 below. The result is
   attached as `model.stretch`.

8. **Commit state** — the criteria object, model, and stretch are stored; the
   criteria list re-renders and the stretch value is shown.

The initial criteria state is
`{ obj:"unknown", map:"unknown", tris:"unknown", single:"unknown", stretch:"unknown" }`
(~1340–1342); after parsing, `stretch` becomes `"true" | "warning" | "false" | "unknown"`.

---

## 3. How the stretch number is computed (the core)

The metric is a purely **area-based** statistic. For each triangle face it
compares the triangle's **3D surface area** to its **UV (2D) area**, then measures
how much those per-face ratios deviate from the mesh-wide average ratio.

### 3.1 Per-face areas

For each face (`e.faces.reduce(...)`, ~1600–1621):

```
nodes3D  = face.nodes.map(i => model.nodes[i])          // 3 triangle vertices
edge1    = nodes3D[1] - nodes3D[0]
edge2    = nodes3D[2] - nodes3D[0]
modelArea = 0.5 * |edge1 × edge2|                       // 3D triangle area
```

concretely (`a,i,s` = edge1, `o,c,l` = edge2):

```
u = 0.5 * sqrt( (i*l - s*c)^2 + (s*o - a*l)^2 + (a*c - i*o)^2 )
```

The UV triangle area uses the 2D **shoelace** formula
(`h` = the 3 UV coordinates of the face):

```
d = 0.5 * | h0.x*(h1.y-h2.y) + h1.x*(h2.y-h0.y) + h2.x*(h0.y-h1.y) |
```

Each face contributes:

- `modelAreaList.push(u)`  (3D area per face)
- `uvAreaList.push(d)`     (UV area per face)
- `faceDistortion.push(u / d)`  (per-face **area ratio** = 3D area ÷ UV area)

### 3.2 The aggregate "single number" (~1623–1628)

```
averageArea (o) = totalModelArea / totalUvArea        // global mean ratio
c = Σ over non-degenerate faces ( (ratio_face - o)^2 / N )
singleNumber = sqrt(c) / o
```

In plain terms:

- `o` is the **global area scale factor** — how many 3D units² per UV unit² on average.
- For every face, `(ratio_face − o)` is how far that face's area ratio is from the
  mesh average.
- `sqrt(c)` is the **root-mean-square deviation** of the per-face ratios around `o`.
- Dividing by `o` makes it **dimensionless** and scale-invariant: it is the
  **coefficient of variation** of the per-face area ratio.

So:

```
singleNumber = CV( 3D area / UV area, per face )   ≈ 0 for a perfect, uniform UV map
```

### 3.3 Degenerate-face handling

A face whose UV triangle is collapsed has `d = 0`, so `u / d = Infinity`. Those
faces are **excluded from the deviation sum** (`if (a[l] !== 1/0)`) but their 3D
area is still counted in `o` (via `totalModelArea`). This is a small inconsistency
(one collapsed UV triangle slightly inflates `o` without being penalized in the
numerator).

---

## 4. What the number actually means

| `singleNumber` | Meaning |
|---|---|
| `0` | Every face has the **same** 3D-area → UV-area ratio. The UV map scales the surface uniformly (equiareal). Best case. |
| `< 0.2` | Good — the relative spread of area distortion is under 20 %. |
| `0.2 .. < 1` | Warning. |
| `>= 1` | Bad — per-face area ratios vary by 100 % or more of the mean. |

**Key properties / limitations of this metric:**

1. **Area-only.** It measures *area distortion* (compression/stretch of surface
   area into UV space), **not shape/angle distortion (shear/conformality)**. A face
   can have exactly the right area but a badly skewed shape and still score `0`.
2. **Uniform-scale blind.** A global scale (every face scaled by the same factor)
   cancels out because it divides by the global mean `o`. It only flags
   *non-uniform* distortion.
3. **Population RMS.** It uses `/N` (population), not `/N-1`, and is unweighted by
   face size — small and large faces count equally.
4. **Sensitive to one bad face.** A single strongly-distorted face raises the
   score for the whole model (this is exactly the behavior the modern rewrite
   later changed — see §6).

---

## 5. The red "high-stretch" heatmap

The toggle button calls into a shared color module `ue` (~1304–1338) that computes
a **per-face relative deviation**:

```
s[face] = | (modelAreaList[face] / uvAreaList[face]) - averageArea | / averageArea
```

This is the same quantity the `singleNumber` is built from, but kept per face.
When the heatmap is active, each face is colored:

```
[1, 1 - s, 1 - s]   →  R=1, G/B reduced by the deviation  (red = high stretch)
```

When inactive, faces are flat grey `[.6, .6, .6]`. The color is written as a
`THREE.BufferAttribute` "color" on the preview geometry (3 vertices × 3 RGB
components per triangle, hence the 9 values per face).

Note the heatmap uses `averageArea` (global) as the reference, so it highlights
faces that deviate from the **mesh average** — the same bias as the aggregate.

---

## 6. Comparison with the current codebase (context only)

The modern implementation lives in `app/src/geometry/obj.ts` as `calculateStretch()`
and is a substantial evolution of the same idea:

- The old code's `singleNumber` (coefficient of variation of `3D area / UV area`)
  is closest to the modern `averageAreaRatio` + `areaBalance` family.
- The modern version adds proper **Jacobian singular-value decomposition** per
  triangle to separate **stretch vs compression vs shear (shape)**, producing
  `score`, `perFace`, `stretchPerFace`, `compressionPerFace`, `shapePerFace`,
  `modeScores`, `affectedAreaRatio`, `worstFace`, and an `areaBalance` heatmap.
- The modern version **area-weights** the RMS, and **skips** non-measurable faces
  instead of letting a single collapsed face poison the aggregate — explicitly
  fixing the old `singleNumber`'s all-or-nothing behavior.

So the old "low-stretch" check is the direct ancestor of today's stretch
diagnostics: same goal (flag UV maps that were made for texturing rather than
flattening), same source data (per-triangle 3D area vs UV area), but a much
simpler area-only statistic.

---

## 7. Code map (references in `_beautified_main.js`)

| Concern | Lines |
|---|---|
| "Should have a low-stretch UV map" criteria UI | 896–927 |
| Status classifier (`< .2 → true`, `< 1 → warning`, else false) | 808–814 |
| Displayed value (`singleNumber.toPrecision(3)`) | 912 |
| File import handler | 1381–1646 |
| OBJ criterion pre-checks (obj / map / tris / single) | 1403–1463 |
| OBJ parse (v / vt / f → vertices, UVs, faces) | 1464–1529 |
| UV-island flood fill + `seamInfo` | 1530–1586 |
| Model build + `stretch` assignment | 1587–1632 |
| **Stretch metric computation** | **1598–1631** |
| `pe` helper (parse vertex/corner tokens) | 1660–1668 |
| `fe` helper (flood-fill neighbors) | 1669–1677 |
| `je` helper (bounding-box normalize vertices) | 1678–1700 |
| Heatmap color module `ue` | 1304–1338 |

---

## 8. Summary

- The "low-stretch UV map" value is computed **entirely from the uploaded OBJ**:
  vertices (`v`), UVs (`vt`), and faces (`f`) parsed in-browser.
- It is a **single scalar**: the **coefficient of variation of the per-face ratio
  `(3D triangle area / UV triangle area)`**.
  `singleNumber = sqrt( Σ (ratioᵢ − meanRatio)² / N ) / meanRatio`.
- A value near `0` means the UV map scales the surface uniformly; the import UI
  recommends `< 0.2`.
- It is **area-only and mean-normalized**: it ignores global scale and ignores
  shear/angle distortion, and a single degenerate UV triangle inflates the result.
- The same per-face deviation data also drives the **red heatmap** toggle.
- This metric is the direct precursor of the modern `calculateStretch()` in
  `app/src/geometry/obj.ts`.



