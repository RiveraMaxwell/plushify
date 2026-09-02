# Plushify — Deep Analysis of the `/print` View (archived SPA build)

**Scope of this report.** The `/print` part of the old `plushify.net` single-page app. Everything below was reverse‑engineered from the archived, minified production build in this folder:

- `index.html` — CRA shell, loads the two chunks
- `js/js-2.fa585b7c.chunk.js` — vendor bundle (React 16, React‑DOM, React Router, Semantic UI, three.js, clipper‑lib, largest‑rect, IDB helpers…)
- `js/js-main.f9627012.chunk.js` — application bundle (all Plushify views, incl. the print pipeline)
- `css/css-main.13448dfa.chunk.css` — app CSS, incl. the `@media print` rules
- `example file/v1.plush` — a saved plushie (JSON, 1.7 MB) used to exercise the print flow

Because the JS is minified, all function names below are the *de‑minified* webpack locals. For a maintainer, I give beautified line references (see the *Line index* section); they map 1:1 to `_beautified_main.js`, the beautified copy of `js-main.f9627012.chunk.js` that sits next to this report.

## 1. What the UI offers (what the user sees)

Navigating to `/plushie/1--v1/print` shows:

1. **Right‑hand column (`.plushie-info` / `pattern-info-container`):**
   - `<h1>Print</h1>`
   - A **Page Size** dropdown (options: `A3`, `A4`, `letter`, `legal`).
   - A **Print Pattern** button (icon `print`).
2. **Main area (`.plushie-render`):** a paginated preview of the sewing pattern — a title/cover page followed by one or more numbered **pattern pages**, each an `<svg class="PagePreview">` that can be clicked to open a full‑screen **lightbox** zoom.
3. On **Print Pattern**, a modal (`Print-InfoBox-Modal`) appears ("While we prepare the Print") that either:
   - asks for a **donation** (PayPal 3 € / 6 € / 9 € / + buttons) with a "Popular choice" hint, or
   - shows a "That's okay / Thank you" page when the user declines/donates,
   - and finally offers the real **Print Pattern** action that calls `window.print()`.

**Output:** `window.print()` prints the whole pattern as full‑bleed pages — the title page first, then each pattern page, one per sheet, portrait, with **zero page margin** (the `@page` rule is injected dynamically).

---

## 2. Runtime context (important for running it locally)

The archived folder is a **static front‑end build only** — there is no backend in this folder. Plushie data is **not** fetched from a server; it is stored client‑side in **IndexedDB** in an object store named `plushies` (auto‑increment key, indexed on `lastModified`).

- Routing: `path: "/plushie/:id/:view?"` renders `hn` (the connected wrapper). `id = +substr(0, indexOf("--"))` → the IndexedDB key (`1`), and the `--v1` suffix is a URL‑friendly slug of the plushie name used by the **Save to File** function.
- The home route `/` lists saved plushies and has a **Load** button (file icon) that opens a file picker (`accept=".plush"`).

### How to load `v1.plush` and reach `/print` locally
Because the app reads from IndexedDB, `index.html#/plushie/1--v1/print` will only work after a plushie with key `1` has been imported. The intended flow:

1. Open `index.html` (from the same folder) in a browser. `file://` works for the static assets, but the file picker is the only way in.
2. Use the **Load** button (file icon, top‑right) → select `example file/v1.plush`. The app `JSON.parse`s it, adds it to the `plushies` object store via `k.d`, receives the new auto‑increment key, and `history.replace`s to `/plushie/<key>--<slug>/overview`.
3. Click **Print** in the left menu (or edit the URL to `/plushie/<key>--v1/print`).

> Note: if key `1` is already occupied, the imported file gets a different key — just use whatever slug/path the app redirects to. The code is identical for every plushie.

> Caveat: the app pre‑loads any **marking images** (`marking[].node = new Image(); src = img`) before rendering, so a `.plush` with markings needs valid `img` data‑URLs (see `v1.plush`).

