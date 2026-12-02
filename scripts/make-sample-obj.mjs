// Regenerate the bundled sample: node scripts/make-sample-obj.mjs public/samples/sample-plush.obj
//
// The sample has to be a UV-unwrapped plush, not just a closed mesh: processObj() rejects any face
// corner without a texture index and turns every UV island into a pattern piece. So each piece here
// is drawn flat (that footprint becomes its UV island and its printed outline) and then lifted onto
// an arch for the 3D preview.
import { writeFileSync } from 'node:fs'

const [out] = process.argv.slice(2)
if (!out) throw new Error('usage: node scripts/make-sample-obj.mjs <output path>')

const SEGMENTS = 16 // steps around each piece; a step is taken on every ring
const RINGS = 4     // rings between a piece's centre and its rim
const DOME = 0.35   // dome height as a fraction of radius, so every piece bends by the same amount
// [name, flat centre in cm, circumradius in cm]; centres stay farther apart than the two radii plus
// 1 cm, so no two footprints touch and every piece is found as its own island.
const PIECES = [
  ['body', 0, 0, 4],
  ['head', 0, 10, 3.5],
  ['ear-left', -7, 17, 2],
  ['ear-right', 7, 17, 2],
  ['arm-left', -11, 5, 2.25],
  ['arm-right', 11, 5, 2.25],
  ['leg-left', -7, -9, 2.5],
  ['leg-right', 7, -9, 2.5],
  ['tail', 0, -15, 1.5],
]

// flat footprint coordinate of one ring/step, in centimetres on the layout sheet
const flatOf = ([, centreU, centreV, radius], ring, step) => {
  const angle = (step * 2 * Math.PI) / SEGMENTS
  const distance = (ring * radius) / RINGS
  return [centreU + Math.cos(angle) * distance, centreV + Math.sin(angle) * distance]
}

const bounds = { minU: Infinity, minV: Infinity, maxU: -Infinity, maxV: -Infinity }
const track = (u, v) => {
  bounds.minU = Math.min(bounds.minU, u); bounds.maxU = Math.max(bounds.maxU, u)
  bounds.minV = Math.min(bounds.minV, v); bounds.maxV = Math.max(bounds.maxV, v)
}
PIECES.forEach((piece) => {
  for (let ring = 0; ring <= RINGS; ring++) {
    for (let step = 0; step < SEGMENTS; step++) track(...flatOf(piece, ring, step))
  }
})
// one sheet scale for the whole layout, so UV area ratios stay comparable between pieces
const span = Math.max(bounds.maxU - bounds.minU, bounds.maxV - bounds.minV)

const positions = []
const uvs = []
const faces = []

PIECES.forEach((piece) => {
  const [name, , , radius] = piece
  const base = positions.length
  // centre vertex first, then rings outward, so every face references only earlier vertices
  for (let ring = 0; ring <= RINGS; ring++) {
    const steps = ring === 0 ? 1 : SEGMENTS
    for (let step = 0; step < steps; step++) {
      const [u, v] = flatOf(piece, ring, step)
      positions.push([u, radius * DOME * (1 - (ring / RINGS) ** 2), v])
      // islands stay separate because every piece owns its own vertex/UV range; the 0.01 padding
      // just keeps each coordinate inside [0.01, 1.01]
      uvs.push([(u - bounds.minU) / span + 0.01, (v - bounds.minV) / span + 0.01])
    }
  }
  const at = (ring, step) => base + (ring === 0 ? 0 : 1 + (ring - 1) * SEGMENTS + (step % SEGMENTS))
  for (let step = 0; step < SEGMENTS; step++) faces.push([at(0, 0), at(1, step), at(1, step + 1)])
  for (let ring = 1; ring < RINGS; ring++) {
    for (let step = 0; step < SEGMENTS; step++) {
      faces.push([at(ring, step), at(ring, step + 1), at(ring + 1, step + 1), at(ring + 1, step)])
    }
  }
  console.log(`${name}: ${positions.length - base} vertices`)
})

const offset = (min) => ((-min / span) + 0.01).toFixed(4)
const header = [
  '# Sample plush - a cut-out template, not a stitched solid.',
  `# ${PIECES.length} domed discs (${PIECES.map(([label]) => label).join(', ')}) laid out like fabric pieces on a bench in`,
  '# the horizontal X/Z plane, standing up in Y. Units are centimetres: 4 rings per piece, 16 steps',
  '# around, dome height 0.35 x radius, so every piece bends by the same proportion.',
  '# Each piece is one UV island copied from its flat footprint on one shared sheet scale',
  `# (u = x / ${span.toFixed(1)} + ${offset(bounds.minU)}, v = z / ${span.toFixed(1)} + ${offset(bounds.minV)}), so the printed outline is the`,
  '# outline seen from above and the 3D/UV area ratios differ only by the bend, a few percent.',
  '# Regenerate with: node scripts/make-sample-obj.mjs public/samples/sample-plush.obj (from app/).',
]

writeFileSync(out, [
  ...header,
  'o sample_plush',
  ...positions.map(([x, y, z]) => `v ${x.toFixed(4)} ${y.toFixed(4)} ${z.toFixed(4)}`),
  ...uvs.map(([u, v]) => `vt ${u.toFixed(6)} ${v.toFixed(6)}`),
  ...faces.map((corners) => `f ${corners.map((index) => `${index + 1}/${index + 1}`).join(' ')}`),
  '',
].join('\n'))
console.log(`${out}: ${positions.length} v, ${uvs.length} vt, ${faces.length} f, sheet ${span.toFixed(1)} cm`)
