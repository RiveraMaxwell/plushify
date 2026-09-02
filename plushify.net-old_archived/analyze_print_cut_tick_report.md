# How `print-cut-tick` works — deep dive (plushify.net-old_archived)

Scope: **only** the archived bundle `plushify.net-old_archived/js/js-main.f9627012.chunk.js` and its
hand-beautified source `plushify.net-old_archived/_beautified_main.js`. All line numbers below refer
to `_beautified_main.js` (patched copy; the untouched original is `js/js-main.f9627012.chunk.bak.js`).

---

## TL;DR

`print-cut-tick` is the `className` given to the short grey **notch lines** that `Mt` draws at the
corners of a pattern piece when a seam allowance is set. It is **not** the thing that tells you where the
other piece is — that is one of the values computed in the *same* function `Mt`, and it comes in two
layers:

1. **Cut-mark geometry** — the black dot + the grey `print-cut-tick` line. These are placed exactly on the
   seam-allowance line at the seam **junction** vertices, and the same vertex position exists on the
   neighbouring piece (because both are derived from the *same* underlying sewing adjacency), so you can
   line the two up physically.
2. **Edge-pairing text** — the `<textPath>` labels that name the piece(s) each seam segment is sewn to.
   This is the literal "where the other pattern part is located" (which piece it joins, written along
   the seam).

And the page-level **`print-neighbor-line`** + base-36 number in `kt` tells you which *tiled sheet* that
connection continues onto.

So `print-cut-tick` alone = a corner notch marker; the "which piece / where" info lives in the same
`Mt` body (the pairing labels) and in the page footer (`kt`).

---

## 1. The three-level answer to "where is the other pattern part"

| Layer | Rendered by | What it says | Where it appears |
|-------|-------------|--------------|------------------|
| Piece name | `St` (~4512) | *what this piece is* | centre of `largestRect` |
| Seam-pairing label + notch | `Mt` (~4328) | *which piece(s) this seam is sewn to*, and a matching notch position | on the seam-allowance line, at each seam junction |
| Page continuation | `kt` (~4222) | *which tiled page* the seam continues onto | page border (`print-neighbor-line` + base-36 number) |

`Mt` is the only one that draws `print-cut-tick`.

---

## 2. Data pipeline (from `.plush` to the tick)

```
.plush  nodes[], faces[{nodes, patternCoordinateIdx, seamInfo}], patternCoordinates[]
   │
   │  (a) seamInfo is auto-computed as a bitmask  →  [vt]  line ~1571-1582
   ▼
faces with seamInfo != 0  →  seam edge "chains" of patternCoordinateIdx values
   │
   │  (b) _e + Ve + Be  assemble chains into closed loops  →  lines 2636-2706
   ▼
piece.edge = [ [ {originalIdx, coordinates}, ... ], ... ]   (one array per closed loop)
   │
   │  (c) vt: scale by cm (He), normalize/rotate, offset, Clipper offset → outline
   │      build getConnectedPatterns(r) = xt(faces, pattern)      →  lines 3853 / 4156
   ▼
piece.{svgPath, outline, largestRect, offset}, page.neighbors = Ot(...)
   │
   │  (d) kt (page) calls Mt(piece, offset, plushie, getConnectedPatterns)  →  line 4264
   ▼
Mt  →  black dot + grey print-cut-tick  +  edge-pairing <textPath> labels
```

---

## 3. Step (a) — how `seamInfo` marks which UV edges are seams

`seamInfo` is a **3-bit mask** computed in the plushie-creation helper (~line 1571-1582):

```js
r[p0][p1] = [faces sharing UV edge p0-p1]   // per pattern-coordinate edge
// for each face:
i = r[p0][p1].length===1   // edge 0-1 is a boundary (only this face) → seam
n = r[p1][p2].length===1   // edge 1-2 is a boundary → seam
a = r[p2][p0].length===1   // edge 2-0 is a boundary → seam
face.seamInfo = 1*i + 2*n + 4*a
```

So the bitmask value directly maps to **which chain of pattern-coordinate indices** form the cut border:

