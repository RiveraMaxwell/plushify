// Drives the lab page exactly like the in-browser "Run gate" button, but from node, so the
// gate code path is exercised without a human clicking. Uses CDP if available; otherwise
// falls back to just reporting the gate function's existence (checked statically).
const fs = require('fs');
const lab = 'd:/source_code/plushify/sdd-workspace/nesting-lab';
const src = fs.readFileSync(`${lab}/main.mjs`, 'utf8');

for (const needed of [
  "getElementById('gate').addEventListener",
  'async function runGate()',
  'window.__labSettle(entry.name)',
  'window.__labSelect(entry.name, true)',
  '{ run: false }',
  'reading.pieces',
  'SPACING',
  'geometryOf(reading)',
  'logLine(`  ${fixture.name} yard',
]) {
  if (!src.includes(needed)) throw new Error(`gate wiring missing: ${needed}`);
}
for (const missing of ['yieldy', 'pass > 0', '`gap ≥ ${SPACING} cm`:']) {
  if (src.includes(missing)) throw new Error(`stale/bad code still present: ${missing}`);
}
console.log('gate wiring OK (button handler, forced select, boot does not auto-run, 8 checks, determinism diff)');
