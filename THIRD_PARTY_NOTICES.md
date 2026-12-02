# Third-Party Notices

Riverify does not currently ship standalone third-party visual assets.

Runtime and development libraries installed through npm retain their respective
licenses and notices. See `package.json`, `package-lock.json`, and each package's
license metadata for the authoritative dependency list.

## Production geometry

- **clipper-lib 6.4.2** — JavaScript translation of Clipper polygon clipping and
  offsetting; repository: `https://github.com/junmer/clipper-lib`; package license:
  **Boost Software License 1.0 (BSL-1.0)**. It is used only for closed-contour seam
  allowance in `src/features/print/clipperOffset.ts`.
- **@types/clipper-lib 6.4.0** — TypeScript declaration package for the dependency.

## Nesting lab (development only)

- **SVGnest** — no-fit-polygon nesting; repository: `https://github.com/Jack000/SVGnest`; license:
  **MIT**. Three upstream browser scripts are vendored verbatim into
  `src/features/lab/svgnest/vendor/` (`geometryutil.js`, `placementworker.js`, `svgnest.js`) so the
  Lab workspace can run the real NFP callback in a Web Worker; `LICENSE.txt` sits next to the
  originals in `../nesting/SVGnest/`. One behaviour is overridden at load time without touching the
  file: the Size arm nests with `gravity: 'length'`, swapping the two weights in upstream's placement
  score (`rectbounds.width*2 + rectbounds.height` → `width + height*2`) because a bolt's width is
  fixed and its length is what the user pays for — see `svgnest/core.ts`. Nothing in the shipped
  Size or Print workspaces imports it — the worker chunk is only loaded when someone ticks
  *Include SVGnest* in the lab.
- **sparrow** — state-of-the-art 2D irregular strip-packing heuristic; repository:
  `https://github.com/JeroenGar/sparrow`; license: **MIT**. Linked as WebAssembly through the local
  npm workspace package `packages/sparrow-wasm/` (modelled on `sparrow-studio`'s MIT bridge), pinned
  to upstream rev `7f0e10f946f70a86138d3938548a13ee46464f39`. The compiled
  `sparrow_lab_wasm.js`, `sparrow_lab_wasm_bg.wasm` and its `snippets/` ship from that package's
  `pkg/` directory.
- **jagua-rs** — the collision-detection engine sparrow builds on; repository:
  `https://github.com/JeroenGar/jagua-rs`; license: **MPL-2.0**. Linked unmodified at version
  0.8.3, the version the pinned sparrow revision was proven with; no jagua-rs source is modified
  or vendored — only the compiled wasm above carries it.
- **wasm-bindgen** and its generated JS glue — repository:
  `https://github.com/rustwasm/wasm-bindgen`; licenses: **MIT / Apache-2.0**. The generated
  `sparrow_lab_wasm.js` and its `snippets/` are vendored with the wasm above.

## Scene GLB decoding

- **meshoptimizer 1.1.1** — mesh compression and optimization library; repository:
  `https://github.com/zeux/meshoptimizer`; package license: **MIT**. Only its decoder
  (`meshoptimizer/decoder`) is imported, wired into the scene GLB loader in
  `src/features/preview/SceneModel.tsx`, so a scene package whose `scene.glb` uses
  `EXT_meshopt_compression` can be read. The app does not encode or compress geometry with
  it; see `docs/meshoptimizer-evaluation.md` for the measurement behind that.