## 3. Route / view wiring

- Router: `<Route path="/plushie/:id/:view?" component={hn}/>` (and `exact path="/"` → landing).
- `hn` (connected, `Object(C.f)(hn)`):
  - `getFileKey()` → `+id.substr(0, id.indexOf("--"))` (IndexedDB key).
  - `changeView(view)` → `history.replace("/plushie/"+id+"/"+view)`.
  - Reads `view` from `location.pathname` (last path segment).
  - Renders header (`Ae`, with `save`, `name`, `view`) + left menu (`Ee`) + the view switch (`un`).
- `un` (the view switch) maps:
  - `overview → Ue`, **`print → Et`**, `size → st`, `markings → Vt`, `pattern → nn`, `colors → cn`, default → `ln` ("No Content defined this view").
- Left menu (`Ae`, Semantic UI `Menu`): items Overview / Pattern / Colors / Markings / Size / Print; the Print item sets `name:"print", active:"print"===view`.

So the **`Et` component is the entire `/print` view**.

---

## 4. The `/print` view — component anatomy

### 4.1 `Et` — the print view container (page ~4662)
State: `{ pageSize: "A4", pdf: null, scale: null }`.

- **`componentDidMount`:** `Nt("A4")` (injects `@page` CSS) and `createPDF(plushie, "A4")`.
- **`createPDF(plushie, pageSize)`:** `setTimeout(() => setState({ pdf: vt(plushie, pageSize) }), 50)`. Deliberately deferred so the "Generating Pattern" spinner shows while the heavy packing runs.
- **`updatePageSize(e)`:** `setState({ pageSize: e, pdf: null })`, then `Nt(e)` (rewrite `@page` size) and `createPDF(plushie, e)`.
- **`recalculateScale()`:** computes a fractional `--scale` so the pages fit in the on‑screen `rendererRef` box (called on mount, on `resize`, and when `pdf` changes). This is **screen‑only**; print ignores it.
- **render:**
  - Left: `dt` (the Print InfoBox) with `pageSize`, `updatePageSize`, `pdf` (truthy/falsy drives button enabled/loading), `name`.
  - `div.plushie-render` with `style={{ lineHeight:"0", "--scale": scale ? (100*scale)+"%" : "100%" }}`.
  - If `pdf` is ready (`scale && pdf`): render `<At plushie size={pdf.size}/>` (title page) + `pdf.pages.map(p => <kt plushie content={p} getConnectedPatterns={pdf.getConnectedPatterns} size={pdf.size}/>)`.
  - Else: a "Generating Pattern" loader.

### 4.2 `dt` — the Print InfoBox / sidebar (page ~3440)
State: `{ preparePrint: false, supported: null }`.

- **Page Size** select: options built from `Object.keys(ut)` (`A3/A4/letter/legal`), `defaultValue=this.props.pageSize`, `onChange=handlePageSizeChange` → `props.updatePageSize(value)`.
- **Print Pattern** button (`basic:!pdf, disabled:!pdf, loading:!pdf`) → sets `{ preparePrint:true, supported:null }` (opens the modal).
- **Modal (`Print-InfoBox-Modal`)** driven by `preparePrint`:
  - Header: "While we prepare the Print"; image `patternIllustration.svg` or `thankYou.svg` depending on `supported`.
  - `supported===null`: donation pitch + PayPal `<a>` buttons (3/6/9/+ €, all `mail@plushify.net`, EUR, "Give 3€" etc.). Each donate link's `onClick` just does `setTimeout(()=>setState({supported:true}),200)` — i.e. **clicking a PayPal link fakes "supported"** (no server verification). There is also a "I do not want to support Plushify" button → `setState({supported:false})`.
  - `supported===false`: "That's okay" + "Your pattern is now ready for print!" + **Print Pattern** button.
  - `supported===true`: "Thank you! Your support really makes a difference ❤️" + "Your pattern is now ready for print!" + **Print Pattern** button.
  - Both final **Print Pattern** buttons do: `setState({preparePrint:false, supported:null})` then `setTimeout(()=>window.print(), 50)` (modal closes, a tick for layout, then print).
