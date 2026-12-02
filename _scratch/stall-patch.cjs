// One-shot patch: make the lab's GA stop independent of displayCallback.
//
// Upstream stall: svgnest.js's launchWorkers sets `self.working = false` only in the .then()
// that calls displayCallback. The `return` at svgnest.js:551 (empty placements) and the error
// handlers at :585/:588 bail BEFORE it, so `working` stays true and the setInterval at
// svgnest.js:233 skips every later tick — the GA is dead but keeps consuming budget. Measured
// on agumon/yard-2: placed 24/24 in 2 bins, fitness never improved, displayCallback never
// called, run ended at the 600 s safety net (600984 ms) instead of the step budget.
const fs = require('fs');
const lab = 'd:/source_code/plushify/sdd-workspace/nesting-lab';
const file = lab + '/main.mjs';
const raw = fs.readFileSync(file, 'utf8');
const eol = raw.includes('\r\n') ? '\r\n' : '\n';
let src = raw;

// 1. Progress callback: tick a watchdog. Each progressCallback call is one setInterval tick
//    (svgnest.js:239) — if no displayCallback (=> step) happened since the last tick, the GA
//    is stalled and no amount of waiting will produce one.
const oldProgress = '        if (best !== null && steps >= maxSteps) finish();';
const newProgress = [
  '        if (best !== null && steps >= maxSteps) finish();',
  '        // Stall watchdog: progressCallback fires once per setInterval tick (svgnest.js:239),',
  '        // displayCallback once per evaluated individual. If a tick lands with no new step,',
  '        // the GA is wedged (working never reset) and waiting longer cannot help.',
  '        if (steps === lastTickSteps) { stalledTicks++; if (stalledTicks >= 20) finish(); }',
  '        else stalledTicks = 0;',
  '        lastTickSteps = steps;',
].join('\n');
if (!src.includes(oldProgress)) throw new Error('progress stop line not found');
src = src.replace(oldProgress, newProgress);

// 2. Watchdog state.
src = src.replace('    let steps = 0;',
  '    let steps = 0;\n    // Stall watchdog state: steps seen at the previous progressCallback tick, and how\n' +
  '    // many consecutive ticks have produced no new step (20 ticks x 100 ms = 2 s of no GA).\n' +
  '    let lastTickSteps = -1, stalledTicks = 0;');

// 3. Report the stall instead of pretending it was a timeout.
src = src.replace("        : { error: error || 'no placement produced before timeout', numPlaced: 0, numParts: fixture.cuts.length, utilization: 0, binW, binH, elapsedMs });",
  "        : { error: error || (settledByStall ? 'GA stalled (no progress in 2 s)' : 'no placement produced before timeout'), numPlaced: 0, numParts: fixture.cuts.length, utilization: 0, binW, binH, elapsedMs });");
src = src.replace('      settled = true;\n      try { window.SvgNest.stop(); } catch { /* noop */ }',
  '      settled = true;\n      try { window.SvgNest.stop(); } catch { /* noop */ }\n      settledByStall = settledByStall || stalledTicks >= 20 && best === null;');
src = src.replace('    let lastTickSteps = -1, stalledTicks = 0;',
  '    let lastTickSteps = -1, stalledTicks = 0, settledByStall = false;');

if (src === raw) throw new Error('no changes applied');
for (const need of ['stalledTicks', 'settledByStall', 'lastTickSteps']) {
  if (!src.includes(need)) throw new Error('missing: ' + need);
}
fs.writeFileSync(file, src);
console.log('main.mjs patched: GA stall watchdog (20 idle ticks = 2 s) + distinct error');