| `seamInfo` | boundary UV edges | chain emitted by `_e` |
|-----------:|-------------------|-----------------------|
| 1 | 0-1 | `[p0,p1]` |
| 2 | 1-2 | `[p1,p2]` |
| 3 | 0-1 + 1-2 | `[p0,p1,p2]` |
| 4 | 2-0 | `[p2,p0]` |
| 5 | 2-0 + 0-1 | `[p2,p0,p1]` |
| 6 | 1-2 + 2-0 | `[p1,p2,p0]` |
| 7 | all three | `[p0,p1,p2]` |

`_e` filters faces to `seamInfo !== 0` and emits these chains. A triangle whose three edges are all
boundaries (7) is a full triangle patch; a value of 0 (no boundary edge) is ignored.

---

## 4. Step (b) — `_e` / `Ve` / `Be`: stitching chains into closed loops

`_e(piece, faces, patternCoordinates)` (line 2636):

- Maps each face → its ordered chain of `patternCoordinateIdx` (the table above).
- **`Ve`** (line 2685) glues these open chains into closed loops: it repeatedly takes the chain whose
  first/last index equals the current loop's head (`n[0]`) and unshifts it (reversed if needed) onto the
  front, until no chain fits, then starts a new loop. `Be` (line 2699) finds the matching chain.
- Result: `piece.edge = [loop0, loop1, …]` where each `loop = [{originalIdx, coordinates:[x,y]}, …]`.
  A piece normally has one outer ring plus holes/patches (multiple rings).

`originalIdx` is a **`patternCoordinateIdx` value** — that is what `getConnectedPatterns` takes.

---

## 5. Step (c) — `getConnectedPatterns` (`xt`): the sewing adjacency

`xt(faces, pattern)` returns a resolver `r(originalIdx)` (line 4156). It builds three lookup tables:

```js
n[patternCoordinateIdx[i]] = faceIndex      // UV coordinate → the face it belongs to
node[meshNode] = [faceIndex, ...]            // 3D vertex → incident faces
a[faceIndex] = canonical piece index         // face → piece (mirror-resolved)
```

Mirroring matters: `a[face] = pattern[i].linkedWith ?? i`. Faces of a mirror-linked piece are mapped to
the canonical piece index, so a mirrored twin reports the *same* neighbours as the original — the cut
marks on both sides of a mirrored piece line up.

The resolver (line 4180):

```js
face  = faces[ n[originalIdx] ]                       // face owning this UV corner
nodeId= face.nodes[ face.patternCoordinateIdx.indexOf(originalIdx) ]
pieces= node[nodeId].map(faceIdx => a[faceIdx])        // every piece sharing that 3D vertex
return [...new Set(pieces)]                            // deduped set of connected piece indices
```

So `r(u)` = **"which pieces all meet at this pattern point"**. Along a seam segment the answer is constant
(the two pieces on either side, plus anything at a junction); at a junction where the pairing changes the
answer differs from its loop neighbours — which is exactly the signal `Mt` uses.

---

## 6. Step (d) — `kt` (page) → how `Mt` is invoked

In the page renderer `kt` (line 4222), each packed piece is drawn (line 4259-4275):

```jsx
const c = [offset[0]+wt, offset[1]+Ct]      // wt=Ct=0.8 cm page margin
<Mt piece=s offset=c plushie=r getConnectedPatterns=i/>
<It piece=s offset=c plushie=r/>             // black cut line + grey allowance outline
<Pt piece=s offset=c plushie=r/>             // markings
<St piece=s offset=c moveUp=…/>              // piece name
<zt piece=s offset=c/>                       // fur/Stretch-Nap arrow (if a rotation is set)
```

`offset` is the piece's top-left on the sheet; `c` adds the 0.8 cm margin so marks sit inside the border.


---

## 7. `Mt` step by step (the whole algorithm)

`Mt(e, t, n, r)` where `e=piece`, `t=offset` (page-cm), `n=plushie`, `r=getConnectedPatterns`.

