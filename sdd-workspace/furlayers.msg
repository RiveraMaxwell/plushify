Fur density and structure drive layered shell rendering

- createFurShell takes the whole FabricFurSettings: density -> 1-8 onion layers
  (round(density/12.5)), structure -> deterministic per-face pile jitter (hash of
  vertex ids, +/-25% max), per-vertex RGBA alpha fading inner layers to 0.6 tips
- displacement along area-weighted smoothed vertex normals (shared vertices stay
  welded; no faceted silhouette cracks); outermost layer sits at exactly
  pileLengthCm / scale so the silhouette invariant is kept
- App.tsx: fur material switches opacity=0.35 -> vertexColors (alpha lives in the
  geometry now); color tinting unchanged via material color + white vertex RGB
- still flag-gated (VITE_FUR_PREVIEW=1) and Color-tool-only; bendDeg remains
  stored-not-visual (documented ceiling)