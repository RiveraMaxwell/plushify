// Smoke test for the vendored sparrow wasm: the real bridge, the real instance JSON, in Node.
// jsdom has no WebAssembly, so the lab's unit tests drive a stand-in solver; this proves the
// Rust→JS contract itself — the export signature, the 0.8.3 JSON schema, and the strip's
// coordinate semantics (fixed height = across, growth = along) that `runLab.ts` maps from.
import { readFile } from 'node:fs/promises'

// The bridge's logger posts to `globalThis` (a worker-only concern in the app); Node has none.
globalThis.postMessage = () => {}

const pkg = new URL('../app/src/features/lab/sparrow/pkg/sparrow_lab_wasm.js', import.meta.url)
const wasmPath = new URL('../app/src/features/lab/sparrow/pkg/sparrow_lab_wasm_bg.wasm', import.meta.url)

const glue = await import(pkg)
await glue.default({ module_or_path: await readFile(wasmPath) })

const square = (id, demand, at) => ({
  id, demand, allowed_orientations: [0], min_quality: null,
  shape: { type: 'simple_polygon', data: [[at, 0], [at + 10, 0], [at + 10, 10], [at, 10]] },
})

// The lab's yard shape: a 148 cm usable strip, three 10 cm squares, 0.5 cm clearance, 10 s budget.
const instance = JSON.stringify({
  name: 'smoke', strip_height: 148,
  items: [square(0, 1, 0), square(1, 1, 0), square(2, 1, 0)],
})

const messages = []
const started = Date.now()
glue.run(instance, 10, '42', 0.5, 'standard', (line) => messages.push(JSON.parse(line)), () => false)

const kinds = messages.map((message) => message.type)
const candidates = messages.filter((message) => message.type === 'candidate')
const solution = candidates.at(-1)?.solution

console.log(`thread_count: ${glue.thread_count()}`)
console.log(`messages: ${kinds.join(', ')}`)
console.log(`wall: ${((Date.now() - started) / 1000).toFixed(1)} s`)

if (!solution) {
  console.error('FAIL: no feasible layout was reported')
  process.exit(1)
}

const placed = solution.layout.placed_items
console.log(`strip_width: ${solution.strip_width.toFixed(2)} cm (one square deep + 0.5 cm edge allowances = 11)`)
console.log(`density: ${(solution.layout.density * 100).toFixed(1)}%  run_time_sec: ${solution.run_time_sec}`)
for (const item of placed) {
  const [along, across] = item.transformation.translation
  console.log(`  item ${item.item_id}: along ${along.toFixed(2)}, across ${across.toFixed(2)}, rotation ${item.transformation.rotation}`)
}

// The contract `runLab.ts` depends on. A strip's fixed dimension is its height and it grows along
// its width, so `translation` is [along the growth, across the fixed height] — three 10 cm squares
// in a 148 cm strip belong side by side across the height, leaving the width one square deep.
const ids = placed.map((item) => item.item_id).sort()
const boxes = placed.map((item) => {
  const [along, across] = item.transformation.translation
  return { along, across }
})
// Two 10 cm squares keep the 0.5 cm clearance when they are 10.5 cm apart on either axis.
const cleared = boxes.every((a, i) => boxes.every((b, j) =>
  i === j || Math.abs(a.along - b.along) >= 10.5 || Math.abs(a.across - b.across) >= 10.5))
const inside = boxes.every((box) => box.along >= 0.49 && box.across >= 0.49 && box.across + 10 <= 148.01)
const rotated = placed.some((item) => item.transformation.rotation !== 0)

const checks = {
  'every item placed once': JSON.stringify(ids) === JSON.stringify([0, 1, 2]),
  'width is one square deep + edge allowances': solution.strip_width >= 10.9 && solution.strip_width <= 11.1,
  'clearance kept between pieces': cleared,
  'pieces inside the strip, off both edges': inside,
  'nap-locked (no rotation)': !rotated,
}
console.log('')
for (const [name, ok] of Object.entries(checks)) console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`)
process.exit(Object.values(checks).every(Boolean) ? 0 : 1)