```js
const a = (n.settings.seamAllowance || 0) / 10;   // seam allowance in cm
const i = [];
```

### 7a. For each closed loop `s` (line 4331)

```js
const o = s.map(pt => r(pt.originalIdx));   // connected-piece set per vertex
const c = o.findIndex((cur, idx) =>
  cur.some(p => o[(idx+1)%len].indexOf(p) === -1 || o[(idx-1+len)%len].indexOf(p) === -1));
c === -1 && (c = 0);
```

`o` = array of piece-index arrays (one per vertex). `c` = **the first vertex whose connected set is not
locally constant** (i.e. a junction). If the loop is uniform (no junction) we start at 0 (and, in
practice, no marks will be emitted because the junction test below never fires — see caveats).

### 7b. Walk the loop (line 4348-4430)

```js
let l = [];                                   // pending-run accumulator
for (let h = c; h <= s.length + c; h++) {
  const cur = o[h % len], nxt = o[(h+1) % len], prv = o[(h-1+len) % len];

  if (cur.some(p => nxt.indexOf(p) === -1 || prv.indexOf(p) === -1)) {
    // ▼ this is a JUNCTION vertex → draw marks + label the run that just ended
    const d  = s[h % len].coordinates;
    const px = t[0] + a + d[0];               // allowance-shifted page x
    const py = t[1] + a + d[1];               // allowance-shifted page y

    if (a) { /* ---- print-cut-tick ---- */ }

    // black dot (seam vertex)
    i.push(<circle cx={px} cy={py} r="0.1" fill="black"/>);

    // edge-pairing label for the run ending here
    const k = prv.filter(p => cur.includes(p))
                 .map(p => n.pattern[p].name)
                 .filter(name => name !== undefined &&
                        (name !== e.originalPiece.name || prv.length === 1));
    if (k.length) { /* ---- two <textPath> labels along the run ---- */ }

    l = [];                                    // run just ended → reset
  } else {
    l.push(s[h % len].coordinates);            // still inside the same seam run
  }
}
```

**Junction test:** `cur` contains a piece not found in `nxt` *or* not in `prv` ⟹ the seam pairing changes
here. This is true exactly at the ends of a seam segment, where a third (or fourth) piece, or a corner,
breaks the constant pairing.

### 7c. The dot and the tick (lines 4358-4371)

```js
if (a) {
  const j  = s[(h-1+len) % len].coordinates;   // previous vertex
  const m  = s[(h+1) % len].coordinates;       // next vertex
  const b  = [m[0]-d[0], m[1]-d[1]];           // outgoing edge vector
  const v  = [j[0]-d[0], j[1]-d[1]];           // incoming edge vector
  const g  = -(Math.atan2(b[1],b[0]) - Math.atan2(v[1],v[0]));
  const x  = -(Math.atan2(v[1],v[0]) - Math.PI/2) + g/2;
  const y0 = px + a*Math.sin(x), fy0 = py + a*Math.cos(x);
  const y1 = px - a*Math.sin(x), fy1 = py - a*Math.cos(x);
  i.push(<line x1={y0} y1={fy0} x2={y1} y2={fy1}
               className="print-cut-tick" stroke="#666" strokeWidth="0.04"/>);
}
// then always: the black dot
```

The **`print-cut-tick`** is a 2·a-long segment centred on the allowance-shifted vertex, oriented from the
two incident edge vectors. The dot is at `(px,py)` = `coordinates + offset + seamAllowance`, i.e. **on the
seam-allowance line**, not the cut line.

### 7d. The edge-pairing labels (lines 4372-4422)

`k` = pieces present at **both** the previous vertex and this junction, mapped to names, minus `undefined`,
and (normally) minus this piece's own name — **unless** `prv.length === 1`, in which case the own name is kept.

Two hidden `<path>`s are built along the *run* that just ended (`l`):

```js
// M: starts at the junction, walks backwards through the pending run
M = "M (cur+a+offset) " + "L (prev)_ a+offset … for l.length steps"
// I: starts at the run start, walks forwards
I = "M (s[(r-l.length)])  " + "L (s[(r-S)]) … for l.length steps"
```

