const fs = require('fs');
const file = 'd:/source_code/plushify/sdd-workspace/nesting-lab/main.mjs';
const raw = fs.readFileSync(file, 'utf8');
const eol = raw.includes('\r\n') ? '\r\n' : '\n';
const lines = raw.split(/\r?\n/);
// Collapse whatever the watchdog body currently looks like into one clean block.
const start = lines.findIndex((l) => l.includes('// Stall watchdog: progressCallback fires'));
if (start < 0) throw new Error('watchdog comment not found');
const closeAt = lines.findIndex((l, i) => i > start && l.trim() === '},');
if (closeAt < 0) throw new Error('progress callback close not found');
lines.splice(start, closeAt - start,
  '        // Stall watchdog: progressCallback fires once per setInterval tick (svgnest.js:239),',
  '        // displayCallback once per evaluated individual. A tick that lands with no new step',
  '        // means the GA is wedged \u2014 svgnest.js launchWorkers only resets `self.working = false`',
  '        // on the displayCallback path, so the early returns at :551/:585/:588 leave it stuck',
  '        // true and every later tick is skipped. Measured on agumon/yard-2: 24/24 placed but',
  '        // split over 2 bins, fitness never improved, and the attempt ran the full 600 s',
  '        // safety net (600984 ms) instead of the step budget.',
  '        // `steps > 0` latches it: before the first individual is evaluated the run is',
  '        // legitimately silent for tens of seconds (cold NFP cache), which is not a stall.',
  '        if (steps === lastTickSteps) stalledTicks++;',
  '        else stalledTicks = 0;',
  '        // 300 ticks x 100 ms = 30 s of no new step. One legitimate step evaluates ~300 NFPs',
  '        // and can take over 20 s, so an idle window that short is normal; 30 s idle is a',
  '        // genuinely wedged GA and waiting longer cannot help.',
  '        if (steps > 0 && stalledTicks >= 300) finish();',
  '        lastTickSteps = steps;');
fs.writeFileSync(file, lines.join(eol));
console.log('watchdog block rebuilt cleanly');

