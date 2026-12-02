// node probe-geom.mjs - real numbers for the report: what each scene costs, per shell.
// Rebuilds what buildBase does without importing it, because fur-geometry.mjs says
// `import * as THREE from 'three'` and node cannot resolve a bare specifier.
const THREE = await import(
  new URL('../app/node_modules/three/build/three.module.js', import.meta.url).href
);

const fmt = (n) => Math.round(n).toLocaleString('en-US');

const scenes = {
  sphere: () => new THREE.SphereGeometry(1, 64, 48),
  torus: () => new THREE.TorusGeometry(0.85, 0.38, 32, 96),
  box: () => new THREE.BoxGeometry(1.5, 1.5, 1.5, 12, 12, 12),
};

for (const [kind, make] of Object.entries(scenes)) {
  const src = make();
  const indexedTris = src.index.count / 3;
  const indexedVerts = src.attributes.position.count;
  const raw = src.toNonIndexed();
  const verts = raw.attributes.position.count;
  const tris = verts / 3;
  // position, normal, uv, color are per-vertex; aShell is per-instance.
  const perVert = verts * (3 + 3 + 2 + 3) * 4;
  console.log(
    `${kind.padEnd(7)} indexed ${fmt(indexedVerts)}v/${fmt(indexedTris)}t` +
    ` -> non-indexed ${fmt(verts)}v/${fmt(tris)}t` +
    `  x4 attrs = ${fmt(perVert)} B/shell` +
    `  x60 = ${fmt(tris * 60)} tris`,
  );
  src.dispose();
  raw.dispose();
}

const noise = 256 * 256 * 4;
console.log(`\nnoise: 256x256 RGBA8 = ${fmt(noise)} B, with mip chain ~${fmt(noise * 1.34)} B`);
console.log(`aShell: 192 instances x 1 float x 4 B = ${fmt(192 * 4)} B total, ever`);

