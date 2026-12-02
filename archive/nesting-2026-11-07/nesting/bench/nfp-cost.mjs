// Why the nester does not use no-fit polygons. Reproduces plan §1.
// Run: node nesting/bench/nfp-cost.mjs
//
// Both primitives are quadratic in vertices and much worse on concave shapes, so a
// ~500-pair layout costs tens of seconds *per evaluation* — which is what made the
// previous SVGnest attempt take 45 minutes.
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)
const ClipperLib = require(path.join(here, '../../app/node_modules/clipper-lib/clipper.js'))
const DIR = path.join(here, '../../app/src/features/print/__fixtures__/nest')
const SCALE = 1e6

// upstream's own orbit NFP, loaded verbatim (its IIFE binds to `self`)
globalThis.self = globalThis
new Function(fs.readFileSync(path.join(here, '../SVGnest/util/geometryutil.js'), 'utf8')).call(globalThis)
const GeometryUtil = globalThis.GeometryUtil

const parsePath = (d) => [...d.matchAll(/[ML]\s*(-?[\d.]+)[ ,]+(-?[\d.]+)/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }))
const toClipper = (pts) => pts.map(({ x, y }) => ({ X: Math.round(x * SCALE), Y: Math.round(y * SCALE) }))
const ngon = (n, r = 20, phase = 0) => Array.from({ length: n }, (_, i) => ({ x: r * Math.cos(phase + i * 2 * Math.PI / n), y: r * Math.sin(phase + i * 2 * Math.PI / n) }))
const time = (runs, fn) => { const t0 = performance.now(); for (let i = 0; i < runs; i++) fn(); return (performance.now() - t0) / runs }

console.log('A. cost vs vertex count (regular polygons — no shape noise)')
console.log('   verts   orbit NFP ms   clipper MinkowskiDiff ms')
for (const n of [12, 16, 24, 48]) {
  const A = ngon(n), B = ngon(n, 18, 0.3)
  const runs = n <= 24 ? 5 : 2
  const orbit = time(runs, () => GeometryUtil.noFitPolygon(A.map((p) => ({ ...p })), B.map((p) => ({ ...p })), false, true))
  const mink = time(runs, () => ClipperLib.Clipper.MinkowskiDiff(toClipper(A), toClipper(B), true))
  console.log(`   ${String(n).padStart(5)}   ${orbit.toFixed(1).padStart(12)}   ${mink.toFixed(1).padStart(22)}`)
}

console.log('\nB. cost on the real cut contours (concave, 8-124 vertices)')
for (const name of ['agumon', 'miltank']) {
  const j = JSON.parse(fs.readFileSync(path.join(DIR, `${name}.json`), 'utf8'))
  const contours = j.pieces.map((p) => parsePath(p.outer)).sort((a, b) => b.length - a.length)
  const median = contours[Math.floor(contours.length / 2)]
  const pairs = contours.length * (contours.length + 1) / 2
  for (const [label, A, B] of [['largest', contours[0], contours[1]], ['median', median, contours[Math.floor(contours.length / 2) + 1]]]) {
    const orbit = time(1, () => GeometryUtil.noFitPolygon(A.map((p) => ({ ...p })), B.map((p) => ({ ...p })), false, true))
    console.log(`   ${name.padEnd(8)} ${label.padEnd(8)} ${String(A.length).padStart(3)}+${String(B.length).padStart(3)} v   orbit NFP ${orbit.toFixed(0).padStart(6)} ms   -> ${pairs} pairs = ${(orbit * pairs / 1000).toFixed(1).padStart(7)} s per layout evaluation`)
  }
}
console.log('\n(X the GA needs ~60 evaluations. This is why the nester uses Clipper intersection instead.)')