Each gets a random `id`, then two `<text fontSize=0.4>` containing `<textPath href=#id startOffset=50%>`.
The label text is `k.join(", ")`, so it names every piece the run is sewn to, written along the seam and
centred at 50 % of the run length. The two paths (both directions) let the single `<text>` string read
correctly whichever way the run points.


---

## 8. The bisector math decoded

Let `θb = atan2(b.y, b.x)` (outgoing edge direction) and `θv = atan2(v.y, v.x)` (incoming edge direction).

```js
g = -(θb - θv) = θv - θb
x = -(θv - π/2) + g/2 = π/2 - θv + (θv-θb)/2 = π/2 - (θv + θb)/2
```

So `x = π/2 − (θv + θb)/2`. Because `(θv + θb)/2` is the **bisector direction** of the two edge vectors,
`x` is the direction perpendicular to that bisector. The tick line runs from `(px + a·sin x, py + a·cos x)`
to `(px − a·sin x, py − a·cos x)`, i.e. along `(sin x, cos x)` — which resolves to the **bisector** of the
two seam edges, pointing into the corner. Length = `2a` = `2 × seamAllowance/10` cm, centred exactly on the
allowance-shifted vertex. (SVG's y-down convention is the reason for the `−π/2`/sign juggling; the net
effect is that the notch points outward along the allowance, matching where a real seam notch is cut.)

---

## 9. Units and constants

- `a = (settings.seamAllowance || 0) / 10` → **cm**. The default (`size:50` plushie) is
  `seamAllowance:6` mm → `a = 0.6` cm.
- Coordinates are multiplied by `He` (line 2707) to convert UV → **cm**:
  `scale = size / (zExtent) × sqrt(modelArea / uvArea)`, so the pattern prints at the intended physical size.
- Page viewBox is `0 0 {W} {H}` with `W/H` in cm (line 4230), so 1 SVG user unit = 1 cm.
- `wt = Ct = 0.8` cm page margin (line 4221) — the `print-neighbor-line` and labels sit inside this.
- Tick: `stroke #666`, `strokeWidth 0.04`. Dot: `fill black`, `r 0.1`. Label text: `fontSize 0.4`.
  Neighbour page number: `stroke #000 / 0.06`, `fill transparent`, `fontSize 2` —
  **numbers are base-36** (`.toString(36)`).

---

## 10. Where the "other part" info comes from — summary

| You want to know… | Read it from | Rendered by | Data |
|-------------------|--------------|-------------|------|
| Which pieces does this seam join? | `k.join(", ")` names, written along the seam | `Mt` (7d) | `getConnectedPatterns` + `originalPiece.name` |
| Where exactly do I align it? | black dot + `print-cut-tick` notch, on the allowance line | `Mt` (7c) | `coordinates + offset + a`, junction vertex from `getConnectedPatterns` |
| Which sheet does it continue onto? | base-36 page number on the border | `kt` (footer) | `Ot` neighbour page index (line 4191) |

---

## 11. The seam-allowance outline (why the tick sits a notch "in")

`It` (line 4495) draws:

- `e.svgPath` — the **cut line** (`stroke:rgb(0,0,0)`, `0.05`, `fill:white`).
- if `a > 0`: `e.outline` — the **allowance outline** (`stroke:#aaa`, `0.04`, `fill:none`), produced in `vt`
  via **Clipper** (`ClipperOffset`, `jtRound`, `etClosedPolygon`, `MiterLimit 2`, `ArcTolerance .25`; lines
  4123-4129). That offset extends the cut outline outward by `a` cm.

The `print-cut-tick`+dot are placed at `coords + offset + a`, i.e. **on the allowance outline**. That is
physically correct: you notch into the allowance edge and match notches when pinning/sewing. The label
paths are also offset by `a`, so the names read along the allowance, not the cut line.



---

## 12. Caveats / edge cases worth knowing