- **`printPattern()` (also in `Et`'s handler):** `pdf && window.print()`.
- Bottom donation links (PayPal 3/6/9/+ €) are always shown under the modal footer too.

> **Gating note:** the print action is only ever *gated behind a soft "support" interstitial*, and the supported flag is set optimistically on any donate‑button click. `window.print()` itself only requires `pdf` to be truthy (i.e. packing finished). There is no real paywall.

### 4.3 `vt(plushie, pageSizeLabel)` — the print generator (page ~3853)
This is the heart of `/print`. It returns the object stored as `state.pdf`:

```
{
  pages: [...],      // one entry per printed sheet, after bin-packing
  size:  { label, width, height },  // printable area of the sheet, in cm
  plushie,           // passthrough
  getConnectedPatterns: xt(faces, pattern)  // faces<->pattern adjacency helper
}
```

Steps (all fed through the `.map` chain at lines ~3974–4133):

1. `scale = He(plushie)` (see §5.1) — converts pattern UV/pixel units to the chosen plushie physical size in **cm**.
2. Take only **unique** pieces: `pattern.filter(e => typeof e.linkedWith === "undefined")` (symmetrical mirror duplicates were auto‑detected and linked, so the print only carries the canonical side).
3. `_e(piece, faces, patternCoordinates)` (see §5.2) → `{ originalPiece, edge:[ [ {originalIdx, coordinates:[x,y]} … ] … ] }` (closed edge loops).
4. `filter(edge.length)` — skip pieces with no cut edge.
5. Normalize each piece so its bounding min → `(0,0)` (translate).
6. If `width > height`, rotate 90° (set `rotated:true`).
7. Multiply every coordinate by `scale` (`n` = cm scale) so pattern is in real cm.
8. `largestRect = LargestRect(edge[0] mapped coords + offset)` — biggest axis‑aligned rectangle that fits the piece outline (used for label/arrow placement).
9. Offset by `a = (settings.seamAllowance||0)/10` cm, then:
   - `svgPath = gt(edge)` — the `M…L…Z` solid path string.
   - using **clipper‑lib**: `ScaleUpPaths(coords,1000)`, `ClipperOffset(AddPaths, jtRound, MiterLimit=2, ArcTolerance=.25)`, `Execute(offset, a*1000)`, `ScaleDownPaths(…,1000)`, `gt(...)` → the **seam‑allowance outline** (solid light‑gray, `#aaa`).
10. **Bin‑pack** into pages (see §5.3).
11. Final `size = { width: pageWidth - 2*mt, height: pageHeight - 2*bt }` with `mt=bt=0.8`.

## 5. Core algorithms

### 5.1 `He(plushie)` — model↔pattern scale factor (page ~2707)
Computes the physical size of the pattern relative to the plushie's chosen `size` (cm):

```
scale = size / (zMax - zMin) * sqrt(modelArea / uvArea)
```

- `modelArea` = sum of triangle areas in 3D (cross‑product), per face.
- `uvArea` = sum of triangle areas in the 2D UV/pattern plane (shoelace formula), per face.
- `size` = plushie height in cm (e.g. `50` in `v1.plush`).
- `zMax/zMin` = model's Z range.

So a piece's edge coordinates in UV space are converted to **centimetres** on the printed sheet, scaled so that the whole plushie is `size` cm tall. This is why the same model at different sizes fills pages differently.

### 5.2 `_e(piece, faces, patternCoordinates)` — edge extraction (page ~2636)
- For each face of the piece, map to the face descriptor and keep only faces with `seamInfo !== 0`.
- `seamInfo` encodes *which* triangle edges are real cut seams:
  - `1:[0,1]`, `2:[1,2]`, `3:[0,1,2]`, `4:[2,0]`, `5:[2,0,1]`, `6:[1,2,0]`, `7:[0,1,2]` (default → `[]`).
- That yields a list of **edge segments** (as index paths). `Ve(segments)` stitches them into ordered closed loops; `Be(edge, start)` finds the loop that connects at a given endpoint.
- Result edge = `[[{ originalIdx, coordinates:patternCoordinates[originalIdx] } … ] …]` — one closed loop per seam boundary.

Faces with `seamInfo=0` are interior seams that are *not* cut (they stay connected), so they don't create pattern outlines.

### 5.3 Bin packing into pages (inside `vt`, page ~3862–3972)
A **guillotine / first‑fit** packer against a fixed page box `{ width, height }`:

- Pieces are pre‑sorted by height (largest first).
- `availableSpaces` starts as `[]`, `pages` as `[]`, `edgeCounter=1`.
- For each piece:
  - Compute its bounding box `w = maxX+2*a`, `h = maxY+2*a` (with `a` = seam allowance, so the allowance is reserved).
  - **First‑fit:** find the first space whose `size[0]>=w && size[1]>=h`.
  - If found: push `{piece, offset: space.offset}` into that page's pieces, remove the space, and call `yt(space, [w,h])` to **split the leftover space** into two smaller spaces (guillotine). `yt` picks the split orientation that minimizes the worst leftover (see page ~4200).
  - If **no space fits**, start one or more new pages by **tiling** the piece across a grid:
    - `cols = ceil((pieceW+2a)/pageW)`, `rows = ceil((pieceH+2a)/pageH)`,
    - creates `cols×rows` pages, each containing the piece offset by `[-col*pageW, -row*pageH]`,
    - computes `neighbors` via `Ot(edgeCounter, cols, rows, col, row)` (top/bottom/left/right neighbour page indices),
    - each page also gets leftover corner spaces from `yt`.
- Every page object: `{ pieces:[{piece, offset}], neighbors:{top,bottom,left,right} }`.

`Ot` builds the neighbour index map (base‑36 of `edgeCounter`); neighbour indices are printed on the page edges so the sewer can see which page to tape the next sheet to.

### 5.4 `yt(space, cut)` — guillotine split (page ~4200)
Chooses orientation and returns two sub‑spaces representing the free area after placing a `cut`‑sized box at the space origin:

```
if ((spaceW-cutW)*cutH < (spaceH-cutH)*cutW)
  → split into [ right remainder (spaceW-cutW × cutH), bottom remainder (spaceW × spaceH-cutH) ]
else
  → split into [ right remainder (spaceW-cutW × spaceH), bottom-left remainder (cutW × spaceH-cutH) ]
```

(The branch condition compares the two possible 2‑rectangle partitions and picks the one that leaves the *less‑slivered* free region — a classic guillotine heuristic.)

### 5.5 Rendering one page — `kt` (page ~4222) and its helpers
`kt({content, size, plushie, getConnectedPatterns})` produces:

```
<svg class="PagePreview" style="--printWidth:{size.width}cm;--printHeight:{size.height}cm"
     viewBox="0 0 {size.width} {size.height}" preserveAspectRatio="xMidYMid meet">
  {content.pieces.map(piece => <Fragment>
      <Mt piece offset plushie getConnectedPatterns/>   // cut marks (circles + .print-cut-tick) + edge-pair labels
      <It piece offset plushie/>                         // black cut line + gray allowance
      <Pt piece offset plushie/>                         // markings
      <St piece offset/>                                 // piece NAME label
      <zt piece offset/>                                 // fur-direction "Stretch/Nap" arrows
  </Fragment>)}
  {neighbors: 4x <line className="print-neighbor-line"> + base36 numbers, rotated 180/90/-90 to read along the edge}
</svg>
```

- **`Mt`** (page ~4328): for each edge loop, finds a start vertex and draws **cut marks** — a black circle `r=0.1` at each seam vertex, plus small grey tick **lines** (`className="print-cut-tick"`, stroke `#666`, `strokeWidth:0.04`) when seam allowance > 0 (the tick is angled by bisecting the two edge directions). Also writes **edge‑pairing labels**: the names of the connected pieces, laid along the seam via `<textPath>` on a hidden `<path>` so the text follows the cut line (shown only when there's more than one connected piece).
- **`It`** (page ~4495): draws the piece as `<path stroke="black" strokeWidth="0.05" fill="white">` (the solid cut line), and if `seamAllowance > 0`, an extra `<path stroke="#aaa" strokeWidth="0.04" fill="none">` = the offset outline (the seam allowance). Coordinates are in **cm** units (SVG user units = cm since viewBox is `0 0 W H` with W/H in cm and the print size is set in cm).
- **`Pt`** (page ~4434): stamps each **marking instance** whose `piece` matches this piece (`o.piece===index || pattern[o.piece].linkedWith===index`) as `<image>` with `width/height = instanceScale * markingSize * scaleFactor(cm)`, rotated/mirrored/scaled, at `opacity:0.5`. If the piece was auto‑rotated (`e.rotated`), the marking placement/rotation is corrected accordingly.
- **`St`** (page ~4512): the **piece name** `<text>` at the center of `largestRect`, auto‑shrunk via `getComputedTextLength()` if too wide, rotated to `largestRect.angle`, and nudged up when the rect is tall.
- **`zt`** (page ~4531): only if `typeof piece.originalPiece.rotation !== "undefined"` (piece has a fur direction) — a small **Stretch / Nap** compass (an arrow path + labels rotated to the fur direction), used to tell the sewer the napping/stretch axis.
- **Neighbour markers:** a 0.03‑width black **line** (`className="print-neighbor-line"`) along each populated edge and a centered base‑36 number (rotated to read along the sheet edge) — tells which neighbouring page continues that seam.

> **Class names on page elements.** The original build leaves almost every SVG child inside `.PagePreview` unclassed (styling is hardcoded per element). During this analysis the bare `<line>` elements were given functional class names in the bundle (patched in both `js/js-main.f9627012.chunk.js` and `_beautified_main.js`; the untouched original is kept as `js/js-main.f9627012.chunk.bak.js`):
>
> | Class | Element | Where | Meaning |
> |-------|---------|-------|---------|
> | `print-neighbor-line` | `<line>` ×4 | `kt` (~4276–4324) | page‑edge continuation line marking where the pattern runs onto the neighbouring tiled sheet (top/bottom/left/right), drawn together with the base‑36 neighbour page number |
> | `print-cut-tick` | `<line>` ×n | `Mt` (~4361) | short angled tick at each cut vertex indicating the seam‑allowance direction; only rendered when `settings.seamAllowance > 0` |
>
> Everything else keeps inline attributes: cut line `It` = `stroke:rgb(0,0,0)` / `0.05`, allowance outline = `#aaa` / `0.04`, vertex circles = black `r:0.1`, neighbour page numbers = `stroke:#000` / `0.06` with `fill:transparent` (outline text).

Clicking a `.PagePreview` clones it into a **lightbox** overlay (page ~4231): it animates the cloned node from the original bounding rect to full‑screen over a dark backdrop, then removes itself on click.

### 5.6 Title page — `At` (page ~4563)
Rendered before the pattern pages:
- `useState` holds a **3D thumbnail** generated by mounting a tiny three.js scene (components `U` / `L` / `D` / `F`) and reading `canvas.toDataURL("image/png")`.
- `<div class="TitlePage" style="--printWidth:{w+.2}cm;--printHeight:{h}cm">` with:
  - `<h1>{name}</h1>`
  - a "Made With Plushify" badge `<svg>` (path + text `stroke:#5829bb`)
  - `<img src={thumbnail}>`
  - `<h2>Sewing Pattern</h2>`, `<p>{Math.round(size)} cm</p>`
  - `<footer>`: `| www.plushify.net |` + "Plushify is Copyright © 2022 Sebastian Stamm".
- `.TitlePage` is `display:none` on screen and `display:block!important` **only inside `@media print`**, so it becomes the cover sheet.

---

## 6. CSS specifically for print (css-main chunk)

```
@media print {
  .menu, .plushie-info { display: none !important; }
  .plushie-render      { position: absolute; top: 0; left: 0; }
  .PagePreview         { display: block !important;
                         width:  var(--printWidth);
                         height: var(--printHeight);
                         outline: none !important; }
}
.TitlePage { display: none;
             width: var(--printWidth); height: var(--printHeight);
             padding: 2cm; text-align: center; ... }
@media print { .TitlePage { display: block !important; } }
```

Plus the screen styles for the preview:
```
.PagePreview { height: calc(var(--scale)); cursor: pointer; outline: 1px solid #ddd; }
.PagePreview.lightbox { position:absolute; text-align:center; z-index:2; transition:all .5s; }
.PagePreview.lightbox .PagePreview { background:#fff; height:100%; }
```
And the layout scaffolding: `.plushie-content` is a flex row (`flex:1 1 auto; height:calc(100vh - 40px)`), `.plushie-info{width:25em !important}` on the left, `.plushie-render{flex:1 1 auto}` on the right.

The **dynamic `@page`** is injected at runtime by `Nt()` (page ~4653):

```
e.innerHTML = "@page { margin: 0; size: A4 portrait; }"            // first call
// then, on page-size change:
e.innerHTML = "@page { margin: 0; size: " + label + " portrait; }" // label = A3/A4/letter/legal
```

So the sheet is forced to `margin:0` **portrait** of the selected `@page` size; the print is a true full‑bleed paginated document with no browser margin bars.

## 7. Page sizes & units

- Every coordinate is **centimetres**. The SVG `viewBox` is `0 0 width height` and the print CSS sets the element's `width/height` in cm → 1 SVG user unit = 1 cm on paper.
- `ut` (page ~3428) — printable w×h per paper (already trimmed by ~0.2 cm from the nominal ISO/letter size):

| label    | width (cm) | height (cm) | nominal sheet |
|----------|-----------:|------------:|---------------|
| `A3`     | 29.5       | 41.8        | A3 (29.7×42)  |
| `A4`     | 20.8       | 29.5        | A4 (21×29.7)  |
| `letter` | 21.4       | 27.7        | US Letter     |
| `legal`  | 21.4       | 35.4        | US Legal      |

- Inner margin constants:
  - `mt = 0.8`, `bt = 0.8` — the packing box is `{width: page.width - 2*mt, height: page.height - 2*bt}`.
  - `wt = 0.8`, `Ct = 0.8` — used in `kt` as the piece **offset** and neighbour‑marker inset, giving ~0.8 cm of white margin per sheet.
- Seam allowance is stored in **mm** in `settings.seamAllowance` and divided by `10` → cm everywhere (`a = (settings.seamAllowance||0)/10`).

---

## 8. Data model (`.plush` JSON) that feeds `/print`

Top‑level keys (from `v1.plush`, 1.7 MB):

- `nodes` — `[[x,y,z],…]` 3D vertex positions (normalized ~0..1).
- `faces` — `[{nodes:[3], patternCoordinateIdx:[3], seamInfo:0..7}]` (triangle mesh + which edges are seams).
- `pattern` — array of pieces; `pattern[i] = {faces:[…]}`. Pieces can be **mirror‑linked**: `pattern[i].linkedWith = j` (auto‑detected symmetric duplicate via `se/oe/ce` similarity checks). Print only renders the *unlinked* canonical pieces.
- `patternCoordinates` — `[[x,y],…]` 2D UVs referenced by `patternCoordinateIdx`.
- `marking` — user markings: `{ img (dataURL), width, height, instances:[{piece,x,y,scale,rotation,mirror}] }`; `x/y` are 0..1 UV positions. Pre‑loaded as `Image` objects (`pn()`).
- `name`, `color` (array of hex), `size` (cm, e.g. `50`), `settings:{ seamAllowance:Number(mm) }`, `lastModified`.

`v1.plush` example values: `size=50`, `settings.seamAllowance=6` (6 mm), `pattern[0]` referencing ~140 faces.

---

## 9. Behavior notes, edge cases, and observations

1. **Print gating is soft.** `window.print()` fires as long as `pdf` is truthy. The `supported` flag is set to `true` merely by *clicking* a PayPal donate link (a 200 ms `setTimeout`), and the "I do not want to support" path also ends in a working Print button. The donation interstitial is a nudge, not a paywall.
2. **Async & deferred compute.** `createPDF` wraps `setState` in a 50 ms `setTimeout`, and the packer runs synchronously on the main thread — on a big plushie this can briefly block the UI, which is why the "Generating Pattern" spinner exists. `recalculateScale` is called on `pdf` change and `resize` only.
3. **"Generating Pattern" state:** until `pdf` is non‑null the main area shows `<Loader inverted size="huge">Generating Pattern</Loader>`; the sidebar Print button is disabled/loading.
4. **Page‑size change rebuild.** `updatePageSize` sets `pdf:null` first (flashes the loader) then regenerates, and rewrites the injected `@page` rule to the new label.
5. **Mirrored pieces are deduped** by construction: the packer starts from `pattern.filter(e => typeof e.linkedWith === "undefined")`. The printed pattern therefore contains only the canonical side of each symmetrical pair; the user is expected to cut twice.
6. **Faces with `seamInfo=0` don't produce outlines** — they're interior seams that remain uncut.
7. **Pieces larger than a page are tiled** across multiple sheets (the grid branch), each tile tagged with neighbour indices so the sewer can reassemble.
8. **Seam‑allowance outline is a true offset polygon** computed with Clipper (integer scaling ×1000), so corners are rounded (`jtRound`) with `MiterLimit 2` / `ArcTolerance 0.25`.
9. **Markings are re‑projected** onto each printed piece with the same `He` centimetre scale and, if the piece got the 90° auto‑rotate, the marking position/rotation is corrected.
10. **Piece name auto‑fit** uses `getComputedTextLength` on mount (a `useEffect`), so long names shrink to the `largestRect` width.
11. **No PDF library is used** — output is browser‑print DOM (SVG), not a generated static PDF. The "export" is the print dialog; there is no downloadable `.pdf`/`.svg` file in this archive (unlike the `.dst` embroidery export, which *is* a download via `saveAs`).

### Potential issues worth flagging
- **`supported` auto‑true on donate click** is not verified; if PayPal is blocked/closed the user still ends at the print step. (Intentional UX per the source.)
- **`@page { size: <label> }`** uses named paper sizes; custom page sizes aren't offered.
- **`recalculateScale`** only ever *decreases* scale; the on‑screen preview can subtly clip in very small containers. Print layout is unaffected because print overrides width/height directly.
- `Mt` generates `<path>`/`<textPath>` ids via `Math.random().toString(36)` — non‑deterministic but collision‑safe in practice.
- **Markings pre‑load (`pn`)** gates reaching any view incl. `/print`: if a marking `img` is a broken data URL, the load promise never settles (it only resolves when all `Image` loads fire).

## 10. Local run instructions (with this archive)

Since there's no server, use the app's own import path:

1. Serve or open the folder so `index.html` + `js/` + `css/` resolve (`file://` is usually fine; if it blocks anything, run `npx serve .` from `D:\source_code\plushify\plushify.net-old_archived`).
2. Load the app → click **Load** (file icon) → choose `example file\v1.plush`.
3. The app imports it into IndexedDB and redirects to `/plushie/<key>--<slug>/overview`. Click **Print** in the left menu (or set the URL to `/plushie/<key>--v1/print`).
4. Pick a Page Size, click **Print Pattern**, click through the support interstitial; the final **Print Pattern** opens the browser print dialog (`window.print()` fires once `pdf` is ready).

Alternatively, if you already have key `1` in IndexedDB (first import on a fresh profile), `index.html#/plushie/1--v1/print` works directly.

---

## 11. Line index (beautified app bundle `_beautified_main.js`, same folder as this report)

| Symbol | Beautified lines | What it is |
|--------|-----------------:|------------|
| `ut`               | 3428–3431 | page-size cm table (`A3/A4/letter/legal`) |
| `ht`               | 3432–3440 | dropdown options from `Object.keys(ut)` |
| `dt` (Print InfoBox) | 3440–3851 | sidebar: page select + Print button + support modal + donate links |
| `vt` (print generator) | 3853–4141 | edge build → scale → largestRect → outline/offset → bin‑pack → `{pages,size,…}` |
| `He`               | 2707–2738 | model↔pattern cm scale factor |
| `_e`               | 2636–2684 | piece → edge loops from `seamInfo` |
| `Ve` / `Be`        | 2685–2706 | loop stitching helpers |
| `gt`               | 4142–4155 | `M/L/Z` SVG path string |
| `xt`               | 4156–4190 | face↔pattern adjacency (for edge labels) |
| `Ot`               | 4191–4199 | neighbour indices for tiled pages |
| `yt`               | 4200–4219 | guillotine space split |
| `kt` (page render) | 4222–4327 | one pattern page `<svg class="PagePreview">`, lightbox |
| `Mt`               | 4328–4433 | cut marks + curved edge‑pairing labels |
| `Pt`               | 4434–4494 | stamp markings onto piece |
| `It`               | 4495–4511 | black cut line (`svgPath`) + gray seam‑allowance offset (`outline`) |
| `St`               | 4512–4530 | piece name label (auto‑fit) |
| `zt`               | 4531–4561 | fur‑direction "Stretch/Nap" arrows |
| `At` (title page)  | 4563–4652 | cover page + 3D thumbnail + badge + footer |
| `Nt`               | 4653–4661 | inject `@page {margin:0; size:<label> portrait;}` |
| `Et` (print view)  | 4662–4805 | `/print` container: state pdf/scale/pageSize, createPDF, recalcScale, render |
| `un` (view switch) | 6626–6664 | `case "print": e = Et` |
| `hn` (route comp)  | 6665–6848 | loads plushie from IndexedDB, `changeView`, save, per‑view render |
| `pn`               | 6849–6868 | pre‑load marking images |
| routes             | 6869–6881 | `/plushie/:id/:view?` → `hn` |

Dependencies (in `js-2` vendor chunk): **React 16**, **React‑DOM**, **React Router**, **Semantic UI** (`N.a` modal, `O.a` button, `w.a` header, `x.a` menu, `We.a` form, `m.a` loader, `b.a` text), **three.js** (`E.*`), **clipper‑lib** (`jt.a`: `JS.ScaleUpPaths`, `ClipperOffset`, `JoinType.jtRound`, `EndType.etClosedPolygon`), **largest‑rect** (`pt.a`), and an **IndexedDB helper** (`k.*`: `a` get, `b` list, `d` add).

Also related (not `/print` itself but observed during analysis): the embroidery **`.dst` export** (page ~5561–5844) reuses `He`, and the **pattern editor** (`nn` view) uses the same `_e`/`Ve` edge machinery with a 150‑unit skyline packer (`Ye`, page ~2739).

---

*Analysis produced from the archived production build (minified chunks beautified to recover structure). Line numbers refer to the beautified copies generated during this analysis; they are stable for this exact build.*