1. **Uniform loop ⇒ no marks.** If the entire ring has one constant connected-piece set (`findIndex === -1`
   → `c = 0`), the junction test is never true, so `l` accumulates forever and **no dot, tick, or label is
   drawn** for that ring. A fully-closed seam between exactly two pieces around an entire boundary yields
   `set = {A,B}` at every vertex → no marks. This is a real limitation (a ring of a round patch sewn only
   to one other piece would get no notches).
2. **Dot is drawn even when `seamAllowance === 0`.** The `if (a)` gate guards only the tick (and the grey
   outline), not the dot. So a zero-allowance print still shows seam junction dots but no `print-cut-tick`
   lines.
3. **`unshift`/reverse in `Ve`** assumes chain heads/tails match exactly; if chains never join it returns
   them as separate loops — each loop is then processed independently by `Mt`.
4. **Own-name kept when `prv.length === 1`.** A seam run that touches exactly one other piece keeps its own
   name in the label, so a self-connecting seam (e.g. the two ends of a loop sewn to itself) is labelled.
5. **Random ids** (`"t" + Math.random().toString(36).substr(2)`) for the two hidden `<path>`s — not
   deterministic, so the DOM ids change on each render.
6. **Mirror twins.** `linkedWith` collapses a mirrored piece's faces onto the canonical piece in
   `getConnectedPatterns`, so a mirrored copy prints identical notches/pairing names to its twin.

---

## 13. Line-index table (`_beautified_main.js`)

| Lines | Symbol | Role |
|------:|--------|------|
| 1571-1582 | seam-info mask | auto-detect boundary UV edges → `seamInfo` bitmask |
| 2636-2684 | `_e` | faces `seamInfo≠0` → chains of `patternCoordinateIdx` |
| 2685-2698 | `Ve` | stitch chains → closed loops |
| 2699-2706 | `Be` | find chain matching a loop head |
| 2707-2738 | `He` | UV → cm scale |
| 3853-3960 | `vt` | pack pieces to pages; scale/offset; produce `getConnectedPatterns` |
| 4090-4138 | piece build | normalize/rotate, `largestRect`, Clipper offset → `outline`, `svgPath` |
| 4142-4155 | `gt` | coordinates → `M…L…Z` path string |
| 4156-4190 | `xt` (`getConnectedPatterns`) | UV point → set of connected piece indices |
| 4191-4199 | `Ot` | neighbour page index (top/bottom/left/right) |
| 4221 | — | `wt = Ct = 0.8` cm margin |
| 4222-4327 | `kt` (page) | renders pieces + `print-neighbor-line` + base-36 page number |
| 4328-4433 | `Mt` | **`print-cut-tick`** + dots + edge-pairing `<textPath>` labels |
| 4361-4366 | tick emission | `<line className="print-cut-tick" …>` |
| 4495-4511 | `It` | cut line + seam-allowance outline (Clipper) |
| 4512-4529 | `St` | piece name |
| 4531-… | `zt` | fur / Stretch-Nap arrow |

The single source of the class name in the minified chunk is at `js/js-main.f9627012.chunk.js`
(`className:"print-cut-tick"` next to a `<line>` with `stroke:"#666"`/`strokeWidth:"0.04"`).

---

## 14. How to confirm in the app

1. Set a seam allowance (e.g. the default 6 mm) and open the **Print** view for a plushie that has an
   obvious seam between two pieces (body ↔ belly, limb ↔ body).
2. Zoom into the boundary between the two blue pieces: you should see, on the **allowance (grey) line**, a
   string of **black dots** and, at the meeting corners, a short **grey tick** (`print-cut-tick`).
3. The seam will also carry small text naming the piece it is joined to — that string is `k.join(", ")`
   inside the hidden `<path>`.
4. If the piece spans more than one tiled sheet, the border shows a **black line** (`print-neighbor-line`)
   and a **base-36 number** = the page that continues the seam.
5. Set seam allowance to 0 and refresh: the dots remain but all `print-cut-tick` ticks and the grey
   allowance outline disappear — confirming the `if (a)` gate.
